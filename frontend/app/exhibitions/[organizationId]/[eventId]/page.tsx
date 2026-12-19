import {notFound} from "next/navigation";
import {ExhibitionWorkspace} from "@/components/exhibition-workspace";
export default async function Page({params}:{params:Promise<{organizationId:string;eventId:string}>}){
 const {organizationId,eventId}=await params;
 if(![organizationId,eventId].every(id=>/^[a-f0-9-]{36}$/i.test(id)))notFound();
 return <ExhibitionWorkspace organizationId={organizationId} eventId={eventId}/>;
}
