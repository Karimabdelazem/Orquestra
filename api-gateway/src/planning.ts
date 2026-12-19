import {All,Controller,Req,Res,ForbiddenException,ConflictException,NotFoundException,ServiceUnavailableException} from '@nestjs/common';
import type {Request,Response} from 'express';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {ports} from '../../packages/shared-contracts/src';
import {publicPlanningPath,scopedPlanningPath} from '../../packages/shared-contracts/src/planning';
import {resolveAccountOperations} from './account-operations';
const writing=new Set<string>();
@Controller()
export class PlanningGateway{
 @All(['api/v1/events','api/v1/events/*path','api/v1/schedules/*path'])
 async publicRoute(@Req() req:Request,@Res() res:Response){
   const path=req.originalUrl.slice('/api/v1/'.length).split('?')[0];
   if(!publicPlanningPath(path,req.method))throw new NotFoundException('UNKNOWN_PLANNING_ROUTE');
   return this.forward(req,res,path);
 }
 @All('api/v1/planning/:organizationId/*path')
 async scopedRoute(@Req() req:Request,@Res() res:Response){
   const [org,...parts]=req.originalUrl.slice('/api/v1/planning/'.length).split('?')[0].split('/');
   const path=parts.join('/');
   if(!scopedPlanningPath(path,req.method))throw new NotFoundException('UNKNOWN_PLANNING_ROUTE');
   const s=await resolveAccountOperations(req.headers.authorization||'',org);
   if(!['Admin','Organizer'].includes(s.actor.role))throw new ForbiddenException('ROLE_FORBIDDEN');
   if(req.method==="GET")return this.forward(req,res,path,s.authorization);
   if(writing.has(org))throw new ConflictException("PLANNING_BUSY");
   writing.add(org);
   try{return await this.forward(req,res,path,s.authorization);}finally{writing.delete(org);}
 }
 private async forward(req:Request,res:Response,path:string,authorization?:string){
   if(process.env.ORQ_PLANNING!=='1')throw new ServiceUnavailableException('PLANNING_UNAVAILABLE');
   const route=path.startsWith('events')?'events':'schedules';
   const streaming=path.endsWith('/stream');
   const abort=new AbortController();const close=()=>abort.abort();res.once('close',close);
   try{
     const r=await fetch('http://127.0.0.1:'+ports[route]+'/'+path+new URL(req.originalUrl,'http://localhost').search,{
       method:req.method,headers:{'content-type':'application/json',...(authorization?{authorization}:{}),...(streaming&&typeof req.headers['last-event-id']==='string'?{'last-event-id':req.headers['last-event-id']}: {})},
       body:['GET','DELETE'].includes(req.method)?undefined:JSON.stringify(req.body??{}),redirect:'error',cache:'no-store',
       signal:AbortSignal.any([abort.signal,AbortSignal.timeout(streaming?60000:15000)])
     });
     if(streaming&&r.ok&&r.body){
       res.status(r.status).set({'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});
       res.flushHeaders();
       await pipeline(Readable.fromWeb(r.body as import('node:stream/web').ReadableStream),res,{signal:abort.signal});
     }else res.status(r.status).set({'Cache-Control':'no-store','Content-Type':'application/json'}).send(await r.text());
   }catch{
     if(res.headersSent){if(!res.destroyed)res.end();return;}
     if(!abort.signal.aborted)throw new ServiceUnavailableException('PLANNING_UNAVAILABLE');
   }finally{res.off('close',close);}
 }
}
