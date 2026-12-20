import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const windows = process.platform === "win32";
const ports = [3000, 4000, 4001, 4002, 4003, 4004, 4005, 4006, 4007, 4008, 4009, 4010, 4011, 4012, 4013, 4014, 4015];

// Pass DB/signing secrets only to the process that needs them.
export function cleanEnvironment(source = process.env) {
  const env = { ...source };
  for (const k of Object.keys(env)) {
    if (/(?:SECRET|TOKEN|PASSWORD|DATABASE_URL|_URL$|ORQ_DEMO_|INTERNAL_KEY|NEON_API_KEY|PRISMA_LOG|RUST_LOG|^DEBUG$)/i.test(k)) delete env[k];
  }
  return env;
}
export async function checkPorts(values) {
  for (const port of values) {
    await new Promise((resolve, reject) => {
      const server = createServer();
      server.once("error", () => reject(new Error("Port " + port + " is busy. Stop the previous Orquestra process.")));
      server.listen(port, "127.0.0.1", () => server.close(resolve));
    });
  }
}
function treeStop(child, force) {
  if (!child.pid) return;
  if (windows) {
    // Target only the process tree spawned by this runner, never a port owner.
    if (child.exitCode === null && !child.signalCode)
      spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {stdio: "ignore", windowsHide: true, timeout: 5000});
  } else {
    try { process.kill(-child.pid, force ? "SIGKILL" : "SIGTERM"); } catch {}
  }
}
export async function startStack(plans, { onReady = () => {}, timeoutMs = 120000 } = {}) {
  const running = [];
  let closing = false;
  let reason = null;
  let wake;
  const stopped = new Promise(resolve => { wake = resolve; });
  const markStop = error => {
    if (closing) return;
    closing = true;
    reason = error;
    wake();
  };
  const interrupt = () => markStop(null);
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  try {
    for (const plan of plans) {
      if (closing) break;
      console.log("Starting " + plan.name + "...");
      const child = spawn(process.execPath, plan.args, {
        cwd: plan.cwd, env: plan.env, stdio: "inherit",
        detached: !windows, windowsHide: true,
      });
      running.push(child);
      child.once("error", () => markStop(new Error(plan.name + " could not start.")));
      child.once("exit", () => markStop(new Error(plan.name + " stopped unexpectedly.")));
    }
    const deadline = Date.now() + timeoutMs;
    const pending = new Set(plans.flatMap(plan => plan.health));
    while (!closing && pending.size && Date.now() < deadline) {
      await Promise.all([...pending].map(async endpoint => {
        try {
          const r = await fetch("http://127.0.0.1:" + endpoint.port + endpoint.path, {signal: AbortSignal.timeout(1500)});
          await r.body?.cancel();
          if (r.ok) pending.delete(endpoint);
        } catch {}
      }));
      if (pending.size) await Promise.race([wait(300), stopped]);
    }
    if (!closing && pending.size) {
      markStop(new Error("Startup timed out on port(s): " + [...pending].map(x => x.port).join(", ")));
    }
    if (!closing) {
      onReady();
      await stopped;
    }
  } finally {
    closing = true;
    process.removeListener("SIGINT", interrupt);
    process.removeListener("SIGTERM", interrupt);
    // On Windows taskkill scopes shutdown to our child trees; Unix uses child process groups.
    for (const child of running) treeStop(child, false);
    const exited = running.map(child => child.exitCode !== null || child.signalCode || !child.pid
      ? Promise.resolve() : new Promise(resolve => child.once("exit", resolve)));
    await Promise.race([Promise.all(exited), wait(3000)]);
    for (const child of running) treeStop(child, true);
    console.log("Orquestra development processes stopped.");
  }
  if (reason) throw reason;
}

async function main() {
  process.chdir(root);
  if (!existsSync(join(root, "node_modules/prisma/build/index.js"))) throw new Error("Run npm ci first.");
  if (!existsSync(join(root, "frontend/node_modules/next/dist/bin/next"))) throw new Error("Run npm --prefix frontend ci first.");
  await checkPorts(ports);
  const base = cleanEnvironment();
  // Import only the setup functions; standalone commands remain available.
  const { prepareOperationsDev } = await import("./neon-operations.mjs");
  const { prepareAuthDev } = await import("./neon-auth.mjs");
  const { prepareOrganizationsDev } = await import("./neon-organizations.mjs");
  console.log("Checking Neon operations databases and building backend...");
  const {preparePlanningDev}=await import("./neon-planning.mjs");
  let planning;
  try{planning=await preparePlanningDev();}catch{throw new Error("Planning setup required: node tools/neon-planning.mjs connect, then deploy.");}
  const {prepareExhibitionsDev}=await import("./neon-exhibitions.mjs");
  let exhibitions;
  try{exhibitions=await prepareExhibitionsDev();}catch{throw new Error("Exhibitions setup required: node tools/neon-exhibitions.mjs connect, then deploy.");}
  const {prepareAuditDev}=await import("./neon-audit.mjs");
  let audit;
  try{audit=await prepareAuditDev();}catch{throw new Error("Audit setup required: node tools/neon-audit.mjs connect, then deploy.");}
  const revalidateSecret=randomBytes(32).toString("hex");
  let operations, auth, organizations;
  try {
    operations = await prepareOperationsDev({...base, ORQ_IDENTITY_WORKSPACE:"1",...planning,...exhibitions,...audit, REVALIDATE_SECRET:revalidateSecret, FRONTEND_REVALIDATE_URL:"http://127.0.0.1:3000/api/revalidate"});
    operations.health.push({port:4003,path:"/health"},{port:4004,path:"/health"},{port:4009,path:"/health"},{port:4010,path:"/health"},{port:4015,path:"/health"});
  } catch {
    throw new Error("Operations preparation failed. Run node tools/neon-operations.mjs check and check the existing backend build.");
  }
  console.log("Checking Neon Auth database and building Auth...");
  try {
    auth = await prepareAuthDev(base);
  } catch {
    throw new Error("Auth preparation failed. Run node tools/neon-auth.mjs check and ensure the Auth migration is deployed.");
  }
  console.log("Checking Neon Organizations database and building Organizations...");
  try {
    organizations = await prepareOrganizationsDev(base);
  } catch {
    throw new Error("Organizations preparation failed. Run node tools/neon-organizations.mjs connect and deploy if not yet configured.");
  }
  const frontend = {
    name: "Next.js development server",
    args: [join(root, "frontend/node_modules/next/dist/bin/next"), "dev", "-H", "127.0.0.1", "-p", "3000"],
    cwd: join(root, "frontend"), env: {...base,REVALIDATE_SECRET:revalidateSecret}, health: [{port: 3000, path: "/"}],
  };
  await startStack([operations, auth, organizations, frontend], { onReady: () => {
    console.log("\nREADY Orquestra | 15 microservices + gateway + Next.js");
    console.log("Website: http://localhost:3000");
    console.log("Auth Swagger: http://127.0.0.1:4001/docs");
    console.log("The Operations link printed above is private. Press Ctrl+C to stop the stack.\n");
  }});
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch(error => {
    console.error("STOP " + error.message);
    process.exitCode = 1;
  });
}
