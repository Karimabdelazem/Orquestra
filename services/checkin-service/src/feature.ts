import {
  Controller,
  Get,
  Post,
  Body,
  Injectable,
  Query,
  Param,
  ParseUUIDPipe,
} from "@nestjs/common";
import { IsUUID, IsIn, IsOptional, Matches } from "class-validator";
import {
  ApiProperty,
  ApiPropertyOptional,
  ApiExcludeController,
} from "@nestjs/swagger";
import { Actor, Hall, Action } from "../../../packages/shared-contracts/src";
import {
  User,
  Bearer,
  call,
  allow,
  organizer,
  scope,
  check,
  valid,
} from "../../../packages/transport/src/http";
import { message } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { randomUUID } from "node:crypto";
class ScanDto {
  @ApiProperty() @Matches(/^[A-Za-z0-9_-]{43}$/) pass!: string;
  @ApiProperty({ enum: ["entry", "exit", "zone-enter", "zone-exit"] })
  @IsIn(["entry", "exit", "zone-enter", "zone-exit"])
  action!: Action;
  @ApiPropertyOptional() @IsOptional() @IsUUID() zoneId?: string;
  @ApiProperty() @IsUUID() scanId!: string;
}
export function transition(
  inside: boolean,
  current: string | null,
  action: Action,
  zone?: string,
) {
  if (action === "entry") {
    check(!inside, "ALREADY_INSIDE");
    return { inside: true, zoneId: null };
  }
  check(inside, "ENTRY_REQUIRED");
  if (action === "exit") return { inside: false, zoneId: null };
  valid(zone, "ZONE_REQUIRED");
  if (action === "zone-enter") {
    check(!current, "LEAVE_ZONE_FIRST");
    return { inside: true, zoneId: zone };
  }
  check(current === zone, "WRONG_ZONE");
  return { inside: true, zoneId: null };
}
@Injectable()
export class Scanner {
  constructor(private db: Db) {}
  async scan(a: Actor, bearer: string, input: ScanDto) {
    allow(a, "Staff", "Organizer", "Admin");
    const s = scope(a),
      { scanId, action, pass, zoneId } = input;
    valid(action.startsWith("zone-") === !!zoneId, "INVALID_ZONE");
    const { registrationId, visitorId } = await call<{
      registrationId: string;
      visitorId: string;
    }>("registrations", "/internal/verify", bearer, { pass });
    const hall =
      action === "zone-enter"
        ? await call<Hall>("venues", "/venues/" + zoneId, bearer)
        : null;
    return this.db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${a.eventId}))`;
        check(
          !(await tx.scan.findUnique({ where: { id: scanId } })),
          "DUPLICATE_SCAN",
        );
        const old = await tx.visit.findFirst({
          where: { ...s, registrationId },
        });
        const next = transition(
          !!old?.inside,
          old?.zoneId ?? null,
          action,
          zoneId,
        );
        if (hall)
          check(
            (await tx.visit.count({
              where: { ...s, zoneId: hall.id, inside: true },
            })) < hall.capacity,
            "HALL_FULL",
          );
        const revision = (old?.revision ?? 0) + 1;
        const leaseId = action === "entry" ? randomUUID() : old?.leaseId;
        const changes = {
          ...next,
          revision,
          leaseId: next.inside ? leaseId : null,
        };
        await tx.visit.upsert({
          where: { registrationId },
          create: { ...s, registrationId, visitorId, ...changes },
          update: changes,
        });
        await tx.scan.create({
          data: {
            ...s,
            id: scanId,
            actorId: a.sub,
            registrationId,
            action,
            zoneId,
          },
        });
        const payload = { ...s, visitorId, registrationId, scanId, revision };
        if (action === "exit" && old?.zoneId)
          await tx.outbox.create({
            data: message("visitor.zone_exited", {
              ...payload,
              zoneId: old.zoneId,
            }),
          });
        const topic = (
          {
            entry: "visitor.checked_in",
            exit: "visitor.checked_out",
            "zone-enter": "visitor.zone_entered",
            "zone-exit": "visitor.zone_exited",
          } as const
        )[action];
        await tx.outbox.create({
          data: message(topic, {
            ...payload,
            ...(zoneId ? { zoneId } : {}),
            ...(action === "exit" ? { leaseId: leaseId! } : {}),
          }),
        });
        if (action === "entry")
          await call("registrations", "/internal/entry", bearer, {
            pass,
            leaseId,
          });
        return { scanId, action, ...next, revision };
      },
      { timeout: 8000 },
    );
  }
  async hallUsage(a: Actor, id: string) {
    organizer(a);
    return {
      occupied: await this.db.visit.count({
        where: { ...scope(a), zoneId: id, inside: true },
      }),
    };
  }
  /** Private check used by registration before refunding/cancelling: is this lease still active? */
  async hold(a: Actor, id: string) {
    return this.db.$transaction(async (tx) => {
      // scan() holds this same event advisory lock until its visit is committed or rolled back,
      // so an in-flight entry cannot be mistaken for a stale lease; the read waits for it.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${a.eventId}))`;
      const v = await tx.visit.findFirst({
        where: { ...scope(a), registrationId: id },
        select: { inside: true, leaseId: true },
      });
      return { inside: !!v?.inside, leaseId: v?.leaseId ?? null };
    });
  }
  history(a: Actor, page: number) {
    allow(a, "Staff", "Organizer", "Admin");
    valid(
      Number.isSafeInteger(page) && page >= 1 && page < 100000,
      "INVALID_PAGE",
    );
    return this.db.scan.findMany({
      where: scope(a),
      orderBy: { occurredAt: "desc" },
      take: 30,
      skip: (page - 1) * 30,
      select: {
        id: true,
        action: true,
        zoneId: true,
        occurredAt: true,
        registrationId: true,
      },
    });
  }
}
@Controller("checkins")
export class Api {
  constructor(private service: Scanner) {}
  @Post() add(@User() a: Actor, @Bearer() token: string, @Body() dto: ScanDto) {
    return this.service.scan(a, token, dto);
  }
  @Get() list(@User() a: Actor, @Query("page") page?: string) {
    return this.service.history(a, Number(page ?? 1));
  }
}

@ApiExcludeController()
@Controller("internal/halls")
export class HallUsageApi {
  constructor(private service: Scanner) {}
  @Get(":id/usage") usage(
    @User() a: Actor,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.hallUsage(a, id);
  }
}
@ApiExcludeController()
@Controller("internal/holds")
export class HoldApi {
  constructor(private service: Scanner) {}
  @Get(":id") hold(
    @User() a: Actor,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.hold(a, id);
  }
}
