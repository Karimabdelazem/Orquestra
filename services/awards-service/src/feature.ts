import {
  ConflictException,
  Controller,
  Get,
  Post,
  Body,
  Injectable,
} from "@nestjs/common";
import { IsBoolean } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { Actor, Message } from "../../../packages/shared-contracts/src";
import {
  User,
  Bearer,
  call,
  scope,
  check,
  organizer,
  valid,
} from "../../../packages/transport/src/http";
import { message } from "../../../packages/transport/src/events";
import { Db } from "./db";
type Mark = { projectId: string; total: number };
export function rank(marks: Mark[]) {
  const map = new Map<
    string,
    { projectId: string; sum: number; count: number }
  >();
  for (const m of marks) {
    const p = map.get(m.projectId) ?? {
      projectId: m.projectId,
      sum: 0,
      count: 0,
    };
    p.sum += m.total;
    p.count++;
    map.set(m.projectId, p);
  }
  const sorted = [...map.values()].sort(
    (a, b) =>
      b.sum * a.count - a.sum * b.count ||
      a.projectId.localeCompare(b.projectId),
  );
  let place = 0;
  return sorted.map((p, i) => {
    const prev = sorted[i - 1];
    if (!prev || p.sum * prev.count !== prev.sum * p.count) place = i + 1;
    return {
      rank: place,
      projectId: p.projectId,
      count: p.count,
      score: Number((p.sum / p.count).toFixed(2)),
    };
  });
}
class PublishDto {
  @ApiProperty() @IsBoolean() approved!: boolean;
}
@Injectable()
export class Awards {
  constructor(private db: Db) {}
  async standings(a: Actor) {
    const s = scope(a);
    const final = await this.db.publication.findFirst({ where: s });
    if (final)
      return {
        published: true,
        items: final.standings,
        publishedAt: final.publishedAt,
      };
    organizer(a);
    return {
      published: false,
      items: rank(await this.db.result.findMany({ where: s })),
    };
  }
  async publish(a: Actor, token: string, approved: boolean) {
    organizer(a);
    valid(approved, "APPROVAL_REQUIRED");
    const s = scope(a);
    check(
      !(await this.db.publication.findFirst({ where: s })),
      "ALREADY_PUBLISHED",
    );
    const standings = rank(
      await call<Mark[]>("judging", "/internal/close", token, {}),
    );
    try {
      return await this.db.$transaction(async (tx) => {
        const publication = await tx.publication.create({
          data: { ...s, approvedBy: a.sub, standings },
        });
        await tx.outbox.create({ data: message("awards.published", s) });
        return {
          published: true,
          items: standings,
          publishedAt: publication.publishedAt,
        };
      });
    } catch (e) {
      // Two organizers can publish at once: the primary key lets one win, and the loser
      // must get the same ALREADY_PUBLISHED contract as a sequential retry.
      if ((e as { code?: string })?.code === "P2002")
        throw new ConflictException("ALREADY_PUBLISHED");
      throw e;
    }
  }
}
@Controller("awards")
export class Api {
  constructor(private service: Awards) {}
  @Get() list(@User() a: Actor) {
    return this.service.standings(a);
  }
  @Post("publish") submit(
    @User() a: Actor,
    @Bearer() token: string,
    @Body() d: PublishDto,
  ) {
    return this.service.publish(a, token, d.approved);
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
    await tx.result.createMany({
      data: [
        { ...s, id: d.evaluationId!, projectId: d.projectId!, total: d.total! },
      ],
      skipDuplicates: true,
    });
  });
}
