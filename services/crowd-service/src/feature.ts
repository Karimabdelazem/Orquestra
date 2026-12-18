import {
  ConflictException,
  Controller,
  Get,
  Post,
  Body,
  Injectable,
  Delete,
  Param,
  ParseUUIDPipe,
} from "@nestjs/common";
import { IsUUID } from "class-validator";
import { ApiProperty, ApiExcludeController } from "@nestjs/swagger";
import { Actor, Message, Hall } from "../../../packages/shared-contracts/src";
import {
  User,
  Bearer,
  call,
  allow,
  organizer,
  scope,
  check,
} from "../../../packages/transport/src/http";

import { Db } from "./db";
class QueueDto {
  @ApiProperty() @IsUUID() zoneId!: string;
}
export function level(n: number, capacity: number) {
  return n >= capacity ? "full" : n * 4 >= capacity * 3 ? "busy" : "normal";
}
@Injectable()
export class Crowd {
  constructor(private db: Db) {}
  async stats(a: Actor, token: string) {
    const halls = await call<Hall[]>("venues", "/venues", token);
    const rows = await this.db.position.groupBy({
      by: ["zoneId"],
      where: scope(a),
      _count: true,
    });
    const waiting = await this.db.waiting.findMany({
      where: scope(a),
      orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
      select: { zoneId: true, visitorId: true },
    });
    return halls.map(({ id, name, capacity }) => {
      const occupied = rows.find((r) => r.zoneId === id)?._count ?? 0;
      const queue = waiting.filter((r) => r.zoneId === id);
      return {
        id,
        name,
        capacity,
        occupied,
        level: level(occupied, capacity),
        waiting: queue.length,
        myPlace: queue.findIndex((r) => r.visitorId === a.sub) + 1,
      };
    });
  }
  async join(a: Actor, token: string, id: string) {
    allow(a, "Visitor");
    await call("venues", "/venues/" + id, token);
    const s = scope(a);
    try {
      return await this.db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${a.sub}))`;
        check(
          !(await tx.position.findFirst({
            where: { ...s, visitorId: a.sub, zoneId: { not: null } },
          })),
          "ALREADY_IN_HALL",
        );
        check(
          !(await tx.waiting.findFirst({
            where: { ...s, visitorId: a.sub },
          })),
          "ALREADY_QUEUED",
        );
        return tx.waiting.create({
          data: { ...s, visitorId: a.sub, zoneId: id },
        });
      });
    } catch (e) {
      // Concurrent duplicate joins serialize on the visitor lock; map a residual unique
      // constraint race to the same ALREADY_QUEUED contract.
      if ((e as { code?: string })?.code === "P2002")
        throw new ConflictException("ALREADY_QUEUED");
      throw e;
    }
  }
  async hallUsage(a: Actor, id: string) {
    organizer(a);
    return {
      waiting: await this.db.waiting.count({
        where: { ...scope(a), zoneId: id },
      }),
    };
  }
  leave(a: Actor) {
    allow(a, "Visitor");
    return this.db.waiting.deleteMany({
      where: { ...scope(a), visitorId: a.sub },
    });
  }
}
@Controller("crowd")
export class Api {
  constructor(private service: Crowd) {}
  @Get() stats(@User() a: Actor, @Bearer() token: string) {
    return this.service.stats(a, token);
  }
  @Post("queue") join(
    @User() a: Actor,
    @Bearer() token: string,
    @Body() d: QueueDto,
  ) {
    return this.service.join(a, token, d.zoneId);
  }
  @Delete("queue") leave(@User() a: Actor) {
    return this.service.leave(a);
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
    const visitorId = d.visitorId!;
    const occurredAt = new Date(m.occurredAt);
    // Serialize with queue joins/leaves for this visitor; only queue rows created before this
    // event happened are consumed, so a delayed event cannot delete a newer queue spot.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${visitorId}))`;
    const clearQueue = () =>
      tx.waiting.deleteMany({
        where: { ...s, visitorId, joinedAt: { lte: occurredAt } },
      });
    // A cancellation or an event exit (with or without a zone visit) must release the
    // visitor's queue spot; otherwise the hall stays blocked by a phantom queue entry.
    if (m.type === "registration.cancelled") {
      await clearQueue();
      await tx.position.updateMany({
        where: { ...s, registrationId: d.registrationId! },
        data: { zoneId: null },
      });
      return;
    }
    const registrationId = d.registrationId!,
      revision = d.revision!;
    const zoneId = m.type === "visitor.zone_entered" ? d.zoneId! : null;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${registrationId}))`;
    const previous = await tx.position.findUnique({
      where: { registrationId },
    });
    if (m.type === "visitor.checked_out") {
      await clearQueue();
      if (!previous) return; // queued visitor never entered a zone: nothing else to clear
    }
    if (previous && previous.revision >= revision) return;
    await tx.position.upsert({
      where: { registrationId },
      create: { ...s, registrationId, visitorId, zoneId, revision },
      update: { zoneId, revision },
    });
    // Any zone entry consumes the visitor's single active queue spot (one queue per visitor).
    if (zoneId) await clearQueue();
  });
}

@ApiExcludeController()
@Controller("internal/halls")
export class HallUsageApi {
  constructor(private service: Crowd) {}
  @Get(":id/usage") usage(
    @User() a: Actor,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.hallUsage(a, id);
  }
}
