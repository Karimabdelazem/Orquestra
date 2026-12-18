import { Controller, Get, Injectable } from "@nestjs/common";

import { Actor, Message } from "../../../packages/shared-contracts/src";
import { User, scope, organizer } from "../../../packages/transport/src/http";

import { Db } from "./db";
@Injectable()
export class Analytics {
  constructor(private db: Db) {}
  async report(a: Actor) {
    organizer(a);
    const s = scope(a);
    const marks = await this.db.mark.groupBy({
      by: ["projectId"],
      where: s,
      _count: true,
    });
    const [registered, inside, arrived] = await this.db.$transaction([
      this.db.attendance.count({ where: { ...s, active: true } }),
      // Only active reservations can be currently inside; a cancelled reservation whose
      // checked_out message is delayed must not inflate occupancy.
      this.db.attendance.count({ where: { ...s, active: true, inside: true } }),
      this.db.attendance.count({ where: { ...s, entered: true } }),
    ]);
    return {
      registered,
      inside,
      arrived,
      exited: arrived - inside,
      evaluations: marks.reduce((n, row) => n + row._count, 0),
      evaluatedProjects: marks.length,
    };
  }
}
@Controller("analytics")
export class Api {
  constructor(private service: Analytics) {}
  @Get() stats(@User() a: Actor) {
    return this.service.report(a);
  }
}
export async function receive(db: Db, m: Message) {
  const d = m.data,
    s = scope(d);
  await db.$transaction(async (tx) => {
    const claimed = await tx.inbox.createMany({
      data: [{ id: m.messageId }],
      skipDuplicates: true,
    });
    if (!claimed.count) return;
    if (m.type === "evaluation.submitted") {
      await tx.mark.createMany({
        data: [{ ...s, id: d.evaluationId!, projectId: d.projectId! }],
        skipDuplicates: true,
      });
      return;
    }
    const registrationId = d.registrationId!;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${registrationId}))`;
    const previous = await tx.attendance.upsert({
      where: { registrationId },
      create: { ...s, registrationId },
      update: {},
    });
    if (m.type === "registration.cancelled")
      await tx.attendance.update({
        where: { registrationId },
        data: { active: false },
      });
    if (m.type.startsWith("visitor.") && d.revision! > previous.revision) {
      await tx.attendance.update({
        where: { registrationId },
        data: {
          entered: true,
          inside: m.type === "visitor.checked_in",
          revision: d.revision,
        },
      });
    }
  });
}
