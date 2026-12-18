import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser } from '../common/roles';
import { UpdateInterestsDto } from './interests.dto';
import { InterestsService } from './interests.service';

@ApiTags('interests')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('recommendations/interests')
export class InterestsController {
  constructor(private readonly interests: InterestsService) {}

  @Get('me')
  getMine(@CurrentUser() user: AuthUser) {
    return this.interests.get(user.sub);
  }

  @Put('me')
  setMine(@CurrentUser() user: AuthUser, @Body() dto: UpdateInterestsDto) {
    return this.interests.set(user.sub, dto);
  }
}
