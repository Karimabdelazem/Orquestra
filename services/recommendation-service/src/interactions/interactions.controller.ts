import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser } from '../common/roles';
import { CreateInteractionDto } from './interactions.dto';
import { InteractionsService } from './interactions.service';

@ApiTags('interactions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('recommendations/interactions')
export class InteractionsController {
  constructor(private readonly interactions: InteractionsService) {}

  @Post()
  @HttpCode(201)
  record(@CurrentUser() user: AuthUser, @Body() dto: CreateInteractionDto) {
    return this.interactions.record(user.sub, dto,new Date(),user.eventId);
  }
}
