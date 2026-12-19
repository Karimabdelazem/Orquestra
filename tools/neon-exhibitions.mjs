import {randomBytes} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,rmSync,realpathSync} from "node:fs";
import {homedir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {createInterface} from "node:readline/promises";
import {Writable} from "node:stream";
import {parseEnv} from "node:util";
import {spawnSync} from "node:child_process";
import {check} from "./neon-operations.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const home=join(process.env.LOCALAPPDATA||homedir(),".orquestra-dev");
const names=["exhibitor","recommendation"];
const host="ep-noisy-art-bgmxxbb0-pooler.c-9.eu-central-1.aws.neon.tech";
const key=name=>name.toUpperCase()+"_URL";
const file=name=>join(home,name+".env");
const schema=name=>"services/"+name+"-service/prisma/schema.prisma";
let stage="startup";
function urls(name,input){
 const u=new URL(input.trim());
 if(u.protocol!=="postgresql:"||u.hostname!==host||u.username!=="orq_"+name||u.pathname!=="/"+name+"_db"||u.password.length<10||/\*|%2a|%3c|<|•/i.test(u.password)||u.hash||(u.port&&u.port!=="5432")||u.searchParams.get("sslmode")!=="require"||[...u.searchParams.keys()].some(k=>!["sslmode","channel_binding","schema"].includes(k))||(u.searchParams.has("schema")&&u.searchParams.get("schema")!=="public")||(u.searchParams.has("channel_binding")&&u.searchParams.get("channel_binding")!=="require"))throw Error("Wrong Neon dev URL");
 u.search="";u.searchParams.set("sslmode","require");u.searchParams.set("channel_binding","require");
 const original=u.href;
 u.searchParams.set("sslaccept","strict");u.searchParams.set("connect_timeout","25");u.searchParams.set("connection_limit","2");
 const direct=new URL(u);direct.hostname=host.replace("-pooler.",".");
 u.searchParams.set("pgbouncer","true");
 return {original,pooled:u.href,direct:direct.href};
}
function saved(name){return urls(name,parseEnv(readFileSync(file(name),"utf8"))[key(name)]);}
function run(name,args,url){
 const r=spawnSync(process.execPath,["node_modules/prisma/build/index.js",...args,"--schema",schema(name)],{cwd:root,env:{...process.env,[key(name)]:url,PRISMA_HIDE_UPDATE_MESSAGE:"1"},stdio:"pipe",encoding:"utf8",windowsHide:true});
 if(r.status!==0)throw Error("Prisma command failed");
}
function generate(name){
 if(!existsSync(join(root,"node_modules/@orq-db",name,"index.js"))||!existsSync(join(root,"node_modules/@orq-db",name,"schema.prisma"))||readFileSync(join(root,"node_modules/@orq-db",name,"schema.prisma"),"utf8").replace(/\r\n/g,"\n")!==readFileSync(join(root,schema(name)),"utf8").replace(/\r\n/g,"\n"))run(name,["generate"],"postgresql://localhost/"+name+"_db");
}
async function prompt(name){
 if(!process.stdin.isTTY)throw Error("Use interactive PowerShell");
 const rl=createInterface({input:process.stdin,output:new Writable({write(_c,_e,cb){cb();}}),terminal:true,historySize:0});
 rl.once("SIGINT",()=>{rl.close();process.exit(130);});
 console.log("Paste Neon dev pooled URL for "+name+"_db / orq_"+name+" (hidden), Enter:");
 try{return await rl.question("");}finally{rl.close();}
}
function save(name,settings){
 mkdirSync(home,{recursive:true,mode:0o700});const tmp=file(name)+"."+randomBytes(8).toString("hex");
 writeFileSync(tmp,key(name)+"="+settings.original+"\n",{mode:0o600,flag:"wx"});
 try{renameSync(tmp,file(name));}finally{rmSync(tmp,{force:true});}
}
export async function prepareExhibitionsDev(){
 const env={ORQ_EXHIBITIONS:"1"};
 for(const name of names){generate(name);const s=saved(name);await check(name,s);run(name,["migrate","status"],s.direct);env[key(name)]=s.direct;}
 return env;
}
async function main(){
 process.chdir(root);const [mode,selected]=process.argv.slice(2);
 if(!["connect","check","deploy"].includes(mode)||selected&&!names.includes(selected))throw Error("Choose connect, check or deploy [exhibitor|recommendation]");
 for(const name of selected?[selected]:names){
   stage=name+" client generation";generate(name);
   stage=name+" connection";const replace=mode==="connect"&&(!!selected||!existsSync(file(name)));
   const s=replace?urls(name,await prompt(name)):saved(name);
   await check(name,s);if(replace)save(name,s);
   if(mode==="deploy"){stage=name+" migration";run(name,["migrate","deploy"],s.direct);console.log("PASS "+name+" migration");}
 }
 console.log("PASS exhibitions "+mode);
}
if(process.argv[1]&&realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url)))main().catch(()=>{console.error("STOP "+stage+" — check Neon dev roles, credentials, and stop old server if needed. No reset was performed.");process.exitCode=1;});
