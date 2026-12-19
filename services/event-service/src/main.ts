import {planningApp} from '../../../packages/transport/src/planning-app';
import {ConnectBus,outbox,rabbit} from '../../../packages/transport/src/events';
import {Db} from './db';
import {EventsController} from './events/events.controller';
import {EventsService} from './events/events.service';
import {JwtAuthGuard} from './common/guards/jwt-auth.guard';
import {RolesGuard} from './common/guards/roles.guard';
import {HttpErrorFilter} from './common/filters/http-error.filter';
export async function start(connect:ConnectBus=rabbit){
 const {app,database}=await planningApp('events',Db,[EventsController],[EventsService,JwtAuthGuard,RolesGuard],new HttpErrorFilter());
 const bus=await connect('events');
 const flush=outbox(()=>database.outbox.findMany({take:50,orderBy:[{createdAt:'asc'},{id:'asc'}]}),id=>database.outbox.delete({where:{id}}));
 let pending=false;
 const timer=setInterval(async()=>{if(pending)return;pending=true;try{await flush(bus);}catch{console.error('events outbox pending, will retry');}finally{pending=false;}},400);
 return async()=>{clearInterval(timer);await bus.close();await app.close();};
}
if(require.main===module)void start();
