import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { EVENT_ID_PATTERN } from '../common/pipes/parse-event-id.pipe';

export class RecommendationsQueryDto {
  @ApiPropertyOptional({ example: 'evt-deepminds-2026' }) @IsOptional() @Matches(EVENT_ID_PATTERN, { message: 'eventId must be a valid event id' }) eventId?: string;
  @ApiPropertyOptional({ default: 10, maximum: 50 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 10;
}

export class SimilarQueryDto {
  @ApiPropertyOptional({ default: 4, maximum: 20 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20) limit = 4;
}
