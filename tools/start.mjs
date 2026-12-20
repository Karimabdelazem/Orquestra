import { spawn } from "node:child_process";
import { services } from "./config.mjs";
import { fixture, issue } from "./fixtures.mjs";
import { readFileSync, existsSync, writeFileSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
const local = process.argv.includes("--local-bus");
const children = [];
const closers = [];
let closing = false;
async function stop(code = 0) {
  if (closing) return;
  closing = true;
  try {
    rmSync(".orquestra/demo.key", { force: true });
  } catch {}
  for (const child of children) child.kill();
  for (const close of closers.reverse()) await close();
  process.exit(code);
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => void stop());
async function start() {
  const file = ".orquestra/demo.json";
  if (!existsSync(file) || process.argv.includes("--fresh"))
    writeFileSync(file, JSON.stringify(fixture()), { mode: 0o600 });
  const { scope, actors } = JSON.parse(readFileSync(file, "utf8"));
  const key = randomBytes(32).toString("hex");
  // Local-only key file so the Next.js workspace Venue screen can read the same demo sessions
  // without putting the private key in the URL. Removed again in stop(); .orquestra is gitignored.
  writeFileSync(".orquestra/demo.key", key, { mode: 0o600 });
  process.env.ORQ_DEMO_KEY = key;
  process.env.ORQ_DEMO_DATA = JSON.stringify({
    projects: scope.projects,
    judgeId: scope.judgeIds[0],
    sessions: actors.map(({ role, sub }) => ({
      role,
      token: issue(scope, role, sub),
    })),
  });
  const activeServices = [...services,...(process.env.ORQ_PLANNING==="1"?["event","scheduling"]:[]),...(process.env.ORQ_EXHIBITIONS==="1"?["exhibitor","recommendation"]:[]),...(process.env.ORQ_AUDIT==="1"?["audit"]:[])];
  const paths = [
    "api-gateway",
    ...activeServices.map((n) => "services/" + n + "-service"),
  ];
  if (local) {
    const { localBus } = await import("./test-bus.mjs");
    for (const path of paths) {
      const mod = await import("../dist/" + path + "/src/main.js");
      closers.push(await (mod.gateway ? mod.gateway() : mod.start(localBus)));
    }
  } else
    for (const path of paths) {
      const env = { ...process.env };
      const service = path.split("/").pop().replace("-service", "");
      for (const other of activeServices)
        if (other !== service) delete env[other.toUpperCase() + "_URL"];
      for (const key of ["PG_ADMIN_PASSWORD", "AMQP_PASSWORD"]) delete env[key];
      if (service !== "registration") delete env.PASS_SECRET;
      if (service !== "api-gateway") {
        delete env.ORQ_DEMO_DATA;
        delete env.ORQ_DEMO_KEY;
      } else delete env.AMQP_URL;
      const child = spawn(process.execPath, ["dist/" + path + "/src/main.js"], {
        stdio: "inherit",
        env,
      });
      children.push(child);
      child.on("exit", () => {
        if (!closing) {
          console.error(
            path + " stopped. Check the database, broker and ports.",
          );
          void stop(1);
        }
      });
    }
  const { ports } =
    await import("../dist/packages/shared-contracts/src/index.js");
  for (const port of [4000, ...Object.entries(ports).filter(([name])=>(process.env.ORQ_PLANNING==="1"||!["events","schedules"].includes(name))&&(process.env.ORQ_EXHIBITIONS==="1"||!["exhibitors","recommendations"].includes(name))&&(process.env.ORQ_AUDIT==="1"||name!=="audit")).map(([,port])=>port)]) {
    let ok = false;
    for (let i = 0; i < 60; i++) {
      try {
        ok = (await fetch("http://127.0.0.1:" + port + "/health")).ok;
      } catch {}
      if (ok) break;
      await wait(300);
    }
    if (!ok) throw Error("Service not ready on port " + port);
  }
  console.log(
    activeServices.length+" services ready. Local demo access only. Keep this link private.",
  );
  console.log("http://localhost:3000/operations#" + key);
}
start().catch((e) => {
  console.error(e.message);
  void stop(1);
});
