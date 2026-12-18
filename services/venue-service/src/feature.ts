import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Injectable,
  Param,
  Delete,
  ParseUUIDPipe,
} from "@nestjs/common";
import {
  IsUUID,
  IsString,
  IsInt,
  Min,
  Max,
  MaxLength,
  IsOptional,
  Matches,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Actor } from "../../../packages/shared-contracts/src";
import {
  User,
  Bearer,
  call,
  scope,
  check,
  organizer,
  valid,
} from "../../../packages/transport/src/http";

import { Db } from "./db";
class HallDto {
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(80) name!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(10000) capacity!: number;
}
class UpdateHallDto extends PartialType(HallDto, {
  skipNullProperties: false,
}) {}
class BoothDto {
  @ApiProperty() @IsUUID() hallId!: string;
  @ApiProperty() @Matches(/^[a-zA-Z0-9-]{1,16}$/) label!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() projectId?: string;
}
@Injectable()
export class Venues {
  constructor(private db: Db) {}
  list(a: Actor) {
    return this.db.hall.findMany({
      where: scope(a),
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        capacity: true,
        booths: {
          select: { id: true, label: true, projectId: true },
          orderBy: { label: "asc" },
        },
      },
    });
  }
  async hall(a: Actor, id: string) {
    const h = await this.db.hall.findFirst({
      where: { ...scope(a), id },
      select: { id: true, name: true, capacity: true },
    });
    valid(h, "UNKNOWN_HALL");
    return h;
  }
  add(a: Actor, dto: HallDto) {
    organizer(a);
    const name = dto.name.trim();
    return this.db.hall.create({
      data: {
        ...scope(a),
        name,
        normalizedName: name.toLowerCase(),
        capacity: dto.capacity,
      },
    });
  }
  private async occupied(id: string, token: string) {
    const usage = await call<{ occupied: number }>(
      "checkins",
      "/internal/halls/" + id + "/usage",
      token,
    );
    return usage.occupied;
  }
  async update(a: Actor, token: string, id: string, dto: UpdateHallDto) {
    organizer(a);
    const hall = await this.hall(a, id);
    valid(
      dto.name !== undefined || dto.capacity !== undefined,
      "INVALID_INPUT",
    );
    if (dto.capacity !== undefined && dto.capacity < hall!.capacity) {
      check(
        dto.capacity >= (await this.occupied(id, token)),
        "CAPACITY_BELOW_OCCUPANCY",
      );
    }
    const name = dto.name?.trim();
    return this.db.hall.update({
      where: { ...scope(a), id },
      data: {
        ...(name === undefined
          ? {}
          : { name, normalizedName: name.toLowerCase() }),
        ...(dto.capacity === undefined ? {} : { capacity: dto.capacity }),
      },
      select: { id: true, name: true, capacity: true },
    });
  }
  async removeHall(a: Actor, token: string, id: string) {
    organizer(a);
    await this.hall(a, id);
    const [occupied, usage] = await Promise.all([
      this.occupied(id, token),
      call<{ waiting: number }>(
        "crowd",
        "/internal/halls/" + id + "/usage",
        token,
      ),
    ]);
    check(occupied === 0, "HALL_OCCUPIED");
    check(usage.waiting === 0, "HALL_HAS_QUEUE");
    return this.db.$transaction(async (tx) => {
      const where = { ...scope(a), hallId: id };
      check(
        !(await tx.booth.count({
          where: { ...where, projectId: { not: null } },
        })),
        "HALL_HAS_ASSIGNMENTS",
      );
      const removed = await tx.booth.deleteMany({
        where: { ...where, projectId: null },
      });
      await tx.hall.delete({ where: { ...scope(a), id } });
      return { id, removedBooths: removed.count };
    });
  }
  async booth(a: Actor, dto: BoothDto) {
    organizer(a);
    await this.hall(a, dto.hallId);
    if (dto.projectId)
      valid(
        a.projects.some((p) => p.id === dto.projectId),
        "UNKNOWN_PROJECT",
      );
    const label = dto.label.toUpperCase(),
      s = scope(a);
    return this.db.$transaction(async (tx) => {
      const existing = await tx.booth.findFirst({ where: { ...s, label } });
      if (!existing) return tx.booth.create({ data: { ...s, ...dto, label } });
      check(
        dto.projectId && existing.hallId === dto.hallId && !existing.projectId,
        "BOOTH_OCCUPIED",
      );
      return tx.booth.update({
        where: { id: existing.id, projectId: null },
        data: { projectId: dto.projectId },
      });
    });
  }
  unassign(a: Actor, id: string) {
    organizer(a);
    return this.db.booth.update({
      where: { ...scope(a), id },
      data: { projectId: null },
    });
  }
}
@Controller("venues")
export class Api {
  constructor(private service: Venues) {}
  @Get() list(@User() a: Actor) {
    return this.service.list(a);
  }
  @Get(":id") get(@User() a: Actor, @Param("id", ParseUUIDPipe) id: string) {
    return this.service.hall(a, id);
  }
  @Post() add(@User() a: Actor, @Body() d: HallDto) {
    return this.service.add(a, d);
  }
  @Patch(":id") update(
    @User() a: Actor,
    @Bearer() token: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateHallDto,
  ) {
    return this.service.update(a, token, id, dto);
  }
  @Delete(":id") deleteHall(
    @User() a: Actor,
    @Bearer() token: string,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.removeHall(a, token, id);
  }
  @Post("booths") booth(@User() a: Actor, @Body() d: BoothDto) {
    return this.service.booth(a, d);
  }
  @Delete("booths/:id/assignment") remove(
    @User() a: Actor,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.unassign(a, id);
  }
}
