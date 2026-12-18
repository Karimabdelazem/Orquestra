import {
  Controller,
  Get,
  Post,
  Body,
  Injectable,
  ForbiddenException,
} from "@nestjs/common";
import {
  IsUUID,
  IsString,
  IsInt,
  IsArray,
  Min,
  Max,
  MaxLength,
  IsOptional,
  ArrayMinSize,
  ArrayMaxSize,
} from "class-validator";
import {
  ApiProperty,
  ApiPropertyOptional,
  ApiExcludeController,
} from "@nestjs/swagger";
import { Actor } from "../../../packages/shared-contracts/src";
import {
  User,
  allow,
  scope,
  check,
  organizer,
  valid,
} from "../../../packages/transport/src/http";
import { message } from "../../../packages/transport/src/events";
import { Db } from "./db";
class AssignmentDto {
  @ApiProperty() @IsUUID() projectId!: string;
  @ApiProperty() @IsUUID() judgeId!: string;
}
class ScoreDto {
  @ApiProperty() @IsUUID() assignmentId!: string;
  @ApiProperty({ type: [Number], example: [9, 8, 9, 7] })
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(10, { each: true })
  scores!: number[];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
export const criteria = [
  { name: "Innovation", weight: 30 },
  { name: "Technical execution", weight: 40 },
  { name: "Presentation", weight: 20 },
  { name: "Impact", weight: 10 },
];
export function weighted(values: number[]) {
  valid(
    values.length === 4 &&
      values.every((x) => Number.isInteger(x) && x >= 0 && x <= 10),
    "INVALID_SCORE",
  );
  return criteria.reduce((n, c, i) => n + (values[i] * c.weight) / 10, 0);
}
@Injectable()
export class Judging {
  constructor(private db: Db) {}
  async list(a: Actor) {
    allow(a, "Judge", "Organizer", "Admin");
    const s = scope(a);
    const [items, closed] = await this.db.$transaction([
      this.db.assignment.findMany({
        where: { ...s, ...(a.role === "Judge" ? { judgeId: a.sub } : {}) },
        include: { evaluation: true },
        orderBy: { id: "asc" },
      }),
      this.db.closed.findFirst({ where: s }),
    ]);
    return { criteria, closed: !!closed, items };
  }
  assign(a: Actor, d: AssignmentDto) {
    organizer(a);
    valid(
      a.projects.some((p) => p.id === d.projectId) &&
        a.judgeIds.includes(d.judgeId),
      "UNKNOWN_PROJECT_OR_JUDGE",
    );
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${a.eventId}))`;
      check(
        !(await tx.closed.findFirst({ where: scope(a) })),
        "JUDGING_CLOSED",
      );
      return tx.assignment.create({ data: { ...scope(a), ...d } });
    });
  }
  submit(a: Actor, d: ScoreDto) {
    allow(a, "Judge");
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${a.eventId}))`;
      const s = scope(a);
      check(!(await tx.closed.findFirst({ where: s })), "JUDGING_CLOSED");
      const assigned = await tx.assignment.findFirst({
        where: { ...s, id: d.assignmentId, judgeId: a.sub },
      });
      if (!assigned) throw new ForbiddenException("NOT_ASSIGNED");
      const total = weighted(d.scores);
      const mark = await tx.evaluation.create({
        data: {
          assignmentId: d.assignmentId,
          scores: d.scores,
          total,
          comment: d.comment?.trim() ?? "",
        },
      });
      await tx.outbox.create({
        data: message("evaluation.submitted", {
          ...s,
          evaluationId: mark.id,
          projectId: assigned.projectId,
          total,
        }),
      });
      return mark;
    });
  }
  close(a: Actor) {
    organizer(a);
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${a.eventId}))`;
      const s = scope(a);
      const rows = await tx.assignment.findMany({
        where: s,
        include: { evaluation: true },
      });
      check(
        rows.length && rows.every((r) => r.evaluation),
        "EVALUATIONS_PENDING",
      );
      await tx.closed.createMany({ data: [s], skipDuplicates: true });
      return rows.map((r) => ({
        projectId: r.projectId,
        total: r.evaluation!.total,
      }));
    });
  }
}
@Controller("judging")
export class Api {
  constructor(private service: Judging) {}
  @Get() list(@User() a: Actor) {
    return this.service.list(a);
  }
  @Post("assignments") assign(@User() a: Actor, @Body() d: AssignmentDto) {
    return this.service.assign(a, d);
  }
  @Post("evaluations") submit(@User() a: Actor, @Body() d: ScoreDto) {
    return this.service.submit(a, d);
  }
}
@ApiExcludeController()
@Controller("internal")
export class Internal {
  constructor(private service: Judging) {}
  @Post("close") close(@User() a: Actor) {
    return this.service.close(a);
  }
}
