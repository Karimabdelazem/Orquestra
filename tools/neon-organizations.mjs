import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseEnv } from "node:util";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const home = join(process.env.LOCALAPPDATA || homedir(), ".orquestra-dev");
const file = join(home, "organizations.env");
const host = "ep-noisy-art-bgmxxbb0-pooler.c-9.eu-central-1.aws.neon.tech";
const schema = "services/organizations-service/prisma/schema.prisma";
let stage = "startup";
function requireThat(ok, message) { if (!ok) throw new Error(message); }
function urls(input) {
  const u = new URL(input.trim());
  requireThat(u.protocol === "postgresql:" && u.hostname === host &&
    u.username === "orq_organizations" && u.pathname === "/organizations_db" && u.password.length >= 10 &&
    !u.hash && (!u.port || u.port === "5432") &&
    u.searchParams.get("sslmode") === "require" &&
    (!u.searchParams.has("channel_binding") || u.searchParams.get("channel_binding") === "require") &&
    [...u.searchParams.keys()].every(k => ["sslmode", "channel_binding", "schema"].includes(k)) &&
    (!u.searchParams.has("schema") || u.searchParams.get("schema") === "public"), "Select Neon dev / organizations_db / orq_organizations / pooling ON.");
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
  return urls(env.ORGANIZATIONS_URL);
}
function run(args, env = {}) {
  const r = spawnSync(process.execPath, args, { cwd: root, env: { ...process.env, ...env }, encoding: "utf8", stdio: ["ignore","pipe","pipe"] });
  requireThat(r.status === 0, "Command failed. Check dependencies, stop previous Organizations processes, and inspect the indicated stage. No reset was performed.");
  return r.stdout;
}
function generate() {
  stage = "Prisma client generation";
  requireThat(existsSync("node_modules/prisma/build/index.js"), "Run npm ci first.");
  run(["node_modules/prisma/build/index.js","generate","--schema",schema], {ORGANIZATIONS_URL:"postgresql://localhost/organizations_db"});
}
async function check(settings) {
  const { PrismaClient } = await import("@orq-db/organizations");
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
      requireThat(r?.db === "organizations_db" && r.account === "orq_organizations" && r.owner === r.account &&
        r.can_create && r.other_access === 0, "Organizations permissions unexpected. Do not grant other DB access.");
    } finally { await db.$disconnect(); }
  }
  console.log("PASS organizations | pooled + direct | cross access: 0");
}
async function prompt() {
  requireThat(process.stdin.isTTY, "Use interactive PowerShell.");
  const rl = createInterface({ input: process.stdin, output: new Writable({write(_c,_e,cb){cb();}}), terminal: true, historySize: 0 });
  rl.once("SIGINT", () => { rl.close(); process.exit(130); });
  console.log("Paste Neon pooled URL for organizations_db / orq_organizations (hidden), then Enter:");
  try { return await rl.question(""); } finally { rl.close(); }
}
function save(settings) {
  mkdirSync(home, {recursive: true, mode: 0o700});
  const tmp = file + "." + randomBytes(8).toString("hex");
  writeFileSync(tmp, "ORGANIZATIONS_URL=" + settings.original + "\n", {mode: 0o600, flag:"wx"});
  try { renameSync(tmp,file); } finally { rmSync(tmp,{force:true}); }
}

export async function prepareOrganizationsDev(baseEnv) {
  generate();
  stage = "private settings";
  const settings = saved();
  await check(settings);
  stage = "Organizations build";
  run(["node_modules/typescript/bin/tsc","-p","services/organizations-service/tsconfig.json"]);
  return {
    name: "Organizations",
    args: [join(root, "dist/services/organizations-service/src/main.cjs")],
    cwd: root,
    env: {...baseEnv, ORGANIZATIONS_URL:settings.pooled},
    health: [{port:4002,path:"/health"}],
  };
}
async function main() {
  const mode=process.argv[2];
  requireThat(["connect","check","deploy"].includes(mode),"Choose connect, check or deploy.");
  generate();
  if(mode==="connect"){
    stage="private input";
    const settings=urls(await prompt());
    await check(settings);
    save(settings);
    console.log("PASS private Organizations settings saved outside repository.");
    return;
  }
  stage="private settings";
  const settings=saved();
  await check(settings);
  if(mode==="deploy"){
    stage="Organizations migration";
    run(["node_modules/prisma/build/index.js","migrate","deploy","--schema",schema],{ORGANIZATIONS_URL:settings.direct});
    console.log("PASS Organizations migration");
  }
}
if(process.argv[1] && realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))) {
  main().catch(()=>{console.error("STOP "+stage+" — check the documented step. No database reset was performed.");process.exitCode=1;});
}
