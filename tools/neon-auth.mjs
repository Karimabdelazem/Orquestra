import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseEnv } from "node:util";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const home = join(process.env.LOCALAPPDATA || homedir(), ".orquestra-dev");
const file = join(home, "auth.env");
const host = "ep-noisy-art-bgmxxbb0-pooler.c-9.eu-central-1.aws.neon.tech";
const schema = "services/auth-service/prisma/schema.prisma";
let stage = "startup";
function requireThat(ok, message) { if (!ok) throw new Error(message); }
function urls(input) {
  const u = new URL(input.trim());
  requireThat(u.protocol === "postgresql:" && u.hostname === host &&
    u.username === "orq_auth" && u.pathname === "/auth_db" && u.password.length >= 10 &&
    !u.hash && (!u.port || u.port === "5432") &&
    u.searchParams.get("sslmode") === "require" &&
    (!u.searchParams.has("channel_binding") || u.searchParams.get("channel_binding") === "require") &&
    [...u.searchParams.keys()].every(k => ["sslmode", "channel_binding", "schema"].includes(k)) &&
    (!u.searchParams.has("schema") || u.searchParams.get("schema") === "public"), "Select Neon dev / auth_db / orq_auth / pooling ON.");
  u.search = "";
  u.searchParams.set("sslmode", "require");
  u.searchParams.set("channel_binding", "require");
  const original = u.href;
  u.searchParams.set("sslaccept", "strict");
  u.searchParams.set("connect_timeout", "25");
  u.searchParams.set("connection_limit", "2");
  const direct = new URL(u);
  direct.hostname = host.replace("-pooler.", ".");
  u.searchParams.set("pgbouncer", "true");
  return { original, pooled: u.href, direct: direct.href };
}
function saved() {
  requireThat(existsSync(file), "Run connect first.");
  const env = parseEnv(readFileSync(file, "utf8"));
  requireThat(/^[a-f0-9]{64}$/.test(env.AUTH_JWT_SECRET || ""), "Invalid private Auth settings.");
  return { ...urls(env.AUTH_URL), secret: env.AUTH_JWT_SECRET };
}
function run(args, env = {}) {
  const r = spawnSync(process.execPath, args, { cwd: root, env: { ...process.env, ...env }, encoding: "utf8", stdio: ["ignore","pipe","pipe"] });
  requireThat(r.status === 0, "Command failed. Check dependencies, stop previous Auth processes, and inspect the indicated stage. No reset was performed.");
  return r.stdout;
}
function generate() {
  stage = "Prisma client generation";
  requireThat(existsSync("node_modules/prisma/build/index.js"), "Run npm ci first.");
  run(["node_modules/prisma/build/index.js","generate","--schema",schema], {AUTH_URL:"postgresql://localhost/auth_db"});
}
async function check(settings) {
  const { PrismaClient } = await import("@orq-db/auth");
  for (const kind of ["pooled","direct"]) {
    stage = kind + " database verification";
    const db = new PrismaClient({ datasourceUrl: settings[kind], log: [], errorFormat: "minimal" });
    try {
      const [r] = await db.$queryRaw`
        SELECT current_database()::text AS db, current_user::text AS account,
          pg_get_userbyid(d.datdba)::text AS owner,
          has_schema_privilege(current_user,'public','CREATE') AS can_create,
          (SELECT count(*)::int FROM pg_database other WHERE other.datname <> current_database()
            AND right(other.datname,3)='_db' AND has_database_privilege(current_user,other.oid,'CONNECT')) AS other_access
        FROM pg_database d WHERE d.datname=current_database()`;
      requireThat(r?.db === "auth_db" && r.account === "orq_auth" && r.owner === r.account &&
        r.can_create && r.other_access === 0, "Auth permissions unexpected. Do not grant other DB access.");
    } finally { await db.$disconnect(); }
  }
  console.log("PASS auth | pooled + direct | cross access: 0");
}
async function prompt() {
  requireThat(process.stdin.isTTY, "Use interactive PowerShell.");
  const rl = createInterface({ input: process.stdin, output: new Writable({write(_c,_e,cb){cb();}}), terminal: true, historySize: 0 });
  rl.once("SIGINT", () => { rl.close(); process.exit(130); });
  console.log("Paste Neon pooled URL for auth_db / orq_auth (hidden), then Enter:");
  try { return await rl.question(""); } finally { rl.close(); }
}
function save(settings, secret) {
  mkdirSync(home, {recursive: true, mode: 0o700});
  const tmp = file + "." + randomBytes(8).toString("hex");
  writeFileSync(tmp, "AUTH_URL=" + settings.original + "\nAUTH_JWT_SECRET=" + secret + "\n", {mode: 0o600, flag:"wx"});
  try { renameSync(tmp,file); } finally { rmSync(tmp,{force:true}); }
}
async function free() {
  await new Promise((resolve,reject) => {
    const s = createServer();
    s.on("error", () => reject(new Error("Port 4001 is busy. Stop previous Auth process.")));
    s.listen(4001,"127.0.0.1", () => s.close(resolve));
  });
}
async function runtime(env, verify) {
  stage = "port check"; await free();
  stage = "Auth build";
  run(["node_modules/typescript/bin/tsc","-p","services/auth-service/tsconfig.json"]);
  const child = spawn(process.execPath,["dist/services/auth-service/src/main.cjs"],{cwd:root,env:{...process.env,...env},stdio:"inherit"});
  const stop = () => { if (child.exitCode === null) child.kill(); };
  process.once("SIGINT", stop); process.once("SIGTERM", stop);
  try {
    if (!verify) {
      const code = await new Promise(resolve => child.once("exit",resolve));
      requireThat(code === 0 || code === null, "Auth process exited with an error.");
      return;
    }
    stage = "Auth health"; let ready = false;
    for (let i=0;i<240;i++) {
      if (child.exitCode !== null) break;
      try { if ((await fetch("http://127.0.0.1:4001/health", {signal: AbortSignal.timeout(1000)})).ok) { ready=true; break; } } catch {}
      await wait(250);
    }
    requireThat(ready,"Auth did not start.");
    stage = "Auth API checks";
    console.log(run(["services/auth-service/verify.mjs"],env).trim());
  } finally { stop(); process.removeListener("SIGINT",stop); process.removeListener("SIGTERM",stop); }
}
async function main() {
  const mode = process.argv[2];
  requireThat(["connect","check","deploy","run","verify","bootstrap-admin"].includes(mode),"Choose connect, check, deploy, run, verify or bootstrap-admin.");
  generate();
  if (mode === "connect") {
    stage = "private input";
    const settings = urls(await prompt());
    await check(settings);
    const existing = existsSync(file) ? parseEnv(readFileSync(file,"utf8")).AUTH_JWT_SECRET : "";
    save(settings,/^[a-f0-9]{64}$/.test(existing || "") ? existing : randomBytes(32).toString("hex"));
    console.log("PASS private Auth settings saved outside repository.");
    return;
  }
  stage = "private settings";
  const settings = saved();
  await check(settings);
  if (mode === "check") return;
  if (mode === "deploy") {
    stage = "Auth migration";
    run(["node_modules/prisma/build/index.js","migrate","deploy","--schema",schema],{AUTH_URL:settings.direct});
    console.log("PASS Auth migration");
    return;
  }
  if(mode === "bootstrap-admin") {
    stage = "administrator bootstrap";
    await free();
    requireThat(process.stdin.isTTY,"Use interactive PowerShell.");
    const emailPrompt=createInterface({input:process.stdin,output:process.stdout});
    let email;
    try {email=(await emailPrompt.question("Administrator email (existing account will be promoted and password reset): ")).trim();} finally{emailPrompt.close();}
    requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&email.length<=254,"Invalid email.");
    const rl=createInterface({input:process.stdin,output:new Writable({write(_c,_e,cb){cb();}}),terminal:true,historySize:0});
    rl.once("SIGINT",()=>{rl.close();process.exit(130);});
    let password,again;
    try{
      console.log("Enter administrator password (hidden; 12–128 characters):");password=await rl.question("");
      console.log("Repeat administrator password (hidden):");again=await rl.question("");
    }finally{rl.close();}
    requireThat(password===again&&password.length>=12&&password.length<=128,"Passwords must match.");
    run(["node_modules/typescript/bin/tsc","-p","services/auth-service/tsconfig.json"]);
    const {provisionAdmin}=await import("../dist/services/auth-service/src/bootstrap.cjs");
    const {PrismaClient}=await import("@orq-db/auth");
    const db=new PrismaClient({datasourceUrl:settings.direct,log:[],errorFormat:"minimal"});
    try{await provisionAdmin(db,email,password);console.log("PASS Administrator configured. Previous sessions revoked.");}
    finally{await db.$disconnect();}
    return;
  }
  await runtime({AUTH_URL:settings.pooled,AUTH_JWT_SECRET:settings.secret},mode === "verify");
}
// Used by tools/dev.mjs without invoking the standalone CLI.
export async function prepareAuthDev(baseEnv) {
  generate();
  stage = "private settings";
  const settings = saved();
  await check(settings);
  stage = "Auth build";
  run(["node_modules/typescript/bin/tsc","-p","services/auth-service/tsconfig.json"]);
  return {
    name: "Auth",
    args: [join(root, "dist/services/auth-service/src/main.cjs")],
    cwd: root,
    env: {...baseEnv, AUTH_URL: settings.pooled, AUTH_JWT_SECRET: settings.secret},
    health: [{port: 4001, path: "/health"}],
  };
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch(() => { console.error("STOP " + stage + " — check the documented step. No database reset was performed."); process.exitCode=1; });
}

