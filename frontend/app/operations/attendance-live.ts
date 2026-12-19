import {useEffect,useState} from "react";
import {accountApi,base,WorkspaceError} from "./api";

type Socket={
  on:(name:string,fn:()=>void)=>void;
  disconnect:()=>void;
};
type SocketClient=(url:string,options:{
  auth:{ticket:string};transports:["websocket"];reconnection:false;timeout:number;
})=>Socket;

export function useAttendanceLive(
  organizationId:string|undefined,enabled:boolean,scriptLoaded:boolean,refresh:()=>Promise<boolean>,eventId?:string,
){
  const [status,setStatus]=useState<"connecting"|"live"|"offline">("connecting");
  useEffect(()=>{
    if(!enabled||!organizationId||!scriptLoaded)return;
    const io=(window as Window&{io?:SocketClient}).io;
    if(!io){setStatus("offline");return;}
    let stopped=false,connecting=false,socket:Socket|undefined;
    let retry:ReturnType<typeof setTimeout>,timer:ReturnType<typeof setTimeout>;
    let busy=false,pending=false;
    function synchronize(){
      pending=true;
      clearTimeout(timer);
      timer=setTimeout(async()=>{
        if(stopped||busy)return;
        busy=true;pending=false;
        try{await refresh();}
        finally{busy=false;if(pending&&!stopped)synchronize();}
      },140);
    }
    function reconnect(){
      if(stopped)return;
      setStatus("offline");
      clearTimeout(retry);
      retry=setTimeout(()=>void connect(),2500);
    }
    async function connect(){
      if(stopped||connecting)return;
      connecting=true;
      setStatus("connecting");
      socket?.disconnect();
      try{
        const {ticket}=await accountApi<{ticket:string}>(organizationId!,"attendance-ticket","POST",{},eventId);
        if(stopped)return;
        const next=io!(base+"/attendance",{auth:{ticket},transports:["websocket"],reconnection:false,timeout:5000});
        socket=next;
        next.on("attendance-ready",()=>{if(!stopped&&socket===next){setStatus("live");synchronize();}});
        next.on("attendance-changed",()=>{if(!stopped&&socket===next)synchronize();});
        next.on("access-ended",()=>{if(!stopped&&socket===next)synchronize();});
        next.on("disconnect",()=>{if(socket===next)reconnect();});
        next.on("connect_error",()=>{if(socket===next)reconnect();});
      }catch(error){
        if(stopped)return;
        if(error instanceof WorkspaceError&&[401,403,404].includes(error.status)){
          setStatus("offline");synchronize();return;
        }
        reconnect();
      }finally{connecting=false;}
    }
    void connect();
    return()=>{stopped=true;clearTimeout(timer);clearTimeout(retry);socket?.disconnect();setStatus("connecting");};
  },[organizationId,enabled,scriptLoaded,refresh,eventId]);
  return enabled?status:"connecting";
}
