import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { envFile, services } from "./config.mjs";
const secret = () => randomBytes(32).toString("hex");
if (existsSync(envFile)) {
  console.log("Existing local configuration retained.");
  process.exit(0);
}
mkdirSync(".orquestra", { recursive: true });
const rabbit = secret();
const values = [
  "PG_PORT=55432",
  "PG_ADMIN_PASSWORD=" + secret(),
  "AMQP_PASSWORD=" + rabbit,
  "AMQP_URL=amqp://orquestra:" + rabbit + "@127.0.0.1:5673",
  "JWT_SECRET=" + secret(),
  "INTERNAL_KEY=" + secret(),
  "PASS_SECRET=" + secret(),
];
for (const name of services) {
  const password = secret();
  values.push(
    name.toUpperCase() +
      "_URL=postgresql://orq_" +
      name +
      ":" +
      password +
      "@127.0.0.1:55432/" +
      name +
      "_db?connection_limit=4",
  );
}
writeFileSync(envFile, values.join("\n") + "\n", { flag: "wx", mode: 0o600 });
console.log("Created local-only configuration in " + envFile);
