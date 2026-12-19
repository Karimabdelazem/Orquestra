import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { EVENT_ID_PATTERN } from '../../common/pipes/parse-event-id.pipe';

export class CreateCategoryDto {
  @ApiProperty({ example: 'evt-deepminds-2026' }) @Matches(EVENT_ID_PATTERN, { message: 'eventId must be a valid event id' }) eventId!: string;
  @ApiProperty({ example: 'Sustainability' }) @IsString() @IsNotEmpty() @MaxLength(60) name!: string;
  @ApiPropertyOptional({ example: 'Energy, climate and green tech' }) @IsOptional() @IsString() @MaxLength(200) description?: string;
}

export class ListCategoriesQueryDto {
  @ApiProperty({ example: 'evt-deepminds-2026' }) @Matches(EVENT_ID_PATTERN, { message: 'eventId must be a valid event id' }) eventId!: string;
}
