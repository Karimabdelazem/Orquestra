import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  MessageEvent,
  Param,
  Patch,
  Post,
  Query,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ParseEventIdPipe } from '../common/pipes/parse-event-id.pipe';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { AuthUser, Role } from '../common/roles';
import { CreateSessionDto, DelayQueryDto, DelaySessionDto, NowQueryDto, UpdateSessionDto } from './dto/session.dto';
import { ScheduleStreamService } from './schedule-stream.service';
import { SchedulesService } from './schedules.service';

// CONTROLLER: HTTP + SSE routes of the agenda. Logic lives in SchedulesService / ScheduleStreamService.
@ApiTags('schedules')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard) // GUARDS
@Controller('schedules')
export class SchedulesController {
  constructor(
    private readonly schedules: SchedulesService,
    private readonly stream: ScheduleStreamService,
  ) {}

  @Post('events/:eventId/sessions')
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'Add a session (room / speaker / event-window conflict checks)' })
  create(
    @Param('eventId', ParseEventIdPipe) eventId: string,
    @Body() dto: CreateSessionDto,
    @CurrentUser() user: AuthUser,
    @Headers('authorization') authorization?: string,
  ) {
    return this.schedules.create(eventId, dto, user, authorization);
  }

  @Public()
  @Get('events/:eventId')
  @ApiOperation({ summary: 'Full agenda grouped by day, sorted by time' })
  agenda(@Param('eventId', ParseEventIdPipe) eventId: string,@Headers('authorization') auth?:string) {
    return this.schedules.getAgenda(eventId,auth);
  }

  @Public()
  @Get('events/:eventId/now')
  @ApiOperation({ summary: 'The "now" and "next" sessions (?at= to simulate a time)' })
  now(@Param('eventId', ParseEventIdPipe) eventId: string, @Query() query: NowQueryDto,@Headers('authorization') auth?:string) {
    return this.schedules.getNowNext(eventId, query.at,auth);
  }

  // REAL-TIME FEATURE: Server-Sent Events. One long HTTP response; the server pushes agenda changes.
  // Nest sets Content-Type: text/event-stream, Cache-Control: no-cache and X-Accel-Buffering: no.
  @Public()
  @Sse('events/:eventId/stream')
  @ApiProduces('text/event-stream')
  @ApiHeader({ name: 'Last-Event-ID', required: false, description: 'Sent automatically by the browser on reconnect' })
  @ApiOperation({ summary: 'SSE live agenda – session.created | updated | delayed | cancelled | deleted, heartbeat every 25 s' })
  async liveAgenda(
    @Param('eventId', ParseEventIdPipe) eventId: string,
    @Headers('last-event-id') lastEventId?: string,
    @Headers('authorization') auth?:string,
  ): Promise<Observable<MessageEvent>> {
    await this.schedules.visible(eventId,auth);
    return this.stream.stream(eventId,lastEventId);
  }

  @Public()
  @Get('sessions/:id')
  findOne(@Param('id', ParseObjectIdPipe) id: string,@Headers('authorization') auth?:string) {
    return this.schedules.getSession(id,auth);
  }

  @Patch('sessions/:id')
  @Roles(Role.Organizer, Role.Admin)
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateSessionDto,
    @CurrentUser() user: AuthUser,
    @Headers('authorization') authorization?: string,
  ) {
    return this.schedules.update(id, dto, user, authorization);
  }

  @Post('sessions/:id/delay')
  @HttpCode(200)
  @Roles(Role.Organizer, Role.Admin)
  @ApiOperation({ summary: 'Delay a session; 409 on conflict unless ?cascade=true' })
  delay(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: DelaySessionDto,
    @Query() query: DelayQueryDto,
    @CurrentUser() user: AuthUser,
    @Headers('authorization') authorization?: string,
  ) {
    return this.schedules.delay(id, dto, query.cascade === 'true', user, authorization);
  }

  @Post('sessions/:id/cancel')
  @HttpCode(200)
  @Roles(Role.Organizer, Role.Admin)
  cancel(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Headers('authorization') authorization?: string,
  ) {
    return this.schedules.cancel(id, user, authorization);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @Roles(Role.Organizer, Role.Admin)
  remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Headers('authorization') authorization?: string,
  ) {
    return this.schedules.remove(id, user, authorization);
  }
}
