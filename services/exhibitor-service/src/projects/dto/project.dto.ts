import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { EVENT_ID_PATTERN } from '../../common/pipes/parse-event-id.pipe';
import { ProjectStatus } from '../project-status';

const lowerTags = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? [...new Set(value.map((t) => String(t).trim().toLowerCase()).filter(Boolean))] : value;

export class TeamMemberDto {
  @ApiProperty({ example: 'Mazen Waleed' }) @IsString() @IsNotEmpty() @MaxLength(80) name!: string;
  @ApiPropertyOptional({ example: 'Backend' }) @IsOptional() @IsString() @MaxLength(60) role?: string;
}

// DTO: what an exhibitor sends to create a project.
export class CreateProjectDto {
  @ApiProperty({ example: 'evt-deepminds-2026', description: "Event id from Omar's event-service" })
  @Matches(EVENT_ID_PATTERN, { message: 'eventId must be a valid event id' })
  eventId!: string;

  @ApiProperty({ example: 'WattWise – AI energy coach' }) @IsString() @IsNotEmpty() @MaxLength(120) title!: string;

  @ApiProperty({ example: 'Predicts home energy waste and suggests one action a day.' })
  @IsString() @IsNotEmpty() @MaxLength(200) summary!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;

  @ApiProperty({ example: 'sustainability', description: 'Category slug of the event' })
  @IsString() @IsNotEmpty() @MaxLength(60) category!: string;

  @ApiPropertyOptional({ example: ['iot', 'energy', 'ml'] })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(30, { each: true }) @Transform(lowerTags)
  tags?: string[];

  @ApiPropertyOptional({ type: [TeamMemberDto] })
  @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => TeamMemberDto)
  teamMembers?: TeamMemberDto[];

  @ApiPropertyOptional({ example: 'https://github.com/msa-students/wattwise' })
  @IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true, host_whitelist: ['github.com'] }, { message: 'githubRepoUrl must be an https://github.com/... URL' })
  githubRepoUrl?: string;

  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true }) demoUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true }) coverImageUrl?: string;
}

/** Everything optional; the event cannot change after creation. */
export class UpdateProjectDto extends PartialType(OmitType(CreateProjectDto, ['eventId'] as const)) {}

export class ReviewProjectDto {
  @ApiProperty({ enum: ['approve', 'reject'] }) @IsIn(['approve', 'reject']) decision!: 'approve' | 'reject';
  @ApiPropertyOptional({ example: 'Great demo – please add a screenshot.' }) @IsOptional() @IsString() @MaxLength(500) note?: string;
}

export class ListProjectsQueryDto {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 20, maximum: 100 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @ApiPropertyOptional() @IsOptional() @Matches(EVENT_ID_PATTERN) eventId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) category?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) tag?: string;
  @ApiPropertyOptional({ description: 'Search in title, summary and tags' }) @IsOptional() @IsString() @MaxLength(80) q?: string;
  /** Accepted for compatibility; the public list only ever returns published projects. */
  @ApiPropertyOptional({ enum: [ProjectStatus.Published] }) @IsOptional() @IsIn([ProjectStatus.Published]) status?: 'published';
}

export class ReviewQueueQueryDto {
  @ApiPropertyOptional() @IsOptional() @Matches(EVENT_ID_PATTERN) eventId?: string;
  @ApiPropertyOptional({ enum: [ProjectStatus.Submitted, ProjectStatus.Approved], default: ProjectStatus.Submitted })
  @IsOptional() @IsIn([ProjectStatus.Submitted, ProjectStatus.Approved]) status: ProjectStatus = ProjectStatus.Submitted;
}
