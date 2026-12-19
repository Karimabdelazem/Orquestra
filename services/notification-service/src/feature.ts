import {
  Controller,
  Get,
  Injectable,
  Param,
  ParseUUIDPipe,
  Query,
  ForbiddenException,
  Patch,
  Res,
} from "@nestjs/common";

import type { Response } from "express";
import { noticeChanged, waitForNotice } from "./notice-wait";
import { Actor, Message } from "../../../packages/shared-contracts/src";
import { User, scope, valid } from "../../../packages/transport/src/http";

import { Db } from "./db";
@Injectable()
export class Notices {
  constructor(private db: Db) {}
  visible(a: Actor) {
    return { ...scope(a), OR: [{ visitorId: a.sub }, { visitorId: null }] };
  }
  async list(a: Actor, page: number) {
    valid(
      Number.isSafeInteger(page) && page >= 1 && page < 100000,
      "INVALID_PAGE",
    );
    const rows = await this.db.notice.findMany({
      where: this.visible(a),
      include: { reads: { where: { userId: a.sub } } },
      orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
      take: 30,
      skip: (page - 1) * 30,
    });
    return rows.map((n) => ({
      id: n.id,
      kind: n.kind,
      occurredAt: n.occurredAt,
      read: n.reads.length > 0,
    }));
  }
  async read(a: Actor, id: string) {
    const n = await this.db.notice.findFirst({
      where: { ...this.visible(a), id },
    });
    if (!n) throw new ForbiddenException("NOTICE_UNAVAILABLE");
    await this.db.read.createMany({
      data: [{ noticeId: id, userId: a.sub }],
      skipDuplicates: true,
    });
    noticeChanged(a);
    return { read: true };
  }
}
@Controller("notifications")
export class Api {
  constructor(private service: Notices) {}
  @Get() list(@User() a: Actor, @Query("page") page?: string) {
    return this.service.list(a, Number(page ?? 1));
  }
  @Get("wait") async wait(@User() a: Actor,@Query("cursor") cursor: string|undefined,@Res({passthrough:true}) res:Response) {
    const abort=new AbortController();
    const close=()=>abort.abort();
    res.once("close",close);
    try { return await waitForNotice(a,cursor,()=>this.service.list(a,1),abort.signal); }
    finally { res.off("close",close); }
  }
  @Patch(":id/read") read(
    @User() a: Actor,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.read(a, id);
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
    const broadcast = ["awards.published", "event.published"].includes(m.type);
    const visitorId = broadcast ? null : d.visitorId!;
    if (!visitorId && !broadcast) throw Error("Missing recipient");
    await tx.notice.create({
      data: {
        ...s,
        id: m.messageId,
        kind: m.type,
        visitorId,
        occurredAt: new Date(m.occurredAt),
      },
    });
  });
  noticeChanged(s);
}
