import { ForbiddenException, HttpException, NotFoundException, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { sign } from "jsonwebtoken";
import { isUUID } from "class-validator";
import { Actor, Role, ports, Route } from "../../packages/shared-contracts/src";
import { required, call } from "../../packages/transport/src/http";

type Person={id:string;name:string};
type Access={accountId:string;organizationId:string;organizationName:string;role:Role;judges:Person[]};
const roles:Role[]=["Admin","Organizer","Staff","Judge","Visitor","Exhibitor"];
const uuid="[a-fA-F0-9-]{36}";
// Explicit public surface: never forward internal routes or caller-supplied origins.
const rules:Record<string,RegExp>={
  GET:new RegExp("^(registrations|checkins|venues(?:/"+uuid+"|/booths/"+uuid+")?|crowd|judging|awards|notifications|analytics|audit)$"),
  POST:/^(registrations|checkins(?:\/self-exit)?|venues|venues\/booths|crowd\/queue|judging\/assignments|judging\/evaluations|awards\/publish)$/,
  PATCH:new RegExp("^(venues/"+uuid+"|venues/booths/"+uuid+"|notifications/"+uuid+"/read)$"),
  DELETE:new RegExp("^(registrations/"+uuid+"|venues/"+uuid+"|venues/booths/"+uuid+"(?:/assignment)?|crowd/queue)$"),
};
export function allowedWorkspaceRoute(path:string,method:string){return Boolean(rules[method]?.test(path));}
export function workspaceEventId(orgId:string,key:string){
  // Separate namespace from all real/team-owned event IDs and previous demo IDs.
  const b=createHash("sha256").update("orquestra:identity-operations-test:v1:"+orgId+":"+key).digest().subarray(0,16);
  b[6]=(b[6]&15)|0x50;b[8]=(b[8]&63)|0x80;
  const h=b.toString("hex");return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
}
export async function resolveAccountOperations(header:string,orgId:string,requestedEventId?:string){
  if(process.env.ORQ_IDENTITY_WORKSPACE!=="1")throw new NotFoundException("WORKSPACE_DISABLED");
  if(!isUUID(orgId)||!header.startsWith("Bearer ")||header.length>2048)throw new UnauthorizedException("INVALID_SESSION");
  if(requestedEventId&&!isUUID(requestedEventId))throw new NotFoundException("EVENT_NOT_FOUND");
  let event:{id:string;organizationId:string;title:string;capacity:number;status:string;registrationOpensAt?:string|null;registrationClosesAt?:string|null;startsAt:string}|undefined;
  if(requestedEventId){
    // Only public, real events are open to operational accounts.
    if(process.env.ORQ_PLANNING!=="1")throw new ServiceUnavailableException("PLANNING_UNAVAILABLE");
    const e=await fetch("http://127.0.0.1:4003/events/"+requestedEventId,{signal:AbortSignal.timeout(8000),redirect:"error",cache:"no-store"}).catch(()=>null);
    if(e?.status===404)throw new NotFoundException("EVENT_NOT_FOUND");
    if(!e?.ok)throw new ServiceUnavailableException("PLANNING_UNAVAILABLE");
    event=await e.json();
    if(!event||event.id!==requestedEventId||event.organizationId!==orgId||event.status==="draft")throw new NotFoundException("EVENT_NOT_FOUND");
  }
  let response:Response;
  try{response=await fetch("http://127.0.0.1:4002/organizations/"+orgId+"/operations-access",{headers:{authorization:header},signal:AbortSignal.timeout(8000),redirect:"error",cache:"no-store"});}
  catch{throw new ServiceUnavailableException("IDENTITY_UNAVAILABLE");}
  if(response.status===401)throw new UnauthorizedException("INVALID_SESSION");
  let publicVisitor:Access|undefined;
  if(response.status===404&&event){
    // A signed-in visitor needs no organization invitation for a public event.
    const me=await fetch("http://127.0.0.1:4001/users/me",{headers:{authorization:header},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)}).catch(()=>null);
    if(me?.status===401)throw new UnauthorizedException("INVALID_SESSION");
    if(!me?.ok)throw new ServiceUnavailableException("IDENTITY_UNAVAILABLE");
    const account=await me.json();
    if(!isUUID(account.id)||account.platformRole!=="Visitor")throw new ForbiddenException("ROLE_FORBIDDEN");
    publicVisitor={accountId:account.id,organizationId:orgId,organizationName:"",role:"Visitor",judges:[]};
  }
  if(response.status===404&&!publicVisitor)throw new NotFoundException("ORGANIZATION_NOT_FOUND");
  if(response.status===403)throw new ForbiddenException("ROLE_FORBIDDEN");
  if(!response.ok&&!publicVisitor)throw new ServiceUnavailableException("IDENTITY_UNAVAILABLE");
  const a=publicVisitor??await response.json().catch(()=>null) as Access|null;
  if(!a||!isUUID(a.accountId)||a.organizationId!==orgId||!roles.includes(a.role)||typeof a.organizationName!=="string"||
    !Array.isArray(a.judges)||!a.judges.every(j=>isUUID(j.id)&&typeof j.name==="string"))
    throw new ServiceUnavailableException("IDENTITY_UNAVAILABLE");
  const eventId=requestedEventId??workspaceEventId(orgId,"event");
  const projects=event?[]:[1,2,3].map(n=>({id:workspaceEventId(orgId,"project-"+n),name:"Sample project "+n}));
  if(event&&process.env.ORQ_EXHIBITIONS==="1"){
    for(let page=1;page<=20;page++){
      const response=await fetch("http://127.0.0.1:4009/projects?eventId="+eventId+"&limit=100&page="+page,{cache:"no-store",signal:AbortSignal.timeout(8000)}).catch(()=>null);
      if(!response?.ok)throw new ServiceUnavailableException("EXHIBITIONS_UNAVAILABLE");
      const result=await response.json() as {data:{id:string;title:string;organizationId:string;eventId:string;status:string}[];meta:{pages:number}};
      for(const p of result.data)if(p.organizationId===orgId&&p.eventId===eventId&&p.status==="published"&&isUUID(p.id))projects.push({id:p.id,name:p.title});
      if(page>=result.meta.pages)break;
    }
  }
  const now=Date.now();
  const open=event?event.status==="published"&&(!event.registrationOpensAt||Date.parse(event.registrationOpensAt)<=now)&&now<=Date.parse(event.registrationClosesAt??event.startsAt):true;
  const actor:Actor={sub:a.accountId,organizationId:orgId,eventId,role:a.role,capacity:event?.capacity??100,published:open,projects,judgeIds:a.judges.map(j=>j.id)};
  // This token is only for server-to-server calls; never returned to the browser.
  const token=sign(actor,required("JWT_SECRET"),{algorithm:"HS256",issuer:"orquestra-local",audience:"orquestra-ops",expiresIn:90});
  return {actor,authorization:"Bearer "+token,context:{organizationName:a.organizationName,organizationId:orgId,eventId,role:a.role,capacity:actor.capacity,projects,judges:a.judges,testWorkspace:!event,...(event?{eventTitle:event.title,eventStatus:event.status}:{})}};
}
type Resolved=Awaited<ReturnType<typeof resolveAccountOperations>>;
async function get(scope:Resolved,path:Route,optional=false){
  let r:Response;
  try{r=await fetch("http://127.0.0.1:"+ports[path]+"/"+path,{headers:{authorization:scope.authorization},cache:"no-store",signal:AbortSignal.timeout(12000),redirect:"error"});}
  catch{throw new ServiceUnavailableException("SERVICE_UNAVAILABLE");}
  if(optional&&r.status===403)return undefined;
  const data=await r.json().catch(()=>null);
  if(!r.ok)throw new HttpException(typeof data?.code==="string"?data.code:"SERVICE_UNAVAILABLE",r.status);
  if(data===null)throw new ServiceUnavailableException("SERVICE_UNAVAILABLE");
  return data;
}
type VisitStatus = {
  occupancy: {zoneId:string;occupied:number}[];
  visit?: {inside:boolean;zoneId:string|null;revision:number};
};
export function visitStatus(authorization:string){
  return call<VisitStatus>("checkins","/checkins/status",authorization);
}
export async function accountSnapshot(s:Resolved){
  const role=s.actor.role,manage=role==="Admin"||role==="Organizer";
  const [zones,halls,notices,stats,passes,judging,board,status]=await Promise.all([
    get(s,"crowd"),get(s,"venues"),get(s,"notifications"),manage?get(s,"analytics"):undefined,
    role==="Visitor"?get(s,"registrations"):undefined,manage||role==="Judge"?get(s,"judging"):undefined,get(s,"awards",true),visitStatus(s.authorization)
  ]);
  const current = zones.map((zone:{id:string;capacity:number;myPlace:number})=>{
    const occupied=status.occupancy.find(row=>row.zoneId===zone.id)?.occupied??0;
    return {...zone,occupied,level:occupied>=zone.capacity?"full":occupied*4>=zone.capacity*3?"busy":"normal",
      myPlace:status.visit?.zoneId===zone.id?0:zone.myPlace};
  });
  return {context:s.context,data:{zones:current,halls,notices,stats,ticket:passes?.items?.[0],judging,board,visit:status.visit}};
}
