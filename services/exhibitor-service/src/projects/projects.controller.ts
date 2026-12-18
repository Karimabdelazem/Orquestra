import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { AuthUser, Role } from '../common/roles';
import { CreateProjectDto, ListProjectsQueryDto, ReviewProjectDto, ReviewQueueQueryDto, UpdateProjectDto } from './dto/project.dto';
import { ProjectsService } from './projects.service';

// CONTROLLER: HTTP only – routes, guards, pipes, DTOs. All logic lives in ProjectsService.
@ApiTags('projects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Post()
  @Roles(Role.Exhibitor)
  @ApiOperation({ summary: 'Create a project draft' })
  create(@Body() dto: CreateProjectDto, @CurrentUser() user: AuthUser) {
    return this.projects.create(dto, user);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Public catalog – published projects (filters + pagination)' })
  findPublished(@Query() query: ListProjectsQueryDto) {
    return this.projects.findPublished(query);
  }

  @Get('mine')
  @Roles(Role.Exhibitor)
  @ApiOperation({ summary: 'My projects, any status' })
  findMine(@CurrentUser() user: AuthUser) {
    return this.projects.findMine(user);
  }

  @Get('review-queue')
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: "Projects waiting for my organization's review (submitted or approved)" })
  reviewQueue(@Query() query: ReviewQueueQueryDto, @CurrentUser() user: AuthUser) {
    return this.projects.reviewQueue(query, user);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'One project – public when published, otherwise only owner / organizers' })
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user?: AuthUser) {
    return this.projects.findOne(id, user);
  }

  @Patch(':id')
  @Roles(Role.Exhibitor)
  @ApiOperation({ summary: 'Edit my project (only draft or rejected)' })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdateProjectDto, @CurrentUser() user: AuthUser) {
    return this.projects.update(id, dto, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(Role.Exhibitor)
  @ApiOperation({ summary: 'Delete my draft' })
  remove(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.projects.remove(id, user);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @Roles(Role.Exhibitor)
  @ApiOperation({ summary: "Submit for review – checks Omar's event is published" })
  submit(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.projects.submit(id, user);
  }

  @Post(':id/review')
  @HttpCode(200)
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'Approve or reject (a note is required when rejecting)' })
  review(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: ReviewProjectDto, @CurrentUser() user: AuthUser) {
    return this.projects.review(id, dto, user);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'Publish an approved project → emits project.published' })
  publish(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.projects.publish(id, user);
  }

  @Get(':id/webhook-setup')
  @Roles(Role.Exhibitor)
  @ApiOperation({ summary: 'Payload URL + secret to paste into GitHub → Settings → Webhooks' })
  webhookSetup(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.projects.webhookSetup(id, user);
  }
}
