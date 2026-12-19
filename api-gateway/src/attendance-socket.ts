import { randomBytes } from "node:crypto";
import { HttpException } from "@nestjs/common";
import type { Server, Socket } from "socket.io";
import type { Actor, Scope } from "../../packages/shared-contracts/src";
import { allow } from "../../packages/transport/src/http";
import { resolveAccountOperations } from "./account-operations";

type Session=Awaited<ReturnType<typeof resolveAccountOperations>>;
type Ticket={actor:Actor;header:string;expires:number;realEvent?:string};
const tickets=new Map<string,Ticket>();
const listeners=new Map<string,Set<()=>void>>();
const active=new Map<string,number>();
let total=0;
const key=(s:Scope,visitor:string)=>s.organizationId+":"+s.eventId+":"+visitor;

function cleanTickets(){
  for(const [id,entry] of tickets)if(entry.expires<=Date.now())tickets.delete(id);
}
export function attendanceTicket(header:string,session:Session){
  allow(session.actor,"Visitor");
  cleanTickets();
  if(tickets.size>=200||[...tickets.values()].filter(x=>x.actor.sub===session.actor.sub).length>=3)
    throw new HttpException("SOCKET_LIMIT",429);
  const ticket=randomBytes(32).toString("hex");
  tickets.set(ticket,{actor:session.actor,header,realEvent:session.context.testWorkspace?undefined:session.actor.eventId,expires:Date.now()+20000});
  return {ticket};
}
export function attendanceChanged(s:Scope,visitorId:unknown){
  if(typeof visitorId!=="string")return;
  for(const listener of listeners.get(key(s,visitorId))??[])listener();
}
async function verify(entry:Ticket){
  const next=await resolveAccountOperations(entry.header,entry.actor.organizationId,entry.realEvent);
  allow(next.actor,"Visitor");
  if(next.actor.sub!==entry.actor.sub||key(next.actor,next.actor.sub)!==key(entry.actor,entry.actor.sub))throw Error("Scope changed");
}

export function installAttendanceSocket(io:Server,origin:string){
  const nsp=io.of("/attendance");
  nsp.use(async(socket,next)=>{
    const id=socket.handshake.auth?.ticket;
    if(socket.handshake.headers.origin!==origin||typeof id!=="string"||! /^[a-f0-9]{64}$/.test(id))return next(new Error("Unauthorized"));
    const entry=tickets.get(id);
    tickets.delete(id); // single use, including failed attempts
    if(!entry||entry.expires<=Date.now())return next(new Error("Unauthorized"));
    try {
      await verify(entry);
      if(total>=200||(active.get(entry.actor.sub)??0)>=3)return next(new Error("Socket limit"));
      socket.data.attendanceEntry=entry;
      next();
    }catch{next(new Error("Unauthorized"));}
  });
  nsp.on("connection",(socket:Socket)=>{
    const entry=socket.data.attendanceEntry as Ticket;
    const account=entry.actor.sub;
    if(total>=200||(active.get(account)??0)>=3){socket.disconnect();return;}
    total++;
    active.set(account,(active.get(account)??0)+1);
    const room=key(entry.actor,account);
    const group=listeners.get(room)??new Set<()=>void>();
    listeners.set(room,group);
    let ended=false,busy=false,pending=false;
    async function send(){
      if(ended||busy)return;
      busy=true;
      const changed=pending;
      pending=false;
      try{
        await verify(entry);
        if(!ended&&changed)socket.emit("attendance-changed");
      }catch{
        if(!ended){socket.emit("access-ended");socket.disconnect();}
      }finally{
        busy=false;
        if(pending&&!ended)void send();
      }
    }
    function notify(){pending=true;void send();}
    group.add(notify);
    const heartbeat=setInterval(()=>void send(),10000);
    const lifetime=setTimeout(()=>socket.disconnect(),45000);
    socket.once("disconnect",()=>{
      ended=true;
      clearInterval(heartbeat);clearTimeout(lifetime);
      group.delete(notify);
      if(!group.size)listeners.delete(room);
      const count=(active.get(account)??1)-1;
      if(count)active.set(account,count);else active.delete(account);
      total--;
      delete socket.data.attendanceEntry;
    });
    socket.emit("attendance-ready");
  });
}
