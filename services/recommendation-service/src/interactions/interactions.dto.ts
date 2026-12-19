import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsUUID } from 'class-validator';

export class CreateInteractionDto {
  @ApiProperty({ example: '3f1c2b4a-9d8e-4a7b-8c6d-1e2f3a4b5c6d' }) @IsUUID('all', { message: 'projectId must be a project id' }) projectId!: string;
  @ApiProperty({ enum: ['view', 'like', 'unlike'] }) @IsIn(['view', 'like', 'unlike']) type!: 'view' | 'like' | 'unlike';
}
