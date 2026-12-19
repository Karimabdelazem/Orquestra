import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from '@nestjs/common';
import {Prisma} from '@orq-db/scheduling';
import {Db} from '../db';
import {AuthUser,Role} from '../common/roles';
import {EventsClient,EventSummary} from '../events-client/events.client';
import {CreateSessionDto,DelaySessionDto,UpdateSessionDto} from './dto/session.dto';
import {ScheduleConflictChecker,Slot} from './schedule-conflict-checker';
import {ScheduleStreamService} from './schedule-stream.service';
import {localDay,SessionResponse,toSessionResponse} from './session.mapper';
import {ScheduleUpdateType} from './schemas/schedule-update.schema';

function sessionNotFound(){return new NotFoundException('SESSION_NOT_FOUND');}
function validate(dto:UpdateSessionDto){
 for(const k of ['title','room','startsAt','endsAt','status','speakers'] as const)if(dto[k]===null)throw new BadRequestException('INVALID_INPUT');
 if(dto.title!==undefined&&!dto.title.trim()||dto.room!==undefined&&!dto.room.trim()||dto.speakers?.some(s=>!s.name.trim()))throw new BadRequestException('INVALID_INPUT');
}
function speakerJson(speakers:CreateSessionDto['speakers']):Prisma.InputJsonValue|undefined{
 return speakers===undefined?undefined:speakers.map(s=>({name:s.name.trim(),...(s.title?{title:s.title}:{})}));
}
@Injectable()
export class SchedulesService{
 constructor(private readonly db:Db,private readonly events:EventsClient,private readonly checker:ScheduleConflictChecker,private readonly stream:ScheduleStreamService){}
 async getAgenda(eventId:string,authorization?:string){
   const event=await this.events.getEvent(eventId,authorization);
   const rows=await this.list(this.db,eventId);
   const days=new Map<string,SessionResponse[]>();
   for(const row of rows){const day=localDay(row.startsAt,event.timezone);days.set(day,[...(days.get(day)??[]),row]);}
   return {eventId,timezone:event.timezone,total:rows.length,days:[...days].map(([date,sessions])=>({date,sessions}))};
 }
 async getNowNext(eventId:string,at=new Date(),authorization?:string){
   await this.events.getEvent(eventId,authorization);
   const rows=(await this.list(this.db,eventId)).filter(s=>s.status!=='cancelled'&&s.status!=='done');
   const now=rows.filter(s=>s.startsAt<=at&&at<s.endsAt);
   const rooms=new Map<string,SessionResponse>();
   for(const s of rows)if(s.startsAt>at&&!rooms.has(s.room.toLowerCase()))rooms.set(s.room.toLowerCase(),s);
   return {eventId,at,now,next:[...rooms.values()]};
 }
 async getSession(id:string,authorization?:string){
   const s=await this.row(this.db,id);await this.events.getEvent(s.eventId,authorization);return s;
 }
 async visible(eventId:string,authorization?:string){await this.events.getEvent(eventId,authorization);}
 async create(eventId:string,dto:CreateSessionDto,user:AuthUser,authorization?:string){
   validate(dto);
   return this.mutate(eventId,user,authorization,async(tx,event)=>{
     const candidate:Slot={...dto,speakers:dto.speakers??[]};
     this.checker.validate(candidate,event,await this.list(tx,eventId));
     const s=toSessionResponse(await tx.session.create({data:{...dto,speakers:speakerJson(dto.speakers)??[],eventId}}));
     await this.record(tx,s,'session.created',{message:'New session: '+s.title});
     return s;
   });
 }
 async update(id:string,dto:UpdateSessionDto,user:AuthUser,authorization?:string){
   validate(dto);
   return this.forSession(id,user,authorization,async(tx,event,current)=>{
     this.active(current);
     this.checker.validate({...current,...dto,speakers:dto.speakers??current.speakers},event,await this.list(tx,current.eventId));
     const s=toSessionResponse(await tx.session.update({where:{id},data:{...dto,speakers:speakerJson(dto.speakers)}}));
     await this.record(tx,s,'session.updated',{message:s.title+' was updated'});return s;
   });
 }
 async delay(id:string,dto:DelaySessionDto,cascade:boolean,user:AuthUser,authorization?:string){
   return this.forSession(id,user,authorization,async(tx,event,current)=>{
     this.active(current);if(current.status==='done')throw new ConflictException('SESSION_NOT_ACTIVE');
     const plan=this.checker.planDelay(current,dto.minutes,await this.list(tx,current.eventId),event,cascade);
     const saved:SessionResponse[]=[];
     for(const moved of [plan.delayed,...plan.shifted])saved.push(toSessionResponse(await tx.session.update({where:{id:moved.id},data:{startsAt:moved.startsAt,endsAt:moved.endsAt,status:moved.status==='live'?'live':'delayed',delayMinutes:{increment:dto.minutes}}})));
     const [session,...shifted]=saved;const message=session.title+' delayed '+dto.minutes+' min'+(dto.reason?' – '+dto.reason:'');
     await this.record(tx,session,'session.delayed',{message,shifted});return {session,shifted,message};
   });
 }
 async cancel(id:string,user:AuthUser,authorization?:string){
   return this.forSession(id,user,authorization,async(tx,_event,current)=>{
     this.active(current);const s=toSessionResponse(await tx.session.update({where:{id},data:{status:'cancelled'}}));
     await this.record(tx,s,'session.cancelled',{message:s.title+' has been cancelled'});return s;
   });
 }
 async remove(id:string,user:AuthUser,authorization?:string){
   return this.forSession(id,user,authorization,async(tx,_event,current)=>{
     await tx.session.delete({where:{id}});await this.record(tx,current,'session.deleted',{message:current.title+' was removed'});
   });
 }
 private async row(tx:Prisma.TransactionClient,id:string){
   const r=await tx.session.findUnique({where:{id}});if(!r)throw sessionNotFound();return toSessionResponse(r);
 }
 private async list(tx:Prisma.TransactionClient,eventId:string){
   return (await tx.session.findMany({where:{eventId},orderBy:[{startsAt:'asc'},{room:'asc'},{id:'asc'}]})).map(toSessionResponse);
 }
 private async forSession<T>(id:string,user:AuthUser,auth:string|undefined,fn:(tx:Prisma.TransactionClient,event:EventSummary,current:SessionResponse)=>Promise<T>){
   const original=await this.row(this.db,id);
   return this.mutate(original.eventId,user,auth,async(tx,event)=>fn(tx,event,await this.row(tx,id)));
 }
 private async mutate<T>(eventId:string,user:AuthUser,auth:string|undefined,fn:(tx:Prisma.TransactionClient,event:EventSummary)=>Promise<T>){
   const value=await this.db.$transaction(async tx=>{
     // Serializes conflicting agenda writes per event; the replay record commits with the session changes.
     await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${eventId}))`;
     const event=await this.events.getEvent(eventId,auth);
     if(user.organizationId!==event.organizationId||!user.roles.some(r=>r===Role.Admin||r===Role.Organizer))throw new ForbiddenException('FORBIDDEN_ORGANIZATION');
     if(event.status==='cancelled'||event.status==='completed')throw new ConflictException('EVENT_NOT_EDITABLE');
     return fn(tx,event);
   },{timeout:15000});
   this.stream.changed(eventId);return value;
 }
 private active(s:SessionResponse){if(s.status==='cancelled')throw new ConflictException('SESSION_NOT_ACTIVE');}
 private record(tx:Prisma.TransactionClient,s:SessionResponse,type:ScheduleUpdateType,payload:{message:string;shifted?:SessionResponse[]}){
   return this.stream.record(tx,s.eventId,s.id,type,{session:s,...payload});
 }
}
