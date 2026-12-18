import { All, Controller, Req, Res, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Request, Response } from "express";

const id = "[a-fA-F0-9-]{36}";
const rules: {method:string;pattern:RegExp;port:number}[] = [
  {method:"POST",pattern:/^auth\/(register|login|refresh|logout)$/,port:4001},
  {method:"GET",pattern:/^users\/me$/,port:4001},
  {method:"PATCH",pattern:/^users\/me$/,port:4001},
  {method:"GET",pattern:/^admin\/users$/,port:4001},
  {method:"POST",pattern:/^admin\/users$/,port:4001},
  ...["GET","PATCH","DELETE"].map(method=>({method,pattern:new RegExp("^admin/users/"+id+"$"),port:4001})),
  {method:"POST",pattern:new RegExp("^organizations/"+id+"/members$"),port:4002},
  {method:"GET",pattern:/^organizations$/,port:4002},
  {method:"POST",pattern:/^organizations(\/join)?$/,port:4002},
  {method:"GET",pattern:new RegExp("^organizations/"+id+"$"),port:4002},
  {method:"PATCH",pattern:new RegExp("^organizations/"+id+"$"),port:4002},
  {method:"POST",pattern:new RegExp("^organizations/"+id+"/invitations$"),port:4002},
  {method:"DELETE",pattern:new RegExp("^organizations/"+id+"/invitations/"+id+"$"),port:4002},
  {method:"PATCH",pattern:new RegExp("^organizations/"+id+"/members/"+id+"$"),port:4002},
  {method:"DELETE",pattern:new RegExp("^organizations/"+id+"/members/"+id+"$"),port:4002},
];
@Controller()
export class IdentityGateway {
  @All(["api/v1/auth/*path","api/v1/users/*path","api/v1/admin/users","api/v1/admin/users/*path","api/v1/organizations","api/v1/organizations/*path"])
  async forward(@Req() req: Request,@Res() res: Response) {
    const path=req.originalUrl.slice("/api/v1/".length).split("?")[0];
    const rule=rules.find(r=>r.method===req.method && r.pattern.test(path));
    if(!rule) throw new NotFoundException("UNKNOWN_IDENTITY_ROUTE");
    try {
      const r=await fetch("http://127.0.0.1:"+rule.port+"/"+path,{
        method:req.method,headers:{"authorization":req.headers.authorization || "","content-type":"application/json"},
        body:req.method==="GET" || req.method==="DELETE" ? undefined:JSON.stringify(req.body??{}),
        signal:AbortSignal.timeout(15000),redirect:"error",
      });
      res.status(r.status).set({"Cache-Control":"no-store","Content-Type":"application/json"}).send(await r.text());
    } catch { throw new ServiceUnavailableException("IDENTITY_UNAVAILABLE"); }
  }
}
