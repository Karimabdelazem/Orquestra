import {notFound,redirect} from "next/navigation";
import {Operations} from "../workspace";
export const metadata={title:"Organization operations",robots:{index:false,follow:false}};
export default async function Page({params,searchParams}:{params:Promise<{organizationId:string}>,searchParams:Promise<{section?:string|string[];event?:string|string[]}>}){
  const {organizationId}=await params;
  if(!/^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/.test(organizationId))notFound();
  const {section,event}=await searchParams;
  const eventId=typeof event==="string"&&/^[a-fA-F0-9-]{36}$/.test(event)?event:undefined;
  if(event&&!eventId)notFound();
  if(process.env.ORQ_RELEASE==="1"&&!eventId)redirect("/events");
  const initialSection=typeof section==="string"?section:undefined;
  return <Operations key={organizationId.toLowerCase()+":"+initialSection+":"+eventId} organizationId={organizationId.toLowerCase()} initialSection={initialSection} eventId={eventId}/>;
}
