import {notFound} from "next/navigation";
import {Operations} from "../workspace";
export const metadata={title:"Organization operations",robots:{index:false,follow:false}};
export default async function Page({params,searchParams}:{params:Promise<{organizationId:string}>,searchParams:Promise<{section?:string|string[]}>}){
  const {organizationId}=await params;
  if(!/^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/.test(organizationId))notFound();
  const {section}=await searchParams;
  const initialSection=typeof section==="string"?section:undefined;
  return <Operations key={organizationId.toLowerCase()+":"+initialSection} organizationId={organizationId.toLowerCase()} initialSection={initialSection}/>;
}
