import "reflect-metadata";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { transition } from "../services/checkin-service/src/feature";
import { rank } from "../services/awards-service/src/feature";
import { weighted } from "../services/judging-service/src/feature";
import { level } from "../services/crowd-service/src/feature";
import { message, parse } from "../packages/transport/src/events";
import { authenticate } from "../packages/transport/src/http";
import { Test } from "@nestjs/testing";
import { Api, Scanner } from "../services/checkin-service/src/feature";
import { Guard, Errors } from "../packages/transport/src/http";
import { ValidationPipe } from "@nestjs/common";
import { sign } from "jsonwebtoken";
import type { Actor } from "../packages/shared-contracts/src";
import { Analytics, receive as analyticsReceive } from "../services/analytics-service/src/feature";
import { Notices, receive as notificationReceive } from "../services/notification-service/src/feature";
const scope = { organizationId: randomUUID(), eventId: randomUUID() };
const actor = (role: Actor["role"], sub = randomUUID()): Actor => ({
  ...scope,
  sub,
  role,
  capacity: 10,
  published: true,
  projects: [],
  judgeIds: [],
});
test("score uses 30 / 40 / 20 / 10", () => {
  expect(weighted([9, 8, 8, 9])).toBe(84);
});
test("incomplete and invalid scores fail", () => {
  for (const values of [[9], [0, 0, 0, 11], [3.4, 6, 7, 8], [1, 0, -1, 2]])
    expect(() => weighted(values)).toThrow();
});
test("ranking uses the mean and skips ranks after a tie", () =>
  expect(
    rank([
      { projectId: "a", total: 70 },
      { projectId: "a", total: 90 },
      { projectId: "b", total: 80 },
      { projectId: "c", total: 60 },
    ]).map((x) => [x.rank, x.score]),
  ).toEqual([
    [1, 80],
    [1, 80],
    [3, 60],
  ]));
test("repeated entry and invalid exits fail", () => {
  expect(() => transition(true, null, "entry")).toThrow();
  expect(() => transition(false, null, "exit")).toThrow();
  expect(() => transition(true, "a", "zone-exit", "b")).toThrow();
});
test("event exit clears any active zone", () =>
  expect(transition(true, "a", "exit")).toEqual({
    inside: false,
    zoneId: null,
  }));
test("crowd levels respect exact capacity", () =>
  expect([2, 3, 4].map((n) => level(n, 4))).toEqual([
    "normal",
    "busy",
    "full",
  ]));
test("broker checks producer, route and payload", () => {
  const m = message("registration.cancelled", {
    ...scope,
    visitorId: randomUUID(),
    registrationId: randomUUID(),
  }).payload;
  expect(parse(JSON.stringify(m), "analytics")).toEqual(m);
  expect(() => parse(JSON.stringify(m), "awards")).toThrow();
  expect(() =>
    parse(JSON.stringify({ ...m, producer: "unknown" }), "analytics"),
  ).toThrow();
  expect(() =>
    parse(JSON.stringify({ ...m, data: scope }), "analytics"),
  ).toThrow();
});
test("expired and unsigned sessions cannot access data", () => {
  process.env.JWT_SECRET = randomUUID();
  expect(() => authenticate("invalid")).toThrow();
  expect(() =>
    authenticate(
      sign(
        {
          ...scope,
          sub: randomUUID(),
          projects: [],
          judgeIds: [],
          role: "Admin",
        },
        process.env.JWT_SECRET!,
        { audience: "orquestra-ops", issuer: "orquestra-local", expiresIn: -1 },
      ),
    ),
  ).toThrow();
});
test("HTTP guard and DTO reject forged roles and unknown scan fields", async () => {
  const mod = await Test.createTestingModule({
    controllers: [Api],
    providers: [{ provide: Scanner, useValue: { scan: jest.fn() } }],
  }).compile();
  const app = mod.createNestApplication();
  app.useGlobalFilters(new Errors());
  app.useGlobalGuards(new Guard());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
  );
  await app.init();
  try {
    await request(app.getHttpServer())
      .post("/checkins")
      .set("x-role", "Admin")
      .send({})
      .expect(401);
    const key = (process.env.JWT_SECRET = randomUUID());
    const token = sign(
      {
        ...scope,
        sub: randomUUID(),
        projects: [],
        judgeIds: [],
        role: "Staff",
      },
      key,
      { issuer: "orquestra-local", audience: "orquestra-ops", expiresIn: 60 },
    );
    await request(app.getHttpServer())
      .post("/checkins")
      .set("Authorization", "Bearer " + token)
      .send({
        action: "entry",
        scanId: randomUUID(),
        pass: "a".repeat(43),
        extra: true,
      })
      .expect(400);
  } finally {
    await app.close();
  }
});

test("analytics counts only active reservations as inside and ignores duplicate deliveries", async () => {
  const attendance = new Map<string, Record<string, any>>();
  const marks = new Map<string, Record<string, any>>();
  const inbox = new Set<string>();
  const tx = {
    inbox: {
      createMany: async ({ data }: any) => {
        let count = 0;
        for (const row of data) if (!inbox.has(row.id)) { inbox.add(row.id); count++; }
        return { count };
      },
    },
    mark: {
      createMany: async ({ data }: any) => {
        let count = 0;
        for (const row of data) if (!marks.has(row.id)) { marks.set(row.id, row); count++; }
        return { count };
      },
    },
    $executeRaw: async () => 0,
    attendance: {
      upsert: async ({ where, create }: any) => {
        const current = attendance.get(where.registrationId);
        if (current) return current;
        const row = { active: true, inside: false, entered: false, revision: 0, ...create };
        attendance.set(where.registrationId, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const current = attendance.get(where.registrationId)!;
        Object.assign(current, data);
        return current;
      },
    },
  };
  const db: any = {
    ...tx,
    $transaction: async (arg: any) => (typeof arg === "function" ? arg(tx) : Promise.all(arg)),
    attendance: {
      count: async ({ where }: any) =>
        [...attendance.values()].filter((row) => Object.entries(where).every(([k, v]) => row[k] === v)).length,
    },
    mark: {
      groupBy: async () => {
        const byProject = new Map<string, number>();
        for (const mark of marks.values()) byProject.set(mark.projectId, (byProject.get(mark.projectId) ?? 0) + 1);
        return [...byProject.entries()].map(([projectId, count]) => ({ projectId, _count: count }));
      },
    },
  };
  const visitorId = randomUUID(), registrationId = randomUUID();
  const send = (m: any) => analyticsReceive(db, m);
  await send(message("registration.confirmed", { ...scope, visitorId, registrationId }).payload);
  const checkIn = message("visitor.checked_in", { ...scope, visitorId, registrationId, scanId: randomUUID(), revision: 1 }).payload;
  await send(checkIn);
  await send(checkIn); // duplicate delivery must not double count
  // Cancellation arrives before the delayed checkout: the visitor must no longer count as inside.
  await send(message("registration.cancelled", { ...scope, visitorId, registrationId }).payload);
  const organizer = actor("Organizer");
  const report = await new Analytics(db).report(organizer);
  expect(report).toMatchObject({ registered: 0, inside: 0, arrived: 1, exited: 1, evaluations: 0, evaluatedProjects: 0 });
  const evaluation = message("evaluation.submitted", { ...scope, evaluationId: randomUUID(), projectId: randomUUID(), total: 84 }).payload;
  await send(evaluation);
  await send(evaluation);
  expect(await new Analytics(db).report(organizer)).toMatchObject({ evaluations: 1, evaluatedProjects: 1 });
  await expect(new Analytics(db).report(actor("Visitor"))).rejects.toThrow();
});

test("notifications scope inbox per visitor, keep broadcast read-state per user, and dedupe deliveries", async () => {
  const notices = new Map<string, Record<string, any>>();
  const reads = new Set<string>();
  const inbox = new Set<string>();
  const tx = {
    inbox: {
      createMany: async ({ data }: any) => {
        let count = 0;
        for (const row of data) if (!inbox.has(row.id)) { inbox.add(row.id); count++; }
        return { count };
      },
    },
    notice: { create: async ({ data }: any) => { notices.set(data.id, data); return data; } },
    read: {
      createMany: async ({ data }: any) => {
        let count = 0;
        for (const row of data) {
          const key = row.noticeId + ":" + row.userId;
          if (!reads.has(key)) { reads.add(key); count++; }
        }
        return { count };
      },
    },
  };
  const matches = (row: Record<string, any>, where: Record<string, any>): boolean =>
    Object.entries(where).every(([k, v]) => {
      if (k === "OR") return (v as Record<string, any>[]).some((w) => matches(row, w));
      if (v === null) return row[k] === null;
      return row[k] === v;
    });
  const db: any = {
    ...tx,
    $transaction: async (fn: any) => fn(tx),
    notice: {
      findMany: async ({ where, include }: any) =>
        [...notices.values()]
          .filter((n) => matches(n, where))
          .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime() || String(b.id).localeCompare(String(a.id)))
          .map((n) => ({
            ...n,
            reads: include?.reads
              ? [...reads]
                  .filter((key) => key.startsWith(n.id + ":"))
                  .map((key) => ({ userId: key.slice(n.id.length + 1) }))
                  .filter((r) => !include.reads.where || r.userId === include.reads.where.userId)
              : [],
          })),
      findFirst: async ({ where }: any) => [...notices.values()].find((n) => matches(n, where)) ?? null,
    },
  };
  const v1 = randomUUID(), v2 = randomUUID();
  const personal = message("registration.confirmed", { ...scope, visitorId: v1, registrationId: randomUUID() }).payload;
  await notificationReceive(db, personal);
  const award = message("awards.published", scope).payload;
  await notificationReceive(db, award);
  await notificationReceive(db, award); // duplicate messageId is ignored
  expect(notices.size).toBe(2);
  const service = new Notices(db);
  const list1 = await service.list(actor("Visitor", v1), 1);
  const list2 = await service.list(actor("Visitor", v2), 1);
  expect(list1.map((n) => n.kind).sort()).toEqual(["awards.published", "registration.confirmed"]);
  expect(list2.map((n) => n.kind)).toEqual(["awards.published"]);
  const personalId = [...notices.values()].find((n) => n.visitorId === v1)!.id;
  const broadcastId = [...notices.values()].find((n) => n.visitorId === null)!.id;
  await expect(service.read(actor("Visitor", v2), personalId)).rejects.toThrow();
  expect(await service.read(actor("Visitor", v2), broadcastId)).toEqual({ read: true });
  expect((await service.list(actor("Visitor", v2), 1)).find((n) => n.id === broadcastId)?.read).toBe(true);
  expect((await service.list(actor("Visitor", v1), 1)).find((n) => n.id === broadcastId)?.read).toBe(false);
  expect((await service.list(actor("Organizer"), 1)).map((n) => n.id)).toEqual([broadcastId]);
  await notificationReceive(db, message("event.published", scope).payload);
  expect((await service.list(actor("Visitor", v2), 1)).length).toBe(2);
});
