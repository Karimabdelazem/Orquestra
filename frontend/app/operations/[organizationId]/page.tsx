import {notFound} from "next/navigation";
import {Operations} from "../workspace";
export const metadata={title:"Organization operations",robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{organizationId:string}>}){
  const {organizationId}=await params;
  if(!/^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/.test(organizationId))notFound();
  return <Operations key={organizationId.toLowerCase()} organizationId={organizationId.toLowerCase()}/>;
}
