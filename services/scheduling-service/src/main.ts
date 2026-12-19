import {planningApp} from '../../../packages/transport/src/planning-app';
import {Db} from './db';
import {SchedulesController} from './sessions/schedules.controller';
import {ScheduleConflictChecker} from './sessions/schedule-conflict-checker';
import {ScheduleStreamService} from './sessions/schedule-stream.service';
import {SchedulesService} from './sessions/schedules.service';
import {EventsClient} from './events-client/events.client';
import {JwtAuthGuard} from './common/guards/jwt-auth.guard';
import {RolesGuard} from './common/guards/roles.guard';
import {HttpErrorFilter} from './common/filters/http-error.filter';
export async function start(){
 const {app}=await planningApp('schedules',Db,[SchedulesController],[SchedulesService,ScheduleStreamService,ScheduleConflictChecker,EventsClient,JwtAuthGuard,RolesGuard],new HttpErrorFilter());
 return async()=>{await app.close();};
}
if(require.main===module)void start();
