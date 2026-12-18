import {
  Controller,
  Get,
  Post,
  Body,
  Injectable,
  Param,
  Delete,
  ParseUUIDPipe,
  Query,
  ForbiddenException,
} from "@nestjs/common";
import { IsUUID, Matches } from "class-validator";
import { ApiProperty, ApiExcludeController } from "@nestjs/swagger";
import { Actor, Message } from "../../../packages/shared-contracts/src";
import {
  User,
  Bearer,
  call,
  allow,
  scope,
  check,
  valid,
  required,
} from "../../../packages/transport/src/http";
import { message } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { createHash, createHmac, randomUUID } from "node:crypto";
const passFor = (id: string) =>
  createHmac("sha256", required("PASS_SECRET")).update(id).digest("base64url");
const hash = (pass: string) => createHash("sha256").update(pass).digest("hex");
class VerifyDto {
  @ApiProperty() @Matches(/^[A-Za-z0-9_-]{43}$/) pass!: string;
}
class EntryDto extends VerifyDto {
  @IsUUID() leaseId!: string;
}
@Injectable()
export class Reservations {
  constructor(private db: Db) {}
  async reserve(a: Actor) {
    allow(a, "Visitor");
    check(
      a.published && Number.isSafeInteger(a.capacity) && a.capacity > 0,
      "REGISTRATION_CLOSED",
    );
    const visitorId = a.sub;
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${a.eventId}))`;
      const filter = { ...scope(a), cancelled: false };
      check(
        !(await tx.reservation.findFirst({ where: { ...filter, visitorId } })),
        "ALREADY_REGISTERED",
      );
      check(
        (await tx.reservation.count({ where: filter })) < a.capacity,
        "EVENT_FULL",
      );
      const id = randomUUID(),
        pass = passFor(id);
      await tx.reservation.create({
        data: { ...scope(a), visitorId, id, passHash: hash(pass) },
      });
      await tx.outbox.create({
        data: message("registration.confirmed", {
          ...scope(a),
          visitorId,
          registrationId: id,
        }),
      });
      return { id, pass };
    });
  }
  async cancel(a: Actor, token: string, id: string) {
    allow(a, "Visitor", "Organizer", "Admin");
    const s = scope(a);
    const where = {
      ...s,
      id,
      cancelled: false,
      ...(a.role === "Visitor" ? { visitorId: a.sub } : {}),
    };
    const p = await this.db.reservation.findFirst({ where });
    if (!p) throw new ForbiddenException("PASS_UNAVAILABLE");
    let staleLease: string | null = null;
    if (p.entryLease) {
      // Check-in is the authority on whether a lease still has an active visit. If a crash
      // left entryLease set without an inside visit, allow cancellation instead of blocking
      // the visitor with CHECK_OUT_FIRST forever (ops-contracts reconciliation rule).
      const hold = await call<{ inside: boolean; leaseId: string | null }>(
        "checkins",
        "/internal/holds/" + id,
        token,
      );
      // Check-in is the authority: any active inside visit blocks cancellation, regardless
      // of which lease id it currently holds.
      check(!hold.inside, "CHECK_OUT_FIRST");
      staleLease = p.entryLease;
    }
    return this.db.$transaction(async (tx) => {
      const result = await tx.reservation.updateMany({
        where: { ...where, entryLease: staleLease },
        data: staleLease
          ? { cancelled: true, entryLease: null }
          : { cancelled: true },
      });
      check(result.count, "CHECK_OUT_FIRST");
      await tx.outbox.create({
        data: message("registration.cancelled", {
          ...s,
          visitorId: p.visitorId,
          registrationId: id,
        }),
      });
      return { cancelled: true };
    });
  }
  async list(a: Actor, page: number) {
    allow(a, "Visitor", "Organizer", "Admin", "Staff");
    valid(
      Number.isSafeInteger(page) && page >= 1 && page < 100000,
      "INVALID_PAGE",
    );
    const where = {
      ...scope(a),
      cancelled: false,
      ...(a.role === "Visitor" ? { visitorId: a.sub } : {}),
    };
    const [count, rows] = await this.db.$transaction([
      this.db.reservation.count({ where }),
      this.db.reservation.findMany({
        where,
        orderBy: { createdAt: "asc" },
        take: 30,
        skip: (page - 1) * 30,
      }),
    ]);
    return {
      count,
      capacity: a.capacity,
      items: rows.map((r) => ({
        id: r.id,
        inside: !!r.entryLease,
        ...(a.role === "Visitor"
          ? { pass: passFor(r.id) }
          : { visitorId: r.visitorId }),
      })),
    };
  }
  async verify(a: Actor, pass: string, leaseId?: string) {
    allow(a, "Staff", "Organizer", "Admin");
    const where = { ...scope(a), passHash: hash(pass), cancelled: false };
    const p = await this.db.reservation.findFirst({ where });
    check(p, "INVALID_PASS");
    if (leaseId)
      check(
        (
          await this.db.reservation.updateMany({
            where,
            data: { entryLease: leaseId },
          })
        ).count,
        "INVALID_PASS",
      );
    return { registrationId: p.id, visitorId: p.visitorId };
  }
}
@Controller("registrations")
export class Api {
  constructor(private service: Reservations) {}
  @Post() create(@User() a: Actor) {
    return this.service.reserve(a);
  }
  @Get() list(@User() a: Actor, @Query("page") page?: string) {
    return this.service.list(a, Number(page ?? 1));
  }
  @Delete(":id") cancel(
    @User() a: Actor,
    @Bearer() token: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.cancel(a, token, id);
  }
}
@ApiExcludeController()
@Controller("internal")
export class Internal {
  constructor(private service: Reservations) {}
  @Post("verify") verify(@User() a: Actor, @Body() dto: VerifyDto) {
    return this.service.verify(a, dto.pass);
  }
  @Post("entry") entry(@User() a: Actor, @Body() dto: EntryDto) {
    return this.service.verify(a, dto.pass, dto.leaseId);
  }
}
export async function receive(db: Db, m: Message) {
  const d = m.data;
  if (m.type === "visitor.checked_out" && d.registrationId && d.leaseId)
    await db.reservation.updateMany({
      where: { ...scope(d), id: d.registrationId, entryLease: d.leaseId },
      data: { entryLease: null },
    });
}
