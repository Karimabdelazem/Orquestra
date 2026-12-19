import { Body, Controller, ForbiddenException, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser, Role } from '../common/roles';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto, ListCategoriesQueryDto } from './dto/category.dto';

@ApiTags('categories')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Public()
  @Get()
  list(@Query() query: ListCategoriesQueryDto) {
    return this.categories.list(query.eventId);
  }

  @Post()
  @Roles(Role.Organizer, Role.Admin)
  create(@Body() dto: CreateCategoryDto,@CurrentUser() user:AuthUser) {
    if(dto.eventId!==user.eventId) throw new ForbiddenException("EVENT_SCOPE");
    return this.categories.create(dto);
  }
}
