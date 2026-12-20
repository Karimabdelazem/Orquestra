import { randomUUID } from "node:crypto";
import { Actor, Message } from "../packages/shared-contracts/src";
import { History, projectEntry, receive } from "../services/audit-service/src/feature";
import { Db } from "../services/audit-service/src/db";
const org=randomUUID(),event=randomUUID(),visitor=randomUUID();
const input:Message={messageId:randomUUID(),type:"visitor.zone_entered",producer:"checkin-service",version:1,occurredAt:"2026-12-20T12:00:00.000Z",data:{organizationId:org,eventId:event,visitorId:visitor,registrationId:randomUUID(),scanId:randomUUID(),zoneId:randomUUID(),revision:1}};
const actor:Actor={organizationId:org,eventId:event,sub:randomUUID(),role:"Organizer",capacity:100,published:true,projects:[],judgeIds:[]};
test("audit projects only safe, scoped fields and preserves source date",()=>{
 const value=projectEntry({...input,data:{...input.data,summary:"sensitive",total:42}});
 expect(value).toEqual({id:input.messageId,organizationId:org,eventId:event,kind:input.type,source:input.producer,subjectId:visitor,zoneId:input.data.zoneId,occurredAt:new Date(input.occurredAt)});
});
test("rejects spoofed producer and invalid event",()=>{
 expect(()=>projectEntry({...input,producer:"fake"})).toThrow();
 expect(()=>projectEntry({...input,data:{...input.data,eventId:"invalid"}})).toThrow();
});
test("consumer inserts by unique event id with duplicate skipping",async()=>{
 const createMany=jest.fn().mockResolvedValue({count:1});
 await receive({auditEntry:{createMany}} as unknown as Db,input);
 expect(createMany).toHaveBeenCalledWith({data:[projectEntry(input)],skipDuplicates:true});
});
test("history always scopes organization/event and bounds result pages",async()=>{
 const findMany=jest.fn().mockResolvedValue(Array.from({length:31},(_,id)=>({id})));
 const history=new History({auditEntry:{findMany}} as unknown as Db);
 const out=await history.list(actor,{page:2,category:"access"});
 expect(findMany).toHaveBeenCalledWith(expect.objectContaining({where:{organizationId:org,eventId:event,kind:{startsWith:"visitor."}},skip:30,take:31}));
 expect(out.items).toHaveLength(30);expect(out.hasMore).toBe(true);
});
test("visitor cannot read audit history",async()=>{
 const findMany=jest.fn();
 const history=new History({auditEntry:{findMany}} as unknown as Db);
 await expect(history.list({...actor,role:"Visitor"},{page:1,category:"all"})).rejects.toThrow("ROLE_FORBIDDEN");
 expect(findMany).not.toHaveBeenCalled();
});
