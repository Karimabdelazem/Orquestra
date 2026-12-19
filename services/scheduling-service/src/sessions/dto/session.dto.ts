import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDate,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { SessionStatus } from '../schemas/session.schema';

export class SpeakerDto {
  @ApiProperty({ example: 'Dr. Laila Hassan' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'Head of AI, Nile Analytics' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;
}

// DTO: body of POST /schedules/events/:eventId/sessions (eventId comes from the URL).
export class CreateSessionDto {
  @ApiProperty({ example: 'Opening keynote: AI in the MENA region' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional({ example: 'Welcome words and the state of AI in Egypt.' })
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  description?: string;

  @ApiPropertyOptional({ type: [SpeakerDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SpeakerDto)
  speakers?: SpeakerDto[];

  @ApiProperty({ example: 'Main Hall' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  room!: string;

  @ApiPropertyOptional({ example: 'Keynotes' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  track?: string;

  @ApiProperty({ example: '2026-12-28T07:30:00.000Z' })
  @Type(() => Date)
  @IsDate()
  startsAt!: Date;

  @ApiProperty({ example: '2026-12-28T08:15:00.000Z' })
  @Type(() => Date)
  @IsDate()
  endsAt!: Date;
}

// PATCH: every field optional; status can only be moved between scheduled / live / done here
// (delay and cancel have their own endpoints).
export class UpdateSessionDto extends PartialType(CreateSessionDto) {
  @ApiPropertyOptional({ enum: [SessionStatus.Scheduled, SessionStatus.Live, SessionStatus.Done] })
  @IsOptional()
  @IsIn([SessionStatus.Scheduled, SessionStatus.Live, SessionStatus.Done])
  status?: typeof SessionStatus.Scheduled | typeof SessionStatus.Live | typeof SessionStatus.Done;
}

export class DelaySessionDto {
  @ApiProperty({ example: 15, minimum: 1, maximum: 240 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(240)
  minutes!: number;

  @ApiPropertyOptional({ example: 'Speaker stuck in traffic' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class DelayQueryDto {
  @ApiPropertyOptional({ description: 'Also push the following sessions in the same room (same day)', default: false })
  @IsOptional()
  @IsIn(['true', 'false'])
  cascade?: 'true' | 'false';
}

export class NowQueryDto {
  @ApiPropertyOptional({ description: 'Pretend it is this time (handy for demos)', example: '2026-12-28T08:00:00.000Z' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  at?: Date;
}
