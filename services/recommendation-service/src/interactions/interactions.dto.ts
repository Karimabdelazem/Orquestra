import { ApiProperty } from '@nestjs/swagger';
import { IsIn, Matches } from 'class-validator';

export class CreateInteractionDto {
  @ApiProperty({ example: '9c18e6e28debfafa465b6c01' }) @Matches(/^[a-f\d]{24}$/i, { message: 'projectId must be a project id' }) projectId: string;
  @ApiProperty({ enum: ['view', 'like', 'unlike'] }) @IsIn(['view', 'like', 'unlike']) type: 'view' | 'like' | 'unlike';
}
