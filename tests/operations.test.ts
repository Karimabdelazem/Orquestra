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
const scope = { organizationId: randomUUID(), eventId: randomUUID() };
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
