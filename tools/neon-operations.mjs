import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
  readdirSync,
  realpathSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseEnv } from "node:util";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { services } from "./config.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const home = join(process.env.LOCALAPPDATA || homedir(), ".orquestra-dev");
const endpoint = "ep-noisy-art-bgmxxbb0-pooler.c-9.eu-central-1.aws.neon.tech";
const hashes = {
  registration: [
    "6a04cf56854463dea96fe938473b0235b911cc1b07fd44e5b8da169c8a32e9fb",
    "452fd306b289887c4562add7fc2e145143efb0e1cd4fd9e09057162038bc9d5c",
  ],
  checkin: [
    "91cc81891a6721a80a0c92eb662d4ce6b64b66b9d40c038369228e2dc977b6e2",
    "e379ce8e597c76e8f0bcf5c4857ae43ffeaa6e9e9fabc63b5633a4eefe3e0d1f",
  ],
  venue: [
    "0c947d06241fa008bbc7f0eb853fdbd92ace34446b5d89231436da4bc0578f02",
    "0e163aeac0d09bfd2a9358a913db391506ddcbfcea7ddfa8b1ee9c7079db857f",
  ],
  crowd: [
    "25b0638ad3566a2280475548dd0dfb4012df0e066e06ad0abf9c098253e56e60",
    "cd73e6994ff73f4f0049a4c11f39037b463187e46979445954a56aaf1b28bd05",
  ],
  judging: [
    "d29c114c781b7f403f171e6e4be62595ab4233363517122251b36bae08f46374",
    "0ce8feaba37bf4107d8612af5b36451bbf85eb68eda7e35b70963cd2115ff824",
  ],
  awards: [
    "65e1b783a441ff2709e23a61acedec25cef784334a267e19b5d723a1c5a9529e",
    "f7c8a6479523039f1be107ec594b00fa33be3d4c77413a75f0b3bb64d0a7b405",
  ],
  notification: [
    "8b58de683c2797bd7aebf6bf60de8b3221cb6595cd215875b5dcbf7fba2eba88",
    "dd26be456214e8e1b5245e3f9a73a69e9f4d7c17c68b8c8e8b50d0ecefbc2e14",
  ],
  analytics: [
    "af60dd874a9f3bff7f94b045eff6b34b8a02c851f427de809e32061259f24f63",
    "c2455bf94c4ffdd01676885521a86669073c107134cac37c5728ef508fa1c502",
  ],
};
const migration = "20261217000000_initial";
class Friendly extends Error {}
function requireThat(ok, msg) {
  if (!ok) throw new Friendly(msg);
}
function schema(name) {
  return "services/" + name + "-service/prisma/schema.prisma";
}
function key(name) {
  return name.toUpperCase() + "_URL";
}
function filename(name) {
  return join(home, name + ".env");
}
const text = (path) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const hash = (path) => createHash("sha256").update(text(path)).digest("hex");
let stage = "startup";
function checkSchema(name) {
  const folder = "services/" + name + "-service/prisma/migrations";
  const entries = readdirSync(folder).filter(
    (n) => n !== "migration_lock.toml",
  );
  requireThat(
    entries.length === 1 &&
      entries[0] === migration &&
      hash(schema(name)) === hashes[name][0] &&
      hash(folder + "/" + migration + "/migration.sql") === hashes[name][1],
    name +
      " schema or migrations differ from the tested 002 version. Review changes before migration.",
  );
}
export function urlsFor(name, input) {
  let u;
  try {
    u = new URL(input.trim());
  } catch {
    throw new Friendly("Copy the PostgreSQL connection string from Neon.");
  }
  requireThat(
    services.includes(name) &&
      u.protocol === "postgresql:" &&
      u.hostname === endpoint &&
      u.username === "orq_" + name &&
      u.pathname === "/" + name + "_db" &&
      (!u.port || u.port === "5432") &&
      !u.hash,
    "Wrong URL. Select dev / " + name + "_db / orq_" + name + " / pooling ON.",
  );
  requireThat(
    u.password.length >= 10 && !/\*|%2a|%3c|<|•/i.test(u.password),
    "Copy the full URL with its password.",
  );
  requireThat(
    u.searchParams.get("sslmode") === "require" &&
      (!u.searchParams.has("channel_binding") ||
        u.searchParams.get("channel_binding") === "require"),
    "Use the Neon URL with sslmode=require.",
  );
  for (const k of u.searchParams.keys())
    requireThat(
      ["sslmode", "channel_binding", "schema"].includes(k),
      "Copy the original connection string (without extra options).",
    );
  requireThat(
    !u.searchParams.has("schema") || u.searchParams.get("schema") === "public",
    "Use public schema.",
  );
  u.search = "";
  u.searchParams.set("sslmode", "require");
  u.searchParams.set("channel_binding", "require");
  const original = u.href;
  u.searchParams.set("sslaccept", "strict");
  u.searchParams.set("connect_timeout", "25");
  u.searchParams.set("connection_limit", "2");
  const direct = new URL(u);
  direct.hostname = endpoint.replace("-pooler.", ".");
  u.searchParams.set("pgbouncer", "true");
  return { original, pooled: u.href, direct: direct.href };
}
function privateFile(file, contents) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const scratch = file + "." + randomBytes(8).toString("hex");
  writeFileSync(scratch, contents, { mode: 0o600, flag: "wx" });
  try {
    renameSync(scratch, file);
  } finally {
    rmSync(scratch, { force: true });
  }
}
function readUrl(name) {
  requireThat(
    existsSync(filename(name)),
    "Missing " + name + ". Run connect first.",
  );
  return urlsFor(
    name,
    parseEnv(readFileSync(filename(name), "utf8"))[key(name)],
  );
}
async function prompt(name) {
  requireThat(
    process.stdin.isTTY,
    "Run the connect command in an interactive PowerShell terminal.",
  );
  const sink = new Writable({
    write(_a, _b, done) {
      done();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output: sink,
    terminal: true,
    historySize: 0,
  });
  rl.once("SIGINT", () => {
    rl.close();
    process.exit(130);
  });
  console.log(
    "Paste URL for " +
      name +
      "_db / orq_" +
      name +
      " (hidden), Enter to continue:",
  );
  try {
    return await rl.question("");
  } finally {
    rl.close();
  }
}
function run(args, env = {}, cwd = root) {
  const r = spawnSync(process.execPath, args, {
    cwd,
    env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1", ...env },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  if (r.status !== 0) {
    const code = (r.stderr || r.stdout || "").match(
      /\b(?:P\d{4}|EPERM|EACCES|TS\d{4})\b/,
    )?.[0];
    throw new Friendly(
      "Command failed" +
        (code ? " (" + code + ")" : "") +
        ". Stop previous Orquestra processes and check the indicated step. No database reset was run.",
    );
  }
  return r.stdout;
}
function prisma(name, args, url) {
  return run(
    ["node_modules/prisma/build/index.js", ...args, "--schema", schema(name)],
    { [key(name)]: url },
  );
}
async function clientClass(name) {
  const generated = "node_modules/@orq-db/" + name;
  if (
    !existsSync(generated + "/index.js") ||
    !existsSync(generated + "/schema.prisma") ||
    hash(generated + "/schema.prisma") !== hash(schema(name))
  ) {
    stage = name + " client generation";
    prisma(name, ["generate"], "postgresql://localhost/" + name + "_db");
  }
  return (await import("@orq-db/" + name)).PrismaClient;
}
export async function check(name, urls) {
  const Client = await clientClass(name);
  for (const kind of ["pooled", "direct"]) {
    stage = name + " " + kind + " connection";
    const db = new Client({
      datasourceUrl: urls[kind],
      log: [],
      errorFormat: "minimal",
    });
    try {
      const [r] = await db.$queryRaw`
        SELECT current_database()::text AS db, current_user::text AS account,
          pg_get_userbyid(d.datdba)::text AS owner,
          has_schema_privilege(current_user,'public','CREATE') AS can_create,
          (SELECT count(*)::int FROM pg_database other
            WHERE other.datname <> current_database() AND right(other.datname,3)='_db'
             AND has_database_privilege(current_user,other.oid,'CONNECT')) AS other_access
        FROM pg_database d WHERE d.datname=current_database()`;
      requireThat(
        r?.db === name + "_db" &&
          r.account === "orq_" + name &&
          r.owner === r.account &&
          r.can_create &&
          r.other_access === 0,
        name + " database or account permissions are unexpected.",
      );
    } finally {
      await db.$disconnect();
    }
  }
  console.log("PASS " + name + " | pooled + direct | cross access: 0");
}
function secrets() {
  const folder = join(home, "operations");
  mkdirSync(join(folder, ".orquestra"), { recursive: true, mode: 0o700 });
  const file = join(home, "operations.env");
  const keys = ["JWT_SECRET", "INTERNAL_KEY", "PASS_SECRET"];
  if (!existsSync(file))
    privateFile(
      file,
      keys.map((k) => k + "=" + randomBytes(32).toString("hex")).join("\n") +
        "\n",
    );
  const saved = parseEnv(readFileSync(file, "utf8"));
  requireThat(
    keys.every((k) => /^[a-f0-9]{64}$/.test(saved[k])),
    "Private demo settings are invalid.",
  );
  return { folder, env: Object.fromEntries(keys.map((k) => [k, saved[k]])) };
}
async function free(port) {
  const server = createServer();
  await new Promise((ok, no) => {
    server.once("error", () =>
      no(
        new Friendly(
          "Port " + port + " is busy. Stop the previous demo first.",
        ),
      ),
    );
    server.listen(port, "127.0.0.1", () => server.close(ok));
  });
}
const children = [];
let shutting = false;
async function stop() {
  if (shutting) return;
  shutting = true;
  await Promise.all(
    children.map(async (child) => {
      if (child.exitCode !== null || child.signalCode) return;
      const done = new Promise((ok) => child.once("exit", ok));
      child.kill();
      await Promise.race([done, wait(2000)]);
    }),
  );
}
function launch(args, env, cwd) {
  const child = spawn(process.execPath, args, {
    env,
    cwd,
    stdio: "inherit",
    windowsHide: true,
  });
  children.push(child);
  return child;
}
async function ready(child, ports) {
  for (const port of ports) {
    let ok = false;
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null || child.signalCode)
        throw new Friendly("Backend exited during startup.");
      try {
        if (
          (
            await fetch("http://127.0.0.1:" + port + "/health", {
              signal: AbortSignal.timeout(1000),
            })
          ).ok
        ) {
          ok = true;
          break;
        }
      } catch {}
      await wait(250);
    }
    requireThat(ok, "Backend is not ready on port " + port);
  }
}
async function runtime(urls, verify) {
  stage = "ports";
  const ports = [4000, 4005, 4006, 4007, 4008, 4011, 4012, 4013, 4014];
  for (const port of verify ? ports : [...ports, 3000]) await free(port);
  stage = "backend build";
  run(["node_modules/typescript/bin/tsc", "-p", "tsconfig.json"]);
  const { folder, env: localSecrets } = secrets();
  // Keep local state separate from the embedded PostgreSQL demo.
  const env = { ...process.env, ...localSecrets };
  // Use direct connections for the local runtime. PgBouncer pooled URLs are validated
  // by check(), but this multi-service outbox/integration workload is more stable on direct.
  for (const name of services) env[key(name)] = urls[name].direct;
  const frontEnv = { ...process.env };
  for (const k of Object.keys(frontEnv))
    if (
      /(?:SECRET|TOKEN|PASSWORD|DATABASE_URL|_URL$|ORQ_DEMO_|INTERNAL_KEY|NEON_API_KEY)/i.test(
        k,
      )
    )
      delete frontEnv[k];
  if (!verify) {
    stage = "frontend build";
    requireThat(
      existsSync("frontend/node_modules/next/dist/bin/next"),
      "Run npm --prefix frontend ci first.",
    );
    const built = spawnSync(
      process.execPath,
      ["node_modules/next/dist/bin/next", "build"],
      {
        env: frontEnv,
        cwd: join(root, "frontend"),
        stdio: "inherit",
        windowsHide: true,
      },
    );
    requireThat(built.status === 0, "Frontend build failed.");
  } else env.DUPLICATE_TEST = "1";
  process.once("SIGINT", () => void stop().finally(() => process.exit(0)));
  process.once("SIGTERM", () => void stop().finally(() => process.exit(0)));
  try {
    stage = "cloud demo startup";
    const backend = launch(
      [join(root, "tools/start.mjs"), "--local-bus"],
      env,
      folder,
    );
    await ready(backend, ports);
    if (verify) {
      stage = "integration checks";
      console.log(run(["tools/integration.mjs"], env).trim());
      return;
    }
    stage = "frontend startup";
    const front = launch(
      [
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        "3000",
      ],
      frontEnv,
      join(root, "frontend"),
    );
    await Promise.race(
      [backend, front].map(
        (child) => new Promise((ok) => child.once("exit", ok)),
      ),
    );
    if (!shutting)
      throw new Friendly(
        "A local process stopped. Check the ports and restart the demo.",
      );
  } finally {
    await stop();
  }
}
// Shared preparation for the unified development runner. No migration or process start.
export async function prepareOperationsDev(baseEnv) {
  process.chdir(root);
  requireThat(existsSync("node_modules/prisma/build/index.js"), "Run npm ci first.");
  const settings = {};
  for (const name of services) {
    stage = name + " configuration";
    checkSchema(name);
    settings[name] = readUrl(name);
    await check(name, settings[name]);
  }
  stage = "backend build";
  run(["node_modules/typescript/bin/tsc", "-p", "tsconfig.json"]);
  const { folder, env: localSecrets } = secrets();
  const env = { ...baseEnv, ...localSecrets };
  for (const name of services) env[key(name)] = settings[name].direct;
  return {
    name: "Operations",
    args: [join(root, "tools/start.mjs"), "--local-bus"],
    cwd: folder,
    env,
    health: [4000, 4005, 4006, 4007, 4008, 4011, 4012, 4013, 4014].map(
      port => ({ port, path: "/health" }),
    ),
  };
}
async function main() {
  process.chdir(root);
  const mode = process.argv[2];
  const selected = process.argv[3];
  requireThat(
    ["connect", "check", "deploy", "verify", "demo"].includes(mode) &&
      (!selected || (mode === "connect" && services.includes(selected))) &&
      process.argv.length <= 4,
    "Choose connect [service], check, deploy, verify or demo.",
  );
  requireThat(
    existsSync("node_modules/prisma/build/index.js"),
    "Run npm ci in Orquestra-Team first.",
  );
  for (const k of [
    "DEBUG",
    "RUST_LOG",
    "PRISMA_CLIENT_ENGINE_TYPE",
    "PRISMA_LOG_QUERIES",
    ...services.map(key),
  ])
    delete process.env[k];
  const targets = selected ? [selected] : services;
  for (const name of targets) checkSchema(name);
  const settings = {};
  for (const name of targets) {
    stage = name + " configuration";
    const replace =
      mode === "connect" && (selected || !existsSync(filename(name)));
    const urls = replace ? urlsFor(name, await prompt(name)) : readUrl(name);
    await check(name, urls);
    if (replace)
      privateFile(filename(name), key(name) + "=" + urls.original + "\n");
    settings[name] = urls;
  }
  if (mode === "connect" || mode === "check") {
    console.log("PASS " + targets.length + " service connections");
    return;
  }
  if (mode === "deploy") {
    for (const name of services) {
      stage = name + " migration";
      prisma(name, ["migrate", "deploy"], settings[name].direct);
      console.log("PASS " + name + " migration");
    }
    console.log("PASS all 8 service migrations");
  } else await runtime(settings, mode === "verify");
}
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  main().catch((error) => {
    const code = [error?.errorCode, error?.code].find(
      (v) => typeof v === "string" && /^(P\d{4}|E[A-Z]{2,18})$/.test(v),
    );
    console.error(
      "STOP " +
        stage +
        (code ? " [" + code + "]" : "") +
        " - " +
        (error instanceof Friendly
          ? error.message
          : "Check that step. Keep credentials private."),
    );
    process.exitCode = 1;
  });
}
