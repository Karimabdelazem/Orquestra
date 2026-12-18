import { Body, Controller, Get, Post } from "@nestjs/common";
import { IsInt, IsUUID, Min, Max } from "class-validator";
import { randomUUID } from "node:crypto";
import { Actor } from "../../../packages/shared-contracts/src";
import { User, allow, scope, check } from "../../../packages/transport/src/http";
import { message } from "../../../packages/transport/src/events";
import { Db } from "./db";

class LeaveHallDto {
  @IsUUID() zoneId!: string;
  @IsInt() @Min(1) @Max(2147483646) revision!: number;
}

@Controller("checkins")
export class MyVisitApi {
  constructor(private readonly db: Db) {}

  @Get("status")
  async status(@User() a: Actor) {
    const s = scope(a);
    return this.db.$transaction(async tx => {
      const rows = await tx.visit.groupBy({
        by: ["zoneId"], where: { ...s, inside: true, zoneId: { not: null } }, _count: true,
      });
      const own = a.role === "Visitor" ? await tx.visit.findFirst({
        where: { ...s, visitorId: a.sub, inside: true },
        select: { inside: true, zoneId: true, revision: true },
      }) : null;
      return {
        occupancy: rows.map(r => ({ zoneId: r.zoneId!, occupied: r._count })),
        ...(a.role === "Visitor" ? { visit: own ?? { inside: false, zoneId: null, revision: 0 } } : {}),
      };
    }, { isolationLevel: "RepeatableRead" });
  }

  @Post("self-exit")
  async leaveHall(@User() a: Actor, @Body() d: LeaveHallDto) {
    allow(a, "Visitor");
    const s = scope(a);
    return this.db.$transaction(async tx => {
      // Same lock and outbox contract used by Staff/Admin scans.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${a.eventId}))`;
      const old = await tx.visit.findFirst({
        where: { ...s, visitorId: a.sub, inside: true },
      });
      check(old?.zoneId && old.zoneId === d.zoneId, "NOT_IN_HALL");
      check(old.revision === d.revision, "VISIT_CHANGED");
      const revision = old.revision + 1;
      const scanId = randomUUID();
      await tx.visit.update({
        where: { registrationId: old.registrationId },
        data: { zoneId: null, revision },
      });
      await tx.scan.create({ data: {
        ...s, id: scanId, registrationId: old.registrationId,
        actorId: a.sub, action: "zone-exit", zoneId: d.zoneId,
      } });
      await tx.outbox.create({ data: message("visitor.zone_exited", {
        ...s, registrationId: old.registrationId, visitorId: a.sub,
        scanId, revision, zoneId: d.zoneId,
      }) });
      return { scanId, inside: true, zoneId: null, revision };
    }, { timeout: 8000 });
  }
}
