import {EventArchive} from "@/components/event-archive";
import type {PlannedEvent,PageResult} from "@/lib/planning-client";
export const dynamic="force-static";
export const revalidate=false;
export default async function Page(){
 let events:PlannedEvent[]=[],available=false;
 try{
  const r=await fetch("http://127.0.0.1:4000/api/v1/events?status=completed&limit=100",{cache:"force-cache",signal:AbortSignal.timeout(3500),redirect:"error"});
  if(r.ok){const page:PageResult<PlannedEvent>=await r.json();events=page.data;available=true;}
 }catch{/* The build-time snapshot explicitly displays availability. */}
 return <EventArchive events={events} available={available}/>;
}
