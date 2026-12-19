import {All,Controller,Req,Res,NotFoundException,ServiceUnavailableException,RawBodyRequest} from "@nestjs/common";
import type {Request,Response} from "express";
import {resolveAccountOperations} from "./account-operations";
const id="[a-fA-F0-9-]{36}";
const publicGet=new RegExp("^(projects(?:/"+id+")?|categories|exhibitors/"+id+"|recommendations/(?:trending|similar/"+id+"))$");
const scoped:Record<string,RegExp>={
 GET:new RegExp("^(context|projects(?:/mine|/review-queue|/"+id+"(?:/webhook-setup)?)?|categories|exhibitors/me|recommendations(?:/interests/me)?)$"),
 POST:new RegExp("^(projects(?:/"+id+"/(?:submit|review|publish))?|categories|recommendations/interactions)$"),
 PATCH:new RegExp("^projects/"+id+"$"),
 DELETE:new RegExp("^projects/"+id+"$"),
 PUT:/^(exhibitors\/me|recommendations\/interests\/me)$/
};
@Controller()
export class ExhibitionsGateway {
 @All(["api/v1/projects","api/v1/projects/*path","api/v1/categories","api/v1/exhibitors/*path","api/v1/recommendations/*path"])
 async publicRoute(@Req() req:RawBodyRequest<Request>,@Res() res:Response) {
  const path=req.originalUrl.slice("/api/v1/".length).split("?")[0];
  const webhook=req.method==="POST"&&new RegExp("^projects/"+id+"/github-webhook$").test(path);
  if(!(req.method==="GET"&&publicGet.test(path))&&!webhook)throw new NotFoundException("UNKNOWN_EXHIBITION_ROUTE");
  return this.forward(req,res,path,undefined,undefined,webhook);
 }
 @All("api/v1/exhibitions/:org/:event/*path")
 async accountRoute(@Req() req:RawBodyRequest<Request>,@Res() res:Response){
  const [org,event,...parts]=req.originalUrl.slice("/api/v1/exhibitions/".length).split("?")[0].split("/");
  const path=parts.join("/");
  if(!scoped[req.method]?.test(path))throw new NotFoundException("UNKNOWN_EXHIBITION_ROUTE");
  if(process.env.ORQ_EXHIBITIONS!=="1")throw new ServiceUnavailableException("EXHIBITIONS_UNAVAILABLE");
  const s=await resolveAccountOperations(req.headers.authorization||"",org,event);
  if(path==="context")return res.json(s.context);
  return this.forward(req,res,path,s.authorization,event);
 }
 private async forward(req:RawBodyRequest<Request>,res:Response,path:string,auth?:string,event?:string,webhook=false){
  if(process.env.ORQ_EXHIBITIONS!=="1")throw new ServiceUnavailableException("EXHIBITIONS_UNAVAILABLE");
  const url=new URL("http://127.0.0.1:"+(path.startsWith("recommendations")?4010:4009)+"/"+path);
  url.search=new URL(req.originalUrl,"http://localhost").search;
  if(event&&req.method==="GET"&&["projects","categories","projects/review-queue","recommendations"].includes(path))url.searchParams.set("eventId",event);
  const headers:Record<string,string>={"content-type":"application/json",...(auth?{authorization:auth}:{})};
  if(webhook)for(const key of ["x-github-event","x-github-delivery","x-hub-signature-256"])if(typeof req.headers[key]==="string")headers[key]=req.headers[key];
  try{
   const body=webhook?req.rawBody?.toString("utf8"):["GET","DELETE"].includes(req.method)?undefined:JSON.stringify(req.body??{});
   const r=await fetch(url,{method:req.method,headers,body,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
   res.status(r.status).set({"Cache-Control":"no-store","Content-Type":"application/json"}).send(await r.text());
  }catch{throw new ServiceUnavailableException("EXHIBITIONS_UNAVAILABLE");}
 }
}
