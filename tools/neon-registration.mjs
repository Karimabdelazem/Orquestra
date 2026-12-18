import { createHash } from "node:crypto";
import {
  existsSync,
  realpathSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseEnv } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const directory = join(process.env.LOCALAPPDATA || homedir(), ".orquestra-dev");
const settings = join(directory, "registration.env");
const prismaDir = "services/registration-service/prisma";
const host = "ep-noisy-art-bgmxxbb0-pooler.c-9.eu-central-1.aws.neon.tech";
const migration = "20261217000000_initial";
class SetupError extends Error {}
function requireThat(ok, message) {
  if (!ok) throw new SetupError(message);
}
function digest(file) {
  return createHash("sha256")
    .update(readFileSync(file, "utf8").replace(/\r\n/g, "\n"))
    .digest("hex");
}
function checkFiles() {
  const path = prismaDir + "/migrations";
  const entries = readdirSync(path).filter(
    (name) => name !== "migration_lock.toml",
  );
  requireThat(
    entries.length === 1 &&
      entries[0] === migration &&
      digest(path + "/" + migration + "/migration.sql") ===
        "452fd306b289887c4562add7fc2e145143efb0e1cd4fd9e09057162038bc9d5c" &&
      digest(prismaDir + "/schema.prisma") ===
        "6a04cf56854463dea96fe938473b0235b911cc1b07fd44e5b8da169c8a32e9fb",
    "Registration schema or migrations changed since 002. Review before deploying.",
  );
}

export function endpoints(input) {
  let url;
  try {
    url = new URL(input.trim());
  } catch {
    throw new SetupError(
      "Expected the PostgreSQL connection string only. Copy it from Neon.",
    );
  }
  requireThat(
    url.protocol === "postgresql:" &&
      url.hostname === host &&
      (!url.port || url.port === "5432") &&
      url.username === "orq_registration" &&
      url.pathname === "/registration_db" &&
      !url.hash,
    "Wrong target. Select Orquestra / dev / registration_db / orq_registration and turn pooling ON.",
  );
  requireThat(
    url.password.length >= 10 && !/\*|%2a|%3c|<|•/i.test(url.password),
    "The password is missing or masked. Use Copy snippet, not the visible stars.",
  );
  requireThat(
    url.searchParams.get("sslmode") === "require" &&
      url.searchParams.get("channel_binding") === "require" &&
      [...url.searchParams.keys()].length === 2,
    "Use the original Neon URL with sslmode=require and channel_binding=require.",
  );
  const original = url.href;
  url.searchParams.set("sslaccept", "strict");
  url.searchParams.set("connect_timeout", "25");
  url.searchParams.set("connection_limit", "2");
  const direct = new URL(url);
  direct.hostname = host.replace("-pooler.", ".");
  url.searchParams.set("pgbouncer", "true");
  return { original, pooled: url.href, direct: direct.href };
}

async function hiddenInput() {
  if (!process.stdin.isTTY) {
    requireThat(
      process.stdin.readable && !process.stdout.isTTY,
      "Use the integrated terminal or PowerShell, not the Output pane.",
    );
    return readFileSync(0, "utf8").trim();
  }
  const sink = new Writable({
    write(_chunk, _encoding, done) {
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
    "In Neon click Copy snippet. Paste the pooled URL HERE and press Enter (hidden input).",
  );
  try {
    return (await rl.question("")).trim();
  } finally {
    rl.close();
  }
}

function save(url) {
  requireThat(
    !resolve(directory)
      .toLowerCase()
      .startsWith(
        resolve(root).toLowerCase() +
          (process.platform === "win32" ? "\\" : "/"),
      ),
    "Choose an app data directory outside the project.",
  );
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const pending = settings + "." + process.pid;
  writeFileSync(pending, "REGISTRATION_URL=" + url + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  try {
    renameSync(pending, settings);
  } finally {
    rmSync(pending, { force: true });
  }
}
function run(args, env = {}) {
  const child = spawnSync(process.execPath, args, {
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
    windowsHide: true,
    env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1", ...env },
  });
  if (child.status !== 0) {
    const code = child.stderr?.match(/\bP\d{4}\b/)?.[0];
    throw new SetupError(
      "Command failed" +
        (code ? " (" + code + ")" : "") +
        ". No reset was performed.",
    );
  }
}
function prisma(args, connection) {
  run(
    [
      "node_modules/prisma/build/index.js",
      ...args,
      "--schema",
      prismaDir + "/schema.prisma",
    ],
    { REGISTRATION_URL: connection },
  );
}

export async function verifyTarget(client) {
  const [check] = await client.$queryRaw`
    SELECT current_database()::text AS db, current_user::text AS account,
      pg_get_userbyid(d.datdba)::text AS owner,
      has_schema_privilege(current_user,'public','CREATE') AS can_create,
      (SELECT count(*)::int FROM pg_database other
       WHERE other.datname <> current_database() AND right(other.datname,3) = '_db'
         AND has_database_privilege(current_user,other.oid,'CONNECT')) AS other_access
    FROM pg_database d WHERE d.datname = current_database()`;
  requireThat(
    check?.db === "registration_db" &&
      check.account === "orq_registration" &&
      check.owner === check.account &&
      check.can_create &&
      check.other_access === 0,
    "Unexpected database, service role, ownership or access. Check dev grants first.",
  );
}

let stage = "startup";
async function main() {
  process.chdir(root);
  const mode = process.argv[2] || "check";
  requireThat(
    ["connect", "check", "deploy", "test"].includes(mode) &&
      process.argv.length <= 3,
    "Choose connect, check, deploy or test. Never pass secrets as command arguments.",
  );
  requireThat(
    existsSync("node_modules/prisma/build/index.js") &&
      existsSync("node_modules/@nestjs/testing/package.json"),
    "Run npm ci from the Orquestra backend root, then retry.",
  );
  checkFiles();
  for (const key of [
    "DEBUG",
    "RUST_LOG",
    "PRISMA_CLIENT_ENGINE_TYPE",
    "PRISMA_LOG_QUERIES",
    "REGISTRATION_URL",
  ])
    delete process.env[key];
  stage = "private settings";
  if (mode !== "connect")
    requireThat(
      existsSync(settings),
      "Run node tools/neon-registration.mjs connect first.",
    );
  const source =
    mode === "connect"
      ? await hiddenInput()
      : parseEnv(readFileSync(settings, "utf8")).REGISTRATION_URL;
  const urls = endpoints(source);
  stage = "Prisma client generation";
  if (
    mode === "connect" ||
    !existsSync("node_modules/@orq-db/registration/index.js")
  )
    prisma(["generate"], "postgresql://localhost/registration_db");
  console.log("Checking Registration on Neon dev...");
  const { PrismaClient } = await import("@orq-db/registration");
  for (const path of ["pooled", "direct"]) {
    stage = path + " database check";
    const client = new PrismaClient({
      datasourceUrl: urls[path],
      log: [],
      errorFormat: "minimal",
    });
    try {
      await verifyTarget(client);
    } finally {
      await client.$disconnect();
    }
    console.log(
      "PASS " +
        path +
        " | registration_db | orq_registration | other service databases: 0",
    );
  }
  if (mode === "connect") {
    stage = "saving private settings";
    save(urls.original);
    console.log(
      "Saved outside the repository in .orquestra-dev/registration.env (local user).",
    );
  }
  console.log("PASS registration connection");
  if (mode === "check" || mode === "connect") return;
  console.log("Building Registration...");
  stage = "Registration build";
  run([
    "node_modules/typescript/bin/tsc",
    "-p",
    "tools/tsconfig.registration.json",
  ]);
  if (mode === "deploy") {
    stage = "Registration migration";
    prisma(["migrate", "deploy"], urls.direct);
    console.log("PASS Registration migration");
  }
  stage = "Registration API test";
  const { smoke } = await import("./registration-smoke.mjs");
  await smoke(urls.pooled);
  console.log(
    "PASS Registration API | reservation, duplicate, cancellation, rollback",
  );
}
if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
)
  main().catch((error) => {
    const code = [error?.errorCode, error?.code].find(
      (v) => typeof v === "string" && /^(P\d{4}|E[A-Z]{2,18})$/.test(v),
    );
    const details =
      error instanceof SetupError
        ? error.message
        : stage.endsWith("database check")
          ? "Check the network, role LOGIN and password. Keep the URL private."
          : "Check the indicated step. Keep the URL private.";
    console.error(
      "STOP " + stage + (code ? " [" + code + "]" : "") + " - " + details,
    );
    process.exitCode = 1;
  });
