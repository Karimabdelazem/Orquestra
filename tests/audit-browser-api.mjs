import assert from "node:assert/strict";
import {randomBytes,randomUUID,createHmac} from "node:crypto";
if(process.env.ORQ_TEST_ISOLATED!=="1"||!process.env.TEST_ADMIN_EMAIL||!process.env.TEST_ADMIN_PASSWORD)throw Error("Run only against an isolated local test stack and fresh test data.");
const base="http://localhost:3000/api/identity/",origin="http://localhost:3000";
let checks=0;
class Client{
 cookies=new Map();
 async request(path,method="GET",body){
  const r=await fetch(base+path,{method,headers:{Origin:origin,Cookie:[...this.cookies].map(([k,v])=>k+"="+v).join("; "),"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
  for(const line of r.headers.getSetCookie()){const [k,v]=line.split(";")[0].split("=");if(v)this.cookies.set(k,v);else this.cookies.delete(k);}
  return r;
 }
 async call(method,path,status,body){
  const r=await this.request(path,method,body),d=r.status===204?null:await r.json();
  assert.equal(r.status,status,method+" "+path+" "+JSON.stringify(d).slice(0,200));checks++;return d;
 }
}
async function publicGet(path,status){const r=await fetch(origin+"/api/planning/"+path);const d=await r.json();assert.equal(r.status,status,path+JSON.stringify(d).slice(0,200));checks++;return d;}
const admin=new Client(),anonymous=new Client();
await admin.call("POST","auth/login",200,{email:process.env.TEST_ADMIN_EMAIL,password:process.env.TEST_ADMIN_PASSWORD});
const a=await admin.call("POST","organizations",201,{name:"Planning "+randomBytes(4).toString("hex")});
const b=await admin.call("POST","organizations",201,{name:"Other "+randomBytes(4).toString("hex")});
async function user(role,org){
 const c=new Client(),email=randomBytes(10).toString("hex")+"@example.test",password=randomBytes(20).toString("hex");
 await c.call("POST","auth/register",201,{name:role,email,password});await c.call("POST","auth/login",200,{email,password});
 if(org){const invite=await admin.call("POST","organizations/"+org.id+"/invitations",201,{role});await c.call("POST","organizations/join",201,{code:invite.code});}
 return c;
}
const organizer=await user("Organizer",a),foreign=await user("Organizer",b),visitor=await user("Visitor"),staff=await user("Staff",a);
const path="planning/"+a.id+"/",other="planning/"+b.id+"/";
const title="Orquestra live "+randomBytes(5).toString("hex");
const start=new Date(Date.now()+86400000),end=new Date(start.getTime()+8*3600000);
const dto={title,type:"conference",startsAt:start.toISOString(),endsAt:end.toISOString(),capacity:2,timezone:"Africa/Cairo",registrationOpensAt:new Date(Date.now()-3600000).toISOString()};
await anonymous.call("POST",path+"events",401,dto);
await visitor.call("POST",path+"events",404,dto);
await foreign.call("POST",path+"events",404,dto);
await organizer.call("POST",path+"events",400,{...dto,endsAt:dto.startsAt});
const e=await organizer.call("POST",path+"events",201,dto);assert.match(e.id,/^[a-f0-9-]{36}$/);assert.equal(e.organizationId,a.id);
await publicGet("events/"+e.id,404);
await foreign.call("GET",other+"events/"+e.id,404);
await organizer.call("GET",path+"events/"+e.id,200);
const found=await organizer.call("GET",path+"events/mine",200);assert(found.data.some(x=>x.id===e.id));
const agendaPath="schedules/events/"+e.id;
const session=(offset,duration,room,name,speaker)=>({title:name,room,startsAt:new Date(start.getTime()+offset*60000).toISOString(),endsAt:new Date(start.getTime()+(offset+duration)*60000).toISOString(),speakers:speaker?[{name:speaker}]:[]});
const s1=await organizer.call("POST",path+agendaPath+"/sessions",201,session(0,60,"Main Hall","Opening","Speaker A"));
const s2=await organizer.call("POST",path+agendaPath+"/sessions",201,session(60,60,"Main Hall","Panel","Speaker B"));
await publicGet(agendaPath,404);
await publicGet("schedules/sessions/"+s1.id,404);
await foreign.call("PATCH",other+"schedules/sessions/"+s1.id,404,{title:"Unauthorized"});
await organizer.call("POST",path+agendaPath+"/sessions",409,session(15,15," main hall ","conflict","Other"));
await organizer.call("POST",path+agendaPath+"/sessions",409,session(15,15,"Lab","conflict","speaker a"));
await organizer.call("POST",path+agendaPath+"/sessions",400,session(-5,2,"Lab","out of range"));
await organizer.call("DELETE",path+"events/"+e.id,409);
await organizer.call("PATCH",path+"events/"+e.id,409,{endsAt:new Date(end.getTime()+3600000).toISOString()});
await organizer.call("PATCH",path+"events/"+e.id,200,{description:"Updated draft"});
await organizer.call("POST",path+"events/"+e.id+"/publish",200,{});
await organizer.call("POST",path+"events/"+e.id+"/publish",409,{});
await publicGet("events/"+e.id,200);
const list=await publicGet("events?q="+encodeURIComponent(title),200);assert.equal(list.data[0].id,e.id);
await organizer.call("PATCH",path+"events/"+e.id,409,{capacity:3});
const r=await fetch(origin+"/api/planning/"+agendaPath+"/stream",{signal:AbortSignal.timeout(30000)});assert.equal(r.status,200);assert.match(r.headers.get("content-type"),/^text\/event-stream/);
const reader=r.body.getReader();let buffer="";const decoder=new TextDecoder();
async function frame(type){
 while(true){
  let i;while((i=buffer.indexOf("\n\n"))>=0){const f=buffer.slice(0,i);buffer=buffer.slice(i+2);if(f.includes("event: "+type))return f;}
  const {done,value}=await reader.read();if(done)throw Error("Stream ended before "+type);buffer+=decoder.decode(value,{stream:true});
 }
}
const ready=await frame("ready");const cursor=ready.match(/id: (\d+)/)?.[1];assert(cursor);
await organizer.call("POST",path+"schedules/sessions/"+s1.id+"/delay?cascade=false",409,{minutes:15});
let ag=await publicGet(agendaPath,200);assert.equal(ag.days.flatMap(d=>d.sessions)[0].startsAt,s1.startsAt);
const shifted=await organizer.call("POST",path+"schedules/sessions/"+s1.id+"/delay?cascade=true",200,{minutes:15});assert.equal(shifted.shifted[0].id,s2.id);
const f=await frame("session.delayed");assert(f.includes(s1.id));await reader.cancel().catch(()=>{});
const replay=await fetch(origin+"/api/planning/"+agendaPath+"/stream",{headers:{"Last-Event-ID":cursor},signal:AbortSignal.timeout(15000)});assert.equal(replay.status,200);
const rr=replay.body.getReader();let replayText="";while(!replayText.includes("session.delayed")){const {done,value}=await rr.read();assert(!done);replayText+=decoder.decode(value,{stream:true});}await rr.cancel().catch(()=>{});console.log("PASS live agenda SSE + Last-Event-ID replay");
// Real event operations use actual UUID and capacity, not fixed demo metadata.
const ops="ops-workspace/"+a.id+"/events/"+e.id+"/";
const snap=await visitor.call("GET",ops+"snapshot",200);assert.equal(snap.context.eventId,e.id);assert.equal(snap.context.capacity,2);assert.equal(snap.context.testWorkspace,false);assert.equal(snap.context.role,"Visitor");assert.deepEqual(snap.context.projects,[]);
await visitor.call("GET","ops-workspace/"+b.id+"/events/"+e.id+"/snapshot",404);
await anonymous.call("GET",ops+"snapshot",401);
const pass=await visitor.call("POST",ops+"registrations",201,{});
await visitor.call("POST",ops+"registrations",409,{});
const v2=await user("Visitor");await v2.call("POST",ops+"registrations",201,{});
const v3=await user("Visitor");await v3.call("POST",ops+"registrations",409,{});
const hall=await organizer.call("POST",ops+"venues",201,{name:"Real hall",capacity:2});
await staff.call("POST",ops+"checkins",201,{pass:pass.pass,action:"entry",scanId:randomUUID()});
const old=await organizer.call("GET","ops-workspace/"+a.id+"/snapshot",200);assert.notEqual(old.context.eventId,e.id);assert(!old.data.zones.some(z=>z.id===hall.id));
let notice=false;for(let i=0;i<30;i++){const rows=await visitor.call("GET",ops+"notifications",200);if(rows.some(n=>n.kind==="event.published")){notice=true;break;}await new Promise(r=>setTimeout(r,250));}assert(notice);
const expo="exhibitions/"+a.id+"/"+e.id+"/";
assert.equal((await fetch(origin+"/"+expo.slice(0,-1))).status,200);
const exhibitor=await user("Exhibitor",a);
assert.equal((await exhibitor.call("GET",expo+"context",200)).role,"Exhibitor");
const draftBody={eventId:e.id,title:"Student Demo",summary:"A real project",category:"ai",tags:["iot"],githubRepoUrl:"https://github.com/demo/example"};
await visitor.call("POST",expo+"projects",403,draftBody);
await anonymous.call("GET",expo+"projects/mine",401);
await exhibitor.call("POST",expo+"projects",403,{...draftBody,eventId:randomUUID()});
await organizer.call("POST",expo+"categories",201,{eventId:e.id,name:"AI"});
const project=await exhibitor.call("POST",expo+"projects",201,draftBody);
assert.equal(project.organizationId,a.id);
await exhibitor.call("PATCH",expo+"projects/"+project.id,200,{summary:"A revised project"});
async function publicExpo(p,status){const r=await fetch("http://127.0.0.1:4000/api/v1/"+p);const d=await r.json();assert.equal(r.status,status,p+JSON.stringify(d));return d;}
await publicExpo("projects/"+project.id,404);
await exhibitor.call("POST",expo+"projects/"+project.id+"/submit",200,{});
await organizer.call("POST",expo+"projects/"+project.id+"/review",200,{decision:"reject",note:"Add evidence"});
await exhibitor.call("PATCH",expo+"projects/"+project.id,200,{summary:"New evidence"});
await exhibitor.call("POST",expo+"projects/"+project.id+"/submit",200,{});
await organizer.call("POST",expo+"projects/"+project.id+"/review",200,{decision:"approve"});
await organizer.call("POST",expo+"projects/"+project.id+"/publish",200,{});
assert.equal((await publicExpo("projects/"+project.id,200)).status,"published");
const live=await visitor.call("GET",ops+"snapshot",200);assert(live.context.projects.some(p=>p.id===project.id));
let recommendation=false;for(let i=0;i<30;i++){const r=await visitor.call("GET",expo+"recommendations",200);if(r.data.some(x=>x.project.id===project.id)){recommendation=true;break;}await new Promise(r=>setTimeout(r,250));}assert(recommendation);
await visitor.call("PUT",expo+"recommendations/interests/me",200,{categories:["ai"],tags:["iot"]});
await visitor.call("POST",expo+"recommendations/interactions",201,{projectId:project.id,type:"like"});
const rec=await visitor.call("GET",expo+"recommendations",200);assert(rec.data.some(x=>x.project.id===project.id&&x.liked));
const webhook=await exhibitor.call("GET",expo+"projects/"+project.id+"/webhook-setup",200);
const payload=JSON.stringify({ref:"refs/heads/main",repository:{html_url:draftBody.githubRepoUrl},head_commit:{id:"123456789",message:"Test signed push",timestamp:new Date().toISOString()}});
const headers={"content-type":"application/json","x-github-event":"push","x-github-delivery":randomUUID(),"x-hub-signature-256":"sha256="+createHmac("sha256",webhook.secret).update(payload).digest("hex")};
const send=async h=>fetch("http://127.0.0.1:4000/api/v1/projects/"+project.id+"/github-webhook",{method:"POST",headers:h,body:payload});
assert.equal((await send({...headers,"x-hub-signature-256":"sha256=bad"})).status,401);
const first=await send(headers);assert.equal(first.status,200);assert((await first.json()).updated);
const again=await send(headers);assert.equal(again.status,200);assert((await again.json()).duplicate);
assert.equal((await fetch(origin+"/projects")).status,200);
assert.equal((await fetch(origin+"/projects/"+project.id)).status,200);
const detail=await publicExpo("projects/"+project.id,200);assert.equal(detail.pushCount,1);assert.equal(detail.lastCommit.message,"Test signed push");assert(!("webhookSecret" in detail));
const remove=await exhibitor.call("POST",expo+"projects",201,{...draftBody,title:"Delete me"});await exhibitor.call("DELETE",expo+"projects/"+remove.id,204);
console.log("PASS real exhibition lifecycle, scope, recommendations, signed webhook and replay");
// Audit consumes the real outbox events and deduplicates deliveries.
await visitor.call("GET",ops+"audit",403);
await foreign.call("GET",ops+"audit",403);
await anonymous.call("GET",ops+"audit",401);
await organizer.call("POST",ops+"audit",404,{});
await organizer.call("GET",ops+"audit?page=-1",400);
await organizer.call("GET",ops+"audit?category=bad",400);
let rows;
for(let i=0;i<30;i++){
 rows=(await organizer.call("GET",ops+"audit",200)).items;
 if(rows.some(x=>x.kind==="project.published")&&rows.some(x=>x.kind==="visitor.checked_in")&&rows.some(x=>x.kind==="event.published"))break;
 await new Promise(r=>setTimeout(r,300));
}
assert(rows.some(x=>x.kind==="project.published"));
assert(rows.some(x=>x.kind==="event.published"));
assert.equal(rows.filter(x=>x.kind==="registration.confirmed").length,2);
assert.equal(rows.filter(x=>x.kind==="visitor.checked_in").length,1);
assert.equal(new Set(rows.map(x=>x.id)).size,rows.length);
const access=await admin.call("GET",ops+"audit?category=access&page=1",200);
assert.equal(access.items.length,1);
assert.equal(access.items[0].kind,"visitor.checked_in");
assert.equal(Object.hasOwn(access.items[0],"visitorId"),false);
assert(!JSON.stringify(access).includes(pass.pass));
const activities=await organizer.call("GET",ops+"audit?category=activity",200);
assert(activities.items.every(x=>!x.kind.startsWith("visitor.")));
assert(activities.items.length>0);
console.log("PASS audit: real outbox activity, duplicate replay, scoped reads, filtered access history, RBAC and validation");
await organizer.call("POST",path+"events/"+e.id+"/cancel",200,{});
await publicExpo("projects/"+project.id,404);
assert(!(await publicExpo("projects?eventId="+e.id,200)).data.length);
await v3.call("POST",ops+"registrations",409,{});
await organizer.call("POST",path+agendaPath+"/sessions",409,session(180,30,"Other","Closed"));
const draft=await organizer.call("POST",path+"events",201,{...dto,title:title+" deleted"});await organizer.call("DELETE",path+"events/"+draft.id,204);
console.log("PASS "+checks+" planning / authenticated scope / operations HTTP checks; notification from event outbox");
