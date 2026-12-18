import { NextRequest, NextResponse } from "next/server";

const gateway = "http://127.0.0.1:4000/api/v1/";
const access = "orq_identity_access";
const refresh = "orq_identity_refresh";
const uuid = "[a-fA-F0-9-]{36}";
const ops="ops-workspace/"+uuid+"/";
const operations:Record<string,RegExp>={
  GET:new RegExp("^"+ops+"(?:snapshot|registrations|checkins|venues(?:/"+uuid+"|/booths/"+uuid+")?|crowd|judging|awards|notifications|analytics)$"),
  POST:new RegExp("^"+ops+"(?:registrations|checkins(?:/self-exit)?|venues|venues/booths|crowd/queue|judging/assignments|judging/evaluations|awards/publish)$"),
  PATCH:new RegExp("^"+ops+"(?:venues/"+uuid+"|venues/booths/"+uuid+"|notifications/"+uuid+"/read)$"),
  DELETE:new RegExp("^"+ops+"(?:registrations/"+uuid+"|venues/"+uuid+"|venues/booths/"+uuid+"(?:/assignment)?|crowd/queue)$"),
};
const allowed: Record<string,RegExp> = {
  GET: new RegExp("^(users/me|admin/users(?:/"+uuid+")?|organizations(?:/"+uuid+")?)$"),
  POST: new RegExp("^(auth/(register|login|logout)|admin/users|organizations(?:/join|/"+uuid+"/(?:invitations|members))?)$"),
  PATCH: new RegExp("^(users/me|admin/users/"+uuid+"|organizations/"+uuid+"(?:/members/"+uuid+")?)$"),
  DELETE: new RegExp("^(admin/users/"+uuid+"|organizations/"+uuid+"/(?:members|invitations)/"+uuid+")$"),
};
type Tokens = { accessToken:string; refreshToken:string; expiresIn:number };
function json(data:unknown,status=200) {
  return NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
}
function cookies(response:NextResponse,req:NextRequest,tokens?:Tokens) {
  const options={httpOnly:true,sameSite:"strict" as const,secure:req.nextUrl.protocol==="https:",path:"/api/identity"};
  response.cookies.set(access,tokens?.accessToken||"",{...options,maxAge:tokens?Math.min(tokens.expiresIn,900):0});
  response.cookies.set(refresh,tokens?.refreshToken||"",{...options,maxAge:tokens?604800:0});
  return response;
}
function validTokens(data:unknown):data is Tokens {
  if(!data || typeof data!=="object")return false;
  const t=data as Partial<Tokens>;
  return typeof t.accessToken==="string" && t.accessToken.length<2048 && /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(t.accessToken) &&
    typeof t.refreshToken==="string" && /^[a-f0-9]{64}$/.test(t.refreshToken) && typeof t.expiresIn==="number" && t.expiresIn>0;
}
async function upstream(path:string,method:string,token?:string,body?:unknown) {
  return fetch(gateway+path,{
    method,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(18000),
    headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
    ...(body!==undefined?{body:JSON.stringify(body)}:{}),
  });
}
type Context={params:Promise<{path:string[]}>};
async function handle(req:NextRequest,{params}:Context) {
  const path=(await params).path.join("/");
  const method=req.method;
  if(!allowed[method]?.test(path)&&!operations[method]?.test(path))return json({message:"UNKNOWN_ROUTE"},404);
  // Local same-origin session API; never accepts cross-origin writes.
  if(method!=="GET") {
    const origin=req.headers.get("origin");
    // Next rewrites the hostname to its binding address in some dev setups.
    const host=req.headers.get("host");
    const expected=req.nextUrl.protocol+"//"+host;
    if(!origin || (origin!==req.nextUrl.origin && origin!==expected))return json({message:"ORIGIN_FORBIDDEN"},403);
  }
  try {
    const body=(method==="POST" || method==="PATCH") && path!=="auth/logout" ? await req.json().catch(()=>null):undefined;
    if(body===null || (body!==undefined && (typeof body!=="object" || Array.isArray(body))))return json({message:"INVALID_INPUT"},400);
    const publicPath=path==="auth/register" || path==="auth/login";
    if(publicPath) {
      const r=await upstream(path,method,undefined,body);
      const data=await r.json();
      if(path==="auth/login" && r.ok) {
        if(!validTokens(data))return json({message:"IDENTITY_UNAVAILABLE"},502);
        return cookies(json({ok:true}),req,data);
      }
      return json(data,r.status);
    }
    let token=req.cookies.get(access)?.value;
    let rotated:Tokens|undefined;
    const refreshToken=req.cookies.get(refresh)?.value;
    let r=token?await upstream(path,method,token,body):null;
    if(!r || r.status===401) {
      if(!refreshToken) return path==="auth/logout"?cookies(json({ok:true}),req):json({message:"INVALID_SESSION"},401);
      const refreshed=await upstream("auth/refresh","POST",undefined,{refreshToken});
      if(!refreshed.ok) {
        // A concurrent refresh in another tab may have won; don't overwrite its cookies.
        if(refreshed.status===401 && path==="auth/logout")return cookies(json({ok:true}),req);
        return json({message:refreshed.status===401?"INVALID_SESSION":"IDENTITY_UNAVAILABLE"},refreshed.status===401?401:503);
      }
      const t=await refreshed.json();
      if(!validTokens(t))return json({message:"IDENTITY_UNAVAILABLE"},502);
      rotated=t;token=t.accessToken;
      r=await upstream(path,method,token,body);
    }
    const data=await r.json();
    if(path==="auth/logout" && r.ok)return cookies(json({ok:true}),req);
    const result=json(data,r.status);
    return rotated?cookies(result,req,rotated):result;
  } catch { return json({message:"IDENTITY_UNAVAILABLE"},503); }
}
export const GET=handle;
export const POST=handle;
export const PATCH=handle;
export const DELETE=handle;
