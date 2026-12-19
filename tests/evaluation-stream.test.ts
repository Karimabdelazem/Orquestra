import "reflect-metadata";
import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { Controller, Get } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import * as access from "../api-gateway/src/account-operations";
import { evaluationChanged, streamEvaluation } from "../api-gateway/src/evaluation-stream";
import { RequestTimingInterceptor } from "../packages/transport/src/timing";

type Session = Awaited<ReturnType<typeof access.resolveAccountOperations>>;
const session = (): Session => {
  const actor: Session["actor"] = {
    sub: randomUUID(),organizationId: randomUUID(),eventId: randomUUID(),
    role:"Organizer",capacity:100,published:true,projects:[],judgeIds:[],
  };
  return {actor,authorization:"test-only",context:{
    organizationName:"Test",organizationId:actor.organizationId,eventId:actor.eventId,
    role:actor.role,capacity:100,projects:[],judges:[],testWorkspace:true,
  }};
};
class StreamResponse extends EventEmitter {
  frames: string[]=[];
  writableEnded=false;
  destroyed=false;
  status(){return this;}
  set(){return this;}
  flushHeaders(){}
  write(frame:string){this.frames.push(frame);return true;}
  end(){this.writableEnded=true;this.emit("close");}
}
const req={headers:{authorization:"Bearer test"}} as Request;
const subscribe=(s:Session,r:StreamResponse)=>streamEvaluation(req,r as unknown as Response,s);
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));

test("SSE sends scoped signals, checks roles again and cleans up",async()=>{
  const a=session(),b=session();
  let current=a;
  const mock=jest.spyOn(access,"resolveAccountOperations").mockImplementation(async(_header,id)=>id===a.actor.organizationId?current:b);
  const x=new StreamResponse(),y=new StreamResponse();
  try {
    subscribe(a,x);subscribe(b,y);
    expect(x.frames[0]).toContain("event: ready");
    evaluationChanged(a.actor);
    await tick();
    expect(x.frames.join("")).toContain("event: evaluation-changed");
    expect(y.frames.join("")).not.toContain("evaluation-changed");
    current={...a,actor:{...a.actor,role:"Visitor"}};
    evaluationChanged(a.actor);await tick();
    expect(x.frames.join("")).toContain("access-ended");
    expect(x.writableEnded).toBe(true);
    const n=x.frames.length;
    evaluationChanged(a.actor);await tick();
    expect(x.frames).toHaveLength(n);
    expect(()=>subscribe(current,new StreamResponse())).toThrow();
  } finally {x.end();y.end();mock.mockRestore();}
});

test("SSE limits connections and releases capacity on disconnect",()=>{
  const a=session(),streams=Array.from({length:6},()=>new StreamResponse());
  try{
    streams.slice(0,5).forEach(r=>subscribe(a,r));
    expect(()=>subscribe(a,streams[5])).toThrow("STREAM_LIMIT");
    streams[0].end();
    expect(()=>subscribe(a,streams[5])).not.toThrow();
  }finally{streams.forEach(r=>r.end());}
});

@Controller()
class Health {
  @Get("health") health(){return {ok:true};}
}
test("Nest timing interceptor reports successful handler latency",async()=>{
  const module=await Test.createTestingModule({controllers:[Health]}).compile();
  const app=module.createNestApplication();
  app.useGlobalInterceptors(new RequestTimingInterceptor());
  await app.init();
  try{
    const response=await request(app.getHttpServer()).get("/health").expect(200);
    expect(response.headers["server-timing"]).toMatch(/^app;dur=\d+\.\d{2}$/);
    expect(response.body).toEqual({ok:true});
  }finally{await app.close();}
});
