import {NextRequest} from "next/server";
const id="[a-zA-Z0-9-]{1,120}";
const allowed=new RegExp("^(events|events/"+id+"|events/slug/"+id+"|schedules/events/"+id+"(?:/now|/stream)?|schedules/sessions/"+id+")$");
export async function GET(req:NextRequest,{params}:{params:Promise<{path:string[]}>}){
 const path=(await params).path.join("/");
 if(!allowed.test(path)||path==="events/mine")return Response.json({code:"UNKNOWN_ROUTE"},{status:404});
 const stream=path.endsWith("/stream");
 try{
  const r=await fetch("http://127.0.0.1:4000/api/v1/"+path+req.nextUrl.search,{
   cache:"no-store",redirect:"error",signal:AbortSignal.any([req.signal,AbortSignal.timeout(stream?65000:15000)]),
   headers:stream&&req.headers.has("last-event-id")?{"Last-Event-ID":req.headers.get("last-event-id")!}:{}
  });
  return new Response(r.body,{status:r.status,headers:{"Content-Type":r.headers.get("content-type")??"application/json","Cache-Control":stream?"no-cache, no-transform":"no-store","X-Accel-Buffering":"no"}});
 }catch{return Response.json({code:"PLANNING_UNAVAILABLE"},{status:503});}
}
