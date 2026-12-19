import {cookies} from "next/headers";
import {PlanningManager,type PlanningInitial} from "@/components/planning-manager";
import type {Organization} from "@/lib/identity-client";
import type {PageResult,PlannedEvent} from "@/lib/planning-client";
export const metadata={title:"Event planning | Orquestra",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
async function initialData(preferred?:string):Promise<PlanningInitial|undefined>{
 const token=(await cookies()).get("orq_identity_page_access")?.value;
 if(!token||token.length>2048||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))return;
 try{
  const request=(path:string)=>fetch("http://127.0.0.1:4000/api/v1/"+path,{headers:{authorization:"Bearer "+token},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
  const orgResponse=await request("organizations");if(!orgResponse.ok)return;
  const list:Organization[]=await orgResponse.json();
  const orgs=list.filter(o=>["Admin","Organizer"].includes(o.role));
  const org=orgs.find(o=>o.id===preferred)?.id??orgs[0]?.id;
  if(!org)return;
  const response=await request("planning/"+org+"/events/mine");if(!response.ok)return;
  const events:PageResult<PlannedEvent>=await response.json();
  return {orgs,org,events};
 }catch{return;}
}
export default async function Page({searchParams}:{searchParams:Promise<{organization?:string}>}){
 const {organization}=await searchParams;
 return <PlanningManager initialOrg={organization} initialData={await initialData(organization)}/>;
}
