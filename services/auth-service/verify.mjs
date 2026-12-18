import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const { PrismaClient } = await import("@orq-db/auth");
const db = new PrismaClient();
const base = "http://127.0.0.1:4001";
const email = "authtest-" + randomBytes(12).toString("hex") + "@example.test";
const password = randomBytes(24).toString("hex");
let checks = 0;
async function call(path, method, body, status, token) {
  const response = await fetch(base + path, { method, headers: {
    "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}),
  }, ...(body ? { body: JSON.stringify(body) } : {}) });
  assert.equal(response.status, status, path);
  checks++;
  return response.json();
}
try {
  await call("/health", "GET", null, 200);
  await call("/auth/register", "POST", { name: "Test user", email, password, role: "Admin" }, 400);
  await call("/auth/register", "POST", { name: "Test user", email, password: "short" }, 400);
  const account = await call("/auth/register", "POST", { name: "Test user", email: email.toUpperCase(), password }, 201);
  assert.equal(account.email, email); assert.ok(!("passwordHash" in account));
  const row = await db.account.findUnique({ where: { email } });
  assert.ok(row?.passwordHash.startsWith("argon2id-v1:") && !row.passwordHash.includes(password));
  await call("/auth/register", "POST", { name: "Duplicate", email, password }, 409);
  await call("/auth/login", "POST", { email, password: "wrong" }, 401);
  await call("/auth/login", "POST", { email: "unknown-" + email, password }, 401);
  const tokens = await call("/auth/login", "POST", { email, password }, 200);
  const me = await call("/users/me", "GET", null, 200, tokens.accessToken);
  assert.equal(me.id, account.id);
  await call("/users/me", "GET", null, 401);
  await call("/users/me", "GET", null, 401, tokens.accessToken.slice(0, -3) + "abc");
  const results = await Promise.all([1,2].map(() => fetch(base + "/auth/refresh", {method: "POST", headers: {"content-type":"application/json"}, body: JSON.stringify({ refreshToken: tokens.refreshToken })})));
  assert.deepEqual(results.map(r => r.status).sort(), [200,401]); checks += 2;
  const rotated = await results.find(r=>r.ok).json();
  await call("/auth/refresh", "POST", { refreshToken: tokens.refreshToken }, 401);
  await call("/users/me", "GET", null, 200, rotated.accessToken);
  await call("/auth/logout", "POST", null, 200, rotated.accessToken);
  await call("/users/me", "GET", null, 401, rotated.accessToken);
  await call("/auth/refresh", "POST", { refreshToken: rotated.refreshToken }, 401);
  console.log("PASS Auth | " + checks + " HTTP checks, password hash, refresh concurrency, logout");
} finally {
  // Only the randomly generated test account, not anyone else's data.
  await db.account.deleteMany({ where: { email } });
  await db.$disconnect();
}
