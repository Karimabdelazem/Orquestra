import { homedir } from "node:os";
import { join } from "node:path";
import { existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import EmbeddedPostgres from "embedded-postgres";
import { envFile, services } from "./config.mjs";
import { setTimeout as wait } from "node:timers/promises";
import { createServer } from "node:net";
import { loadEnvFile } from "node:process";
const verify = process.argv.includes("--verify");
const children = [];
let db,
  ending = false;
async function stop(code = 0) {
  if (ending) return;
  ending = true;
  for (const child of children.reverse()) {
    if (child.exitCode !== null || child.signalCode) continue;
    const done = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await Promise.race([done, wait(2000)]);
  }
  if (db) await db.stop();
  process.exit(code);
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => void stop());
function run(args, dir = ".") {
  const r = spawnSync(process.execPath, args, {
    cwd: dir,
    stdio: "inherit",
    env: environment(dir),
  });
  if (r.status !== 0) throw Error("Stopped at " + args.at(-1));
}
function environment(dir) {
  const env = { ...process.env };
  if (dir === "frontend") {
    for (const k of [
      "JWT_SECRET",
      "AMQP_URL",
      "AMQP_PASSWORD",
      "PASS_SECRET",
      "INTERNAL_KEY",
      "PG_ADMIN_PASSWORD",
      ...services.map((n) => n.toUpperCase() + "_URL"),
    ])
      delete env[k];
  }
  return env;
}
function launch(args, dir = ".") {
  const env = environment(dir);
  const child = spawn(process.execPath, args, {
    cwd: dir,
    env,
    stdio: "inherit",
  });
  children.push(child);
  child.on("exit", (code) => {
    if (!ending) void stop(code ?? 1);
  });
}
async function free(port) {
  const server = createServer();
  await new Promise((ok, fail) => {
    server.once("error", () =>
      fail(
        Error("Port " + port + " is in use. Stop the previous instance first."),
      ),
    );
    server.listen(port, "127.0.0.1", () => server.close(ok));
  });
}
async function main() {
  run(["tools/setup.mjs"]);
  loadEnvFile(envFile);
  const port = Number(process.env.PG_PORT);
  for (const p of [
    port,
    4000,
    4005,
    4006,
    4007,
    4008,
    4011,
    4012,
    4013,
    4014,
    ...(verify ? [] : [3000]),
  ])
    await free(p);
  if (!verify && !existsSync("frontend/node_modules/next/package.json"))
    run(
      [
        process.env.npm_execpath,
        existsSync("frontend/package-lock.json") ? "ci" : "install",
        "--no-audit",
        "--no-fund",
      ],
      "frontend",
    );
  if (
    services.some((n) => !existsSync("node_modules/@orq-db/" + n + "/index.js"))
  )
    run(["tools/db.mjs", "generate"]);
  run(["node_modules/typescript/bin/tsc", "-p", "tsconfig.json"]);
  if (!verify) run(["node_modules/next/dist/bin/next", "build"], "frontend");
  const dir = join(
    process.env.LOCALAPPDATA || homedir(),
    ".orquestra-local",
    createHash("sha256")
      .update(process.env.PG_ADMIN_PASSWORD)
      .digest("hex")
      .slice(0, 12),
  );
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const databaseDir = join(dir, "postgres");
  db = new EmbeddedPostgres({
    databaseDir,
    user: "postgres",
    password: process.env.PG_ADMIN_PASSWORD,
    port,
    authMethod: "scram-sha-256",
    initdbFlags: ["--encoding=UTF8", "--locale=C", "--lc-messages=C"],
    postgresFlags: ["-h", "127.0.0.1", "-k", ""],
    onLog: (msg) => {
      if (!ending && /FATAL/.test(msg)) console.error(msg.split("\n")[0]);
    },
  });
  if (!existsSync(join(databaseDir, "PG_VERSION"))) await db.initialise();
  await db.start();
  run(["tools/db.mjs", "migrate"]);
  if (verify) process.env.DUPLICATE_TEST = "1";
  if (!verify)
    launch(
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        "3000",
      ],
      "frontend",
    );
  console.log(
    "Local mode: PostgreSQL, eight Nest apps, in-process event delivery. No RabbitMQ.",
  );
  launch([
    "tools/start.mjs",
    "--local-bus",
    ...(process.argv.includes("--fresh") ? ["--fresh"] : []),
  ]);
  if (!verify) return;
  for (let i = 0; i < 80; i++) {
    await wait(300);
    try {
      if (!(await fetch("http://127.0.0.1:4014/health")).ok) continue;
    } catch {
      continue;
    }
    run(["tools/integration.mjs"]);
    await stop(0);
    return;
  }
  throw Error("Local services timed out");
}
main().catch((e) => {
  console.error(e?.message ?? "Local database failed to start.");
  void stop(1);
});
