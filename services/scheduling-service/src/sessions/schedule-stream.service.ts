import {Injectable,MessageEvent,OnModuleDestroy} from '@nestjs/common';
import {Observable,Subject,filter} from 'rxjs';
import {Prisma} from '@orq-db/scheduling';
import {Db} from '../db';
import {ScheduleUpdateType} from './schemas/schedule-update.schema';

@Injectable()
export class ScheduleStreamService implements OnModuleDestroy{
 private readonly changes=new Subject<string>();
 constructor(private readonly db:Db){}
 async record(tx:Prisma.TransactionClient,eventId:string,sessionId:string,type:ScheduleUpdateType,payload:Record<string,unknown>){
   await tx.scheduleUpdate.create({data:{eventId,sessionId,type,payload:JSON.parse(JSON.stringify(payload))}});
 }
 changed(eventId:string){this.changes.next(eventId);}
 stream(eventId:string,lastEventId?:string,heartbeatMs=25000):Observable<MessageEvent>{
   return new Observable(sub=>{
     let closed=false,busy=false,again=false,ready=false;
     let cursor=lastEventId&&/^\d{1,18}$/.test(lastEventId)?BigInt(lastEventId):undefined;
     const pump=async()=>{
       if(closed)return;if(busy){again=true;return;}busy=true;
       try{
         if(cursor===undefined)cursor=(await this.db.scheduleUpdate.findFirst({where:{eventId},orderBy:{id:'desc'},select:{id:true}}))?.id??0n;
         const rows=await this.db.scheduleUpdate.findMany({where:{eventId,id:{gt:cursor}},orderBy:{id:'asc'},take:500});
         for(const row of rows){if(closed)return;cursor=row.id;sub.next({id:String(row.id),type:row.type,data:row.payload as object});}
         if(!ready){ready=true;sub.next({id:String(cursor),type:'ready',data:{}});}
         if(rows.length===500)again=true;
       }catch(e){if(!closed)sub.error(e);}
       finally{busy=false;if(again&&!closed){again=false;void pump();}}
     };
     const changes=this.changes.pipe(filter(id=>id===eventId)).subscribe(()=>void pump());
     const heartbeat=setInterval(()=>{if(!closed){void pump();if(cursor!==undefined)sub.next({id:String(cursor),type:'heartbeat',data:{at:new Date().toISOString()}});}},heartbeatMs);
     void pump();
     return ()=>{closed=true;clearInterval(heartbeat);changes.unsubscribe();};
   });
 }
 onModuleDestroy(){this.changes.complete();}
}
