import type { Role } from "../app/operations/api";

export type OperationSection = "home" | "venue" | "scan" | "judging" | "inbox";
export function validSection(role:Role,value:unknown):OperationSection {
  if(value==="home"||value==="inbox")return value;
  if(value==="venue"&&!["Admin","Organizer","Exhibitor"].includes(role))return value;
  if(value==="scan"&&(role==="Admin"||role==="Organizer"))return value;
  if(value==="judging"&&role!=="Judge")return value;
  return "home";
}
export function operationLink(organizationId:string,section:OperationSection){
  return "/operations/"+encodeURIComponent(organizationId)+"?section="+section;
}
