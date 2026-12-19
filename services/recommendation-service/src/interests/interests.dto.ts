import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsString, MaxLength } from 'class-validator';

const clean = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? [...new Set(value.map((v) => String(v).trim().toLowerCase()).filter(Boolean))] : value;

export class UpdateInterestsDto {
  @ApiProperty({ example: ['ai', 'health'] }) @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(60, { each: true }) @Transform(clean)
  categories!: string[];

  @ApiProperty({ example: ['accessibility', 'iot'] }) @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(30, { each: true }) @Transform(clean)
  tags!: string[];
}
