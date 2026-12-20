// Single Linux host release: 15 independent Node services, a gateway and Next.
// All application ports bind to loopback. HTTPS is terminated by the reverse proxy.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { cleanEnvironment, checkPorts, startStack } from "./dev.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
process.chdir(root);
const names=["auth","organizations","event","scheduling","registration","checkin","venue","crowd","exhibitor","recommendation","judging","awards","notification","analytics","audit"];
const health=(port)=>[{port,path:"/health"}];
const key=name=>name.toUpperCase()+"_URL";
const schema=name=>"services/"+name+"-service/prisma/schema.prisma";
const base=cleanEnvironment();
for(const k of ["PORT","SERVICE_NAME","NODE_OPTIONS","NODE_ENV","ORQ_PLANNING","ORQ_EXHIBITIONS","ORQ_IDENTITY_WORKSPACE","ORQ_AUDIT","DUPLICATE_TEST"])delete base[k];
base.NODE_ENV="production";
const requireSetting=k=>{const v=process.env[k];if(!v)throw Error("Missing "+k);return v;};
const secret=k=>{const v=requireSetting(k);if(!/^[a-f0-9]{64}$/.test(v))throw Error(k+" must be a 32-byte random hex value.");return v;};
function origin(){
 const o=requireSetting("ORQ_PUBLIC_ORIGIN"),u=new URL(o);
 if(u.protocol!=="https:"||o!==u.origin||!u.hostname.includes(".")||u.port||u.username||u.password)throw Error("Set ORQ_PUBLIC_ORIGIN to the exact public HTTPS origin, with no trailing slash.");
 return o;
}
function dbUrl(name){
 const value=requireSetting(key(name)),u=new URL(value);
 if(u.protocol!=="postgresql:"||!u.hostname.endsWith(".neon.tech")||u.hostname.includes("-pooler.")||
   u.username!=="orq_"+name||u.pathname!=="/"+name+"_db"||!u.password||
   !["require","verify-full"].includes(u.searchParams.get("sslmode"))||u.hash)throw Error("Use a direct SSL Neon URL for "+name+"_db / orq_"+name);
 u.searchParams.set("sslmode","require");
 u.searchParams.set("sslaccept","strict");
 u.searchParams.set("connection_limit","2");
 return u.href;
}
function broker(){
 const url=requireSetting("AMQP_URL"),u=new URL(url);
 if(!["amqp:","amqps:"].includes(u.protocol)||!["127.0.0.1","localhost"].includes(u.hostname)||u.username==="guest"||!u.username||!u.password)throw Error("Use a dedicated loopback RabbitMQ account.");
 return url;
}
function run(args,env=base,cwd=root){
 const p=spawnSync(process.execPath,args,{cwd,env,stdio:"inherit",windowsHide:true});
 if(p.status!==0)throw Error("A release command failed. See the preceding sanitized build output.");
}
function prisma(name,args,url,dump=false){
 const r=spawnSync(process.execPath,["node_modules/prisma/build/index.js",...args,"--schema",schema(name)],{
 cwd:root,env:{...base,[key(name)]:url,PRISMA_HIDE_UPDATE_MESSAGE:"1"},stdio:dump?"inherit":"pipe",encoding:"utf8"
 });
 if(r.status!==0){const code=(r.stderr||r.stdout||"").match(/P\d{4}/)?.[0];throw Error(name+" Prisma "+args.join(" ")+" failed"+(code?" ("+code+")":"")); }
}
async function verifyDatabases(){
 const urls=Object.fromEntries(names.map(n=>[n,dbUrl(n)]));
 if(new Set(names.map(n=>new URL(urls[n]).hostname)).size!==1)throw Error("Use one agreed Neon branch with the 15 isolated databases.");
 for(const name of names){
  const checkUrl=new URL(urls[name]);checkUrl.searchParams.set("sslmode","verify-full");
  const db=new pg.Client({connectionString:checkUrl.href,connectionTimeoutMillis:10000,ssl:{rejectUnauthorized:true}});
  try{
   await db.connect();
   const {rows:[r]}=await db.query(`SELECT current_database()::text AS db,current_user::text AS account,
       pg_get_userbyid(d.datdba)::text AS owner, has_schema_privilege(current_user,'public','CREATE') AS can_create,
       (SELECT count(*)::int FROM pg_database other WHERE other.datname <> current_database()
       AND right(other.datname,3)='_db' AND has_database_privilege(current_user,other.oid,'CONNECT')) AS other_access
       FROM pg_database d WHERE d.datname=current_database()`);
   if(r.db!==name+"_db"||r.account!=="orq_"+name||r.owner!==r.account||!r.can_create||r.other_access!==0)throw Error("permissions");
   console.log("PASS database isolation: "+name);
  }catch{throw Error("Database connection/isolation failed for "+name+". Review the role and TLS configuration.");}
  finally{await db.end().catch(()=>{});}
 }
 return urls;
}
function webEnv(){
 const o=origin();
 return {...base,ORQ_RELEASE:"1",ORQ_PUBLIC_ORIGIN:o,NEXT_PUBLIC_ORQ_ORIGIN:o,
   NEXT_PUBLIC_API_BASE_URL:o+"/api/v1",REVALIDATE_SECRET:secret("REVALIDATE_SECRET")};
}
function backendPlans(){
 const o=origin(),jwt=secret("JWT_SECRET"),internal=secret("INTERNAL_KEY"),amqp=broker();
 const flags={ORQ_RELEASE:"1",ORQ_PUBLIC_ORIGIN:o,ORQ_PLANNING:"1",ORQ_EXHIBITIONS:"1",ORQ_IDENTITY_WORKSPACE:"1",ORQ_AUDIT:"1"};
 const common={...base,...flags,JWT_SECRET:jwt,INTERNAL_KEY:internal};
 const plans=names.map((name,i)=>{
   const separate=name==="auth"||name==="organizations";
   const env={...(separate?base:common),[key(name)]:dbUrl(name)};
   if(name==="auth")env.AUTH_JWT_SECRET=secret("AUTH_JWT_SECRET");
   if(!separate)env.AMQP_URL=amqp;
   if(name==="registration")env.PASS_SECRET=secret("PASS_SECRET");
   if(name==="exhibitor")Object.assign(env,{CORS_ORIGIN:o,PUBLIC_BASE_URL:o+"/api/v1",
     FRONTEND_REVALIDATE_URL:"http://127.0.0.1:3000/api/revalidate",REVALIDATE_SECRET:secret("REVALIDATE_SECRET")});
   if(name==="recommendation")env.CORS_ORIGIN=o;
   return {name,cwd:root,args:[join(root,"dist/services",name+"-service","src","main."+(separate?"cjs":"js"))],env,health:health(4001+i)};
 });
 plans.unshift({name:"gateway",cwd:root,args:[join(root,"dist/api-gateway/src/main.js")],env:common,health:health(4000)});
 return plans;
}
async function allHealthy(){
 for(const [name,port] of [["gateway",4000],...names.map((n,i)=>[n,4001+i])]){
   const response=await fetch("http://127.0.0.1:"+port+"/health",{signal:AbortSignal.timeout(5000)}).catch(()=>null);
   if(!response?.ok)throw Error("Start the API stack before building Next; "+name+" is unavailable.");
   await response.body?.cancel();
 }
}
async function main(){
 const command=process.argv[2];
 if(command==="build-api"){
   for(const name of names)prisma(name,["generate"],"postgresql://localhost/"+name+"_db");
   run(["node_modules/typescript/bin/tsc","-p","tsconfig.json"]);
   for(const name of ["auth","organizations"])run(["node_modules/typescript/bin/tsc","-p","services/"+name+"-service/tsconfig.json"]);
   console.log("PASS release API build");return;
 }
 if(command==="check"||command==="migrate"){
   origin();broker();for(const k of ["JWT_SECRET","AUTH_JWT_SECRET","INTERNAL_KEY","PASS_SECRET","REVALIDATE_SECRET"])secret(k);
   const urls=await verifyDatabases();
   if(command==="migrate"){
     if(process.argv[3]!=="--confirm-reviewed")throw Error("Review migrations, take a backup, then pass --confirm-reviewed. No changes made.");
     for(const name of names){prisma(name,["migrate","deploy"],urls[name]);console.log("PASS migration: "+name);}
   }else for(const name of names){prisma(name,["migrate","status"],urls[name]);console.log("PASS migration status: "+name);}
   return;
 }
 if(command==="bootstrap-admin"){
   if(!process.stdin.isTTY||process.argv[3]!=="--confirm")throw Error("Use the interactive administrator bootstrap with --confirm.");
   const urls=await verifyDatabases();
   const {PrismaClient}=await import("@orq-db/auth");
   const {provisionAdmin}=await import("../dist/services/auth-service/src/bootstrap.cjs");
   const db=new PrismaClient({datasourceUrl:urls.auth,log:[],errorFormat:"minimal"});
   try{
     const present=await db.account.findFirst({where:{platformRole:"Admin"},select:{id:true}});
     if(present&&!process.argv.includes("--rotate-existing"))throw Error("An administrator already exists. Add --rotate-existing only to intentionally rotate that account's password.");
     const emailInput=createInterface({input:process.stdin,output:process.stdout});
     let email;
     try{email=(await emailInput.question("Administrator email: ")).trim();}finally{emailInput.close();}
     const hidden=createInterface({input:process.stdin,output:new Writable({write(_c,_e,done){done();}}),terminal:true,historySize:0});
     let password,again;
     try{
       console.log("Unique administrator password (hidden, at least 16 characters):");password=await hidden.question("");
       console.log("Repeat password (hidden):");again=await hidden.question("");
     }finally{hidden.close();}
     if(password!==again||password.length<16||password.length>128)throw Error("Password confirmation failed.");
     await provisionAdmin(db,email,password);
     console.log("PASS administrator configured. Prior sessions revoked if rotated.");
   }finally{await db.$disconnect();}
   return;
 }
 if(command==="run-api"){
   const plans=backendPlans();
   await checkPorts(plans.flatMap(p=>p.health.map(h=>h.port)));
   await startStack(plans,{timeoutMs:180000,onReady:()=>console.log("READY 15 independent services + gateway (RabbitMQ, no demo tokens)")});
   return;
 }
 if(command==="build-web"){
   await allHealthy();
   run([join(root,"frontend/node_modules/next/dist/bin/next"),"build"],webEnv(),join(root,"frontend"));
   return;
 }
 if(command==="run-web"){
   const env=webEnv();
   if(!existsSync(join(root,"frontend/.next/BUILD_ID")))throw Error("Run build-web first.");
   await checkPorts([3000]);
   await startStack([{name:"Next production",cwd:join(root,"frontend"),args:[join(root,"frontend/node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","3000"],env,health:[{port:3000,path:"/"}]}],{onReady:()=>console.log("READY production frontend")});
   return;
 }
 throw Error("Choose build-api, check, migrate --confirm-reviewed, bootstrap-admin --confirm, run-api, build-web or run-web.");
}
main().catch(error=>{console.error("STOP "+error.message);process.exitCode=1;});
