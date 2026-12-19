import {operationsRoot} from "./api";
import { useEffect, useState } from "react";

export function useNotificationPoll(
  organizationId:string|undefined,enabled:boolean,refresh:()=>Promise<boolean>,eventId?:string,
){
  const [status,setStatus]=useState<"connecting"|"live"|"offline">("connecting");
  useEffect(()=>{
    if(!enabled||!organizationId)return;
    const stop=new AbortController();
    let cursor:string|undefined,timer:ReturnType<typeof setTimeout>;
    const delay=(ms:number)=>new Promise<void>(resolve=>{
      const end=()=>{clearTimeout(timer);stop.signal.removeEventListener("abort",end);resolve();};
      timer=setTimeout(end,ms);
      stop.signal.addEventListener("abort",end,{once:true});
      if(stop.signal.aborted)end();
    });
    async function run(){
      while(!stop.signal.aborted){
        if(document.hidden){await delay(1000);continue;}
        try{
          const path=operationsRoot(organizationId!,eventId)+"/notifications/wait";
          const r=await fetch(path+(cursor?"?cursor="+cursor:""),{
            cache:"no-store",credentials:"same-origin",
            signal:AbortSignal.any([stop.signal,AbortSignal.timeout(50000)]),
          });
          if(!r.ok){
            if([401,403,404].includes(r.status)&&!stop.signal.aborted){
              setStatus("offline");await refresh();return;
            }
            throw Error("Poll unavailable");
          }
          const data=await r.json() as {cursor:string};
          if(!/^[a-f0-9]{64}$/.test(data.cursor))throw Error("Invalid cursor");
          if(stop.signal.aborted)break;
          setStatus("live");
          if(data.cursor!==cursor){
            if(await refresh())cursor=data.cursor;
            else await delay(1500);
          }
        }catch{
          if(stop.signal.aborted)break;
          setStatus("offline");
          await delay(4000);
        }
      }
    }
    setStatus("connecting");
    void run();
    return()=>{stop.abort();clearTimeout(timer);setStatus("connecting");};
  },[organizationId,enabled,refresh,eventId]);
  return enabled?status:"connecting";
}
