import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import {Prisma} from '@orq-db/event';
import {message} from '../../../../packages/transport/src/events';
import {Db} from '../db';
import {AuthUser,Role} from '../common/roles';
import {CreateEventDto} from './dto/create-event.dto';
import {ListEventsQueryDto,ListMyEventsQueryDto} from './dto/list-events.query.dto';
import {UpdateEventDto} from './dto/update-event.dto';
import {assertCapacityChangeAllowed,assertEditable,assertTransition,assertValidEventDates,slugify} from './event-rules';
import {toEventResponse} from './event.mapper';
import {Event,EventStatus} from './schemas/event.schema';

const notFound=()=>new NotFoundException({code:'EVENT_NOT_FOUND',message:'Event not found'});
const conflict=(code:string)=>new ConflictException({code,message:code});
function validateFields(dto:UpdateEventDto){
  for(const k of ['title','slug','type','startsAt','endsAt','capacity','timezone'] as const)
    if(dto[k]===null)throw new BadRequestException('INVALID_INPUT');
  if(dto.title!==undefined&&!dto.title.trim())throw new BadRequestException('INVALID_TITLE');
  if(dto.timezone!==undefined)try{new Intl.DateTimeFormat('en',{timeZone:dto.timezone});}catch{throw new BadRequestException('INVALID_TIMEZONE');}
}

@Injectable()
export class EventsService{
 constructor(private readonly db:Db){}
 async create(dto:CreateEventDto,user:AuthUser){
   if(!user.organizationId)throw new ForbiddenException('ORGANIZATION_REQUIRED');
   validateFields(dto);assertValidEventDates(dto);
   const base=slugify(dto.title);let slug=dto.slug??base;
   if(!dto.slug)for(let n=2;await this.db.event.findUnique({where:{slug}});n++)slug=base+'-'+n;
   try{return toEventResponse(await this.db.event.create({data:{...dto,title:dto.title.trim(),slug,organizationId:user.organizationId,createdBy:user.sub}}));}
   catch(e){if((e as {code?:string}).code==='P2002')throw conflict('SLUG_TAKEN');throw e;}
 }
 findPublic(q:ListEventsQueryDto){
   const where:Prisma.EventWhereInput={status:q.status??'published',type:q.type,
     startsAt:q.from||q.to?{gte:q.from,lte:q.to}:undefined,title:q.q?{contains:q.q,mode:'insensitive'}:undefined};
   return this.paginate(where,q.page,q.limit,q.status==='completed'?'desc':'asc');
 }
 findMine(q:ListMyEventsQueryDto,user:AuthUser){
   if(!user.organizationId)throw new ForbiddenException('ORGANIZATION_REQUIRED');
   return this.paginate({organizationId:user.organizationId,status:q.status},q.page,q.limit);
 }
 async findOne(id:string,user?:AuthUser){
   return this.visible(await this.db.event.findUnique({where:{id}}),user);
 }
 async findBySlug(slug:string,user?:AuthUser){
   return this.visible(await this.db.event.findUnique({where:{slug:slug.toLowerCase()}}),user);
 }
 private visible(e:Event|null,user?:AuthUser){
   if(!e||(e.status==='draft'&&!this.owns(e,user)))throw notFound();
   return toEventResponse(e);
 }
 private owns(e:Event,user?:AuthUser){
   return !!user&&e.organizationId===user.organizationId&&user.roles.some(r=>r===Role.Admin||r===Role.Organizer);
 }
 private async owned(tx:Prisma.TransactionClient,id:string,user:AuthUser){
   await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${id}))`;
   const e=await tx.event.findUnique({where:{id}});
   if(!e||(!this.owns(e,user)&&e.status==='draft'))throw notFound();
   if(!this.owns(e,user))throw new ForbiddenException('FORBIDDEN_ORGANIZATION');
   return e;
 }
 async update(id:string,dto:UpdateEventDto,user:AuthUser,authorization?:string){
   validateFields(dto);
   try{return await this.db.$transaction(async tx=>{
     const e=await this.owned(tx,id,user);
     assertEditable(e.status);assertCapacityChangeAllowed(e,dto.capacity);
     // Once published, reservations and schedules depend on these terms.
     if(e.status==='published'&&(['capacity','startsAt','endsAt','registrationOpensAt','registrationClosesAt','timezone'] as const).some(k=>dto[k]!==undefined&&String(dto[k])!==String(e[k])))throw conflict('PUBLISHED_TERMS_LOCKED');
     if(e.status==='draft'&&(['startsAt','endsAt','timezone'] as const).some(k=>dto[k]!==undefined&&String(dto[k])!==String(e[k])))await this.requireEmptyAgenda(id,authorization);
     assertValidEventDates({...e,...dto});
     const updated=await tx.event.update({where:{id},data:{...dto,...(dto.title?{title:dto.title.trim()}:{})}});
     if(updated.status==='published')await this.emit(tx,'event.updated',updated);
     return toEventResponse(updated);
   });}catch(e){if((e as {code?:string}).code==='P2002')throw conflict('SLUG_TAKEN');throw e;}
 }
 publish(id:string,user:AuthUser){return this.change(id,user,'published','event.published');}
 cancel(id:string,user:AuthUser){return this.change(id,user,'cancelled','event.cancelled');}
 complete(id:string,user:AuthUser){return this.change(id,user,'completed','event.updated');}
 private change(id:string,user:AuthUser,status:EventStatus,type:'event.published'|'event.updated'|'event.cancelled'){
   return this.db.$transaction(async tx=>{
     const e=await this.owned(tx,id,user);assertTransition(e.status,status);
     if(status==='published')assertValidEventDates(e);
     const updated=await tx.event.update({where:{id},data:{status,...(status==='published'?{publishedAt:new Date()}: {})}});
     await this.emit(tx,type,updated);return toEventResponse(updated);
   });
 }
 async remove(id:string,user:AuthUser,authorization?:string){
   await this.db.$transaction(async tx=>{
     const e=await this.owned(tx,id,user);if(e.status!=='draft')throw conflict('EVENT_NOT_DRAFT');
     await this.requireEmptyAgenda(id,authorization);
     await tx.event.delete({where:{id}});
   });
 }
 private async requireEmptyAgenda(id:string,authorization?:string){
   const response=await fetch("http://127.0.0.1:4004/schedules/events/"+id,{headers:authorization?{authorization}:{},signal:AbortSignal.timeout(4000),redirect:"error",cache:"no-store"}).catch(()=>null);
   if(!response?.ok)throw new ServiceUnavailableException("SCHEDULES_UNAVAILABLE");
   const data=await response.json();
   if(typeof data.total!=="number")throw new ServiceUnavailableException("SCHEDULES_UNAVAILABLE");
   if(data.total!==0)throw conflict("EVENT_HAS_SESSIONS");
 }
 private async paginate(where:Prisma.EventWhereInput,page:number,limit:number,direction:'asc'|'desc'='asc'){
   const [rows,total]=await this.db.$transaction([this.db.event.findMany({where,take:limit,skip:(page-1)*limit,orderBy:[{startsAt:direction},{id:'asc'}]}),this.db.event.count({where})]);
   return {data:rows.map(toEventResponse),meta:{page,limit,total,pages:Math.ceil(total/limit)}};
 }
 private async emit(tx:Prisma.TransactionClient,type:'event.published'|'event.updated'|'event.cancelled',e:Event){
   const item=message(type,{eventId:e.id,organizationId:e.organizationId,title:e.title,startsAt:e.startsAt.toISOString(),endsAt:e.endsAt.toISOString(),capacity:e.capacity,status:e.status});
   await tx.outbox.create({data:item});
 }
}
