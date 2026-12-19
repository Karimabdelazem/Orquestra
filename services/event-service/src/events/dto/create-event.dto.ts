import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { EventType } from '../schemas/event.schema';

// DTO: the exact body POST /events accepts. organizationId is NOT here – it comes from the JWT.
export class CreateEventDto {
  @ApiProperty({ example: 'MSA Tech Conference 2027' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional({ example: 'msa-tech-conference-2027', description: 'Generated from the title if omitted' })
  @IsOptional()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: 'slug must be lowercase words separated by dashes' })
  @MaxLength(120)
  slug?: string;

  @ApiPropertyOptional({ example: 'A one-day conference about AI and cloud.' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiProperty({ enum: EventType, example: EventType.Conference })
  @IsEnum(EventType)
  type!: EventType;

  @ApiProperty({ example: '2027-02-10T07:00:00.000Z' })
  @Type(() => Date)
  @IsDate()
  startsAt!: Date;

  @ApiProperty({ example: '2027-02-10T15:00:00.000Z' })
  @Type(() => Date)
  @IsDate()
  endsAt!: Date;

  @ApiPropertyOptional({ example: 'Africa/Cairo', default: 'Africa/Cairo' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  timezone?: string;

  @ApiPropertyOptional({ example: 'MSA University – Main Hall' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  venueName?: string;

  @ApiPropertyOptional({ example: 'https://images.unsplash.com/photo-1505373877841-8d25f7d46678' })
  @IsOptional()
  @IsUrl()
  coverImageUrl?: string;

  @ApiProperty({ example: 250, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  capacity!: number;

  @ApiPropertyOptional({ example: '2027-01-15T07:00:00.000Z' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  registrationOpensAt?: Date;

  @ApiPropertyOptional({ example: '2027-02-09T21:00:00.000Z' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  registrationClosesAt?: Date;
}
