import {PublicEvents} from "@/components/public-events";
import type {PlannedEvent,PageResult} from "@/lib/planning-client";

// Public data only. Revalidate server-rendered list every minute.
export const revalidate=60;
export default async function Page(){
 let initial:PageResult<PlannedEvent>|undefined;
 try{
   const r=await fetch("http://127.0.0.1:4000/api/v1/events?limit=12",{next:{revalidate:60},signal:AbortSignal.timeout(3500),redirect:"error"});
   if(r.ok)initial=await r.json();
 }catch{/* The client retries if the API was unavailable during prerendering. */}
 return <PublicEvents initial={initial}/>;
}
