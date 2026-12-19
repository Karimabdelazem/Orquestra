import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class UpsertExhibitorDto {
  @ApiProperty({ example: 'Team WattWise' }) @IsString() @IsNotEmpty() @MaxLength(80) displayName!: string;
  @ApiPropertyOptional({ example: 'Final-year SE students at MSA building green tech.' }) @IsOptional() @IsString() @MaxLength(600) bio?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true }) website?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_protocol: true }) logoUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() contactEmail?: string;
}
