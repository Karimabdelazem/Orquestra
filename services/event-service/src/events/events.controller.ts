import { Body, Controller, Delete, Get, HttpCode, Headers, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ParseEventIdPipe } from '../common/pipes/parse-event-id.pipe';
import { AuthUser, Role } from '../common/roles';
import { CreateEventDto } from './dto/create-event.dto';
import { ListEventsQueryDto, ListMyEventsQueryDto } from './dto/list-events.query.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventsService } from './events.service';

// CONTROLLER: HTTP only – routes, guards, pipes, DTOs. All logic is in EventsService.
@ApiTags('events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard) // GUARDS
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Post()
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'Create a draft event (organizationId comes from the JWT)' })
  create(@Body() dto: CreateEventDto, @CurrentUser() user: AuthUser) {
    return this.events.create(dto, user);
  }

  @Public()
  @Get()
  @ApiOperation({ summary: 'Public list of published events (filters + pagination)' })
  findAll(@Query() query: ListEventsQueryDto) {
    return this.events.findPublic(query);
  }

  // Must be declared before ":id" so "mine" is not read as an id.
  @Get('mine')
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: "My organization's events, all statuses" })
  findMine(@Query() query: ListMyEventsQueryDto, @CurrentUser() user: AuthUser) {
    return this.events.findMine(query, user);
  }

  @Public()
  @Get('slug/:slug')
  @ApiOperation({ summary: 'Event by slug (drafts only for their organization)' })
  findBySlug(@Param('slug') slug: string, @CurrentUser() user?: AuthUser) {
    return this.events.findBySlug(slug, user);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'STABLE event details – used by other services' })
  findOne(@Param('id', ParseEventIdPipe) id: string, @CurrentUser() user?: AuthUser) {
    return this.events.findOne(id, user);
  }

  @Patch(':id')
  @Roles(Role.Organizer, Role.Admin)
  update(@Param('id', ParseEventIdPipe) id: string, @Body() dto: UpdateEventDto, @CurrentUser() user: AuthUser,@Headers("authorization") authorization?:string) {
    return this.events.update(id, dto, user,authorization);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'draft → published (emits event.published)' })
  publish(@Param('id', ParseEventIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.events.publish(id, user);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'published → cancelled (emits event.cancelled)' })
  cancel(@Param('id', ParseEventIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.events.cancel(id, user);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'published → completed (emits event.updated)' })
  complete(@Param('id', ParseEventIdPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.events.complete(id, user);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'Delete a draft event' })
  remove(@Param('id', ParseEventIdPipe) id: string, @CurrentUser() user: AuthUser,@Headers("authorization") authorization?:string) {
    return this.events.remove(id, user,authorization);
  }
}
