import { Controller, Get, Injectable, Query } from "@nestjs/common";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, Max, Min, isUUID } from "class-validator";
import { Actor, Message } from "../../../packages/shared-contracts/src";
import { parse } from "../../../packages/transport/src/events";
import { User, organizer, scope } from "../../../packages/transport/src/http";
import { Db } from "./db";

export class HistoryQueryDto {
  @IsOptional() @IsIn(["all", "access", "activity"])
  category: "all" | "access" | "activity" = "all";
  @Type(() => Number) @IsInt() @Min(1) @Max(1000)
  page = 1;
}

// Store an allowlisted projection, never raw event payloads, passwords, passes or scores.
export function projectEntry(message: Message) {
  const m = parse(JSON.stringify(message), "audit");
  const d = m.data;
  const reference = m.type.startsWith("visitor.") || m.type.startsWith("registration.")
    ? d.visitorId : m.type === "evaluation.submitted" || m.type === "project.published"
    ? d.projectId : d.eventId;
  return {
    id: m.messageId, ...scope(d), kind: m.type, source: m.producer,
    subjectId: isUUID(reference) ? reference : null,
    zoneId: m.type.startsWith("visitor.zone_") && isUUID(d.zoneId) ? d.zoneId : null,
    occurredAt: new Date(m.occurredAt),
  };
}

export async function receive(db: Db, m: Message) {
  // A unique message ID makes retries/replays idempotent. No update/delete endpoints.
  await db.auditEntry.createMany({ data: [projectEntry(m)], skipDuplicates: true });
}

@Injectable()
export class History {
  constructor(private db: Db) {}
  async list(a: Actor, query: HistoryQueryDto) {
    organizer(a);
    const where = {
      ...scope(a),
      ...(query.category === "access" ? { kind: { startsWith: "visitor." } } :
        query.category === "activity" ? { NOT: { kind: { startsWith: "visitor." } } } : {}),
    };
    const limit = 30;
    const rows = await this.db.auditEntry.findMany({
      where, orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      skip: (query.page - 1) * limit, take: limit + 1,
      select: { id: true, kind: true, source: true, subjectId: true, zoneId: true, occurredAt: true },
    });
    return { items: rows.slice(0, limit), page: query.page, hasMore: rows.length > limit };
  }
}

@Controller("audit")
export class Api {
  constructor(private history: History) {}
  @Get() list(@User() actor: Actor, @Query() query: HistoryQueryDto) {
    return this.history.list(actor, query);
  }
}
