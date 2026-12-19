import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsISO8601, IsNotEmpty, IsObject, IsString, Min } from 'class-validator';

export const HANDLED_TYPES = ['project.published', 'event.published', 'event.updated', 'event.cancelled'] as const;
export type HandledType = (typeof HANDLED_TYPES)[number];

/** Team message envelope (same shape on RabbitMQ and on the HTTP fallback). */
export class MessageEnvelopeDto {
  @ApiProperty() @IsString() @IsNotEmpty() messageId!: string;
  @ApiProperty({ enum: HANDLED_TYPES }) @IsIn(HANDLED_TYPES as unknown as string[]) type!: HandledType;
  @ApiProperty({ example: 1 }) @IsInt() @Min(1) version!: number;
  @ApiProperty() @IsISO8601() occurredAt!: string;
  @ApiProperty({ example: 'exhibitor-service' }) @IsString() producer!: string;
  @ApiProperty() @IsObject() data!: Record<string, any>;
}
