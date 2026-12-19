import {notFound} from "next/navigation";
import {PlannedEventPage} from "@/components/planned-event";
export default async function Page({params}:{params:Promise<{eventId:string}>}){
 const {eventId}=await params;
 if(!/^[a-zA-Z0-9-]{1,80}$/.test(eventId))notFound();
 return <PlannedEventPage id={eventId}/>;
}
