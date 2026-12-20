import { spawnSync } from "node:child_process";
import { services } from "./config.mjs";
import pg from "pg";
const mode = process.argv[2];
if (!["generate", "migrate"].includes(mode))
  throw Error("Expected generate or migrate");
const admin = new pg.Client({
  host: "127.0.0.1",
  port: Number(process.env.PG_PORT),
  database: "postgres",
  user: "postgres",
  password: process.env.PG_ADMIN_PASSWORD,
  connectionTimeoutMillis: 5000,
});
if (mode === "migrate") await admin.connect();
try {
  for (const name of mode==="generate"?[...services,"event","scheduling","exhibitor","recommendation","audit"]:services) {
    const schema = "services/" + name + "-service/prisma/schema.prisma";
    if (mode === "migrate") {
      const url = new URL(process.env[name.toUpperCase() + "_URL"]);
      const user = "orq_" + name,
        db = name + "_db";
      if (
        url.hostname !== "127.0.0.1" ||
        url.port !== process.env.PG_PORT ||
        url.username !== user ||
        url.pathname !== "/" + db ||
        !/^[a-f0-9]{64}$/.test(url.password)
      )
        throw Error("Unexpected local database configuration for " + name);
      if (
        !(await admin.query("SELECT 1 FROM pg_roles WHERE rolname=$1", [user]))
          .rowCount
      )
        await admin.query(
          "CREATE ROLE " + user + " LOGIN PASSWORD '" + url.password + "'",
        );
      if (
        !(await admin.query("SELECT 1 FROM pg_database WHERE datname=$1", [db]))
          .rowCount
      )
        await admin.query("CREATE DATABASE " + db + " OWNER " + user);
      const owner = (
        await admin.query(
          "SELECT pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname=$1",
          [db],
        )
      ).rows[0].owner;
      if (owner !== user)
        throw Error("Database belongs to another owner: " + db);
      await admin.query("REVOKE CONNECT ON DATABASE " + db + " FROM PUBLIC");
      await admin.query("GRANT CONNECT ON DATABASE " + db + " TO " + user);
    }
    const args = mode === "generate" ? ["generate"] : ["migrate", "deploy"];
    const r = spawnSync(
      process.execPath,
      ["node_modules/prisma/build/index.js", ...args, "--schema", schema],
      { stdio: "inherit" },
    );
    if (r.status !== 0) throw Error("Prisma " + mode + " failed for " + name);
  }
} finally {
  if (mode === "migrate") await admin.end();
}
