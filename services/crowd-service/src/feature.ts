import {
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
    check(
      !(await this.db.position.findFirst({
        where: { ...scope(a), zoneId: id, visitorId: a.sub },
      })),
      "ALREADY_IN_HALL",
    );
    return this.db.waiting.create({
      data: { ...scope(a), visitorId: a.sub, zoneId: id },
    });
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
    const registrationId = d.registrationId!,
      revision = d.revision!,
      visitorId = d.visitorId!;
    const zoneId = m.type === "visitor.zone_entered" ? d.zoneId! : null;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${registrationId}))`;
    const previous = await tx.position.findUnique({
      where: { registrationId },
    });
    if (previous && previous.revision >= revision) return;
    await tx.position.upsert({
      where: { registrationId },
      create: { ...s, registrationId, visitorId, zoneId, revision },
      update: { zoneId, revision },
    });
    if (zoneId)
      await tx.waiting.deleteMany({ where: { ...s, zoneId, visitorId } });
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
