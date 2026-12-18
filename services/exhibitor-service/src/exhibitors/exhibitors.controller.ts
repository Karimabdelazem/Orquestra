import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { AuthUser, Role } from '../common/roles';
import { UpsertExhibitorDto } from './dto/exhibitor.dto';
import { ExhibitorsService } from './exhibitors.service';

@ApiTags('exhibitors')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('exhibitors')
export class ExhibitorsController {
  constructor(private readonly exhibitors: ExhibitorsService) {}

  @Get('me')
  @Roles(Role.Exhibitor)
  getMine(@CurrentUser() user: AuthUser) {
    return this.exhibitors.getMine(user);
  }

  @Put('me')
  @Roles(Role.Exhibitor)
  upsertMine(@Body() dto: UpsertExhibitorDto, @CurrentUser() user: AuthUser) {
    return this.exhibitors.upsertMine(dto, user);
  }

  @Public()
  @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.exhibitors.findOne(id);
  }
}
