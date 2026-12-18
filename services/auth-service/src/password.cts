import { argon2, randomBytes, timingSafeEqual } from "node:crypto";

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2("argon2id", {
      message: Buffer.from(password, "utf8"),
      nonce: salt, parallelism: 1, tagLength: 32, memory: 65536, passes: 3,
    }, (error, hash) => error ? reject(error) : resolve(hash));
  });
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return "argon2id-v1:" + salt.toString("hex") + ":" + hash.toString("hex");
}
export async function verifyPassword(password: string, stored: string) {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "argon2id-v1" ||
      !/^[a-f0-9]{32}$/.test(parts[1]) || !/^[a-f0-9]{64}$/.test(parts[2])) return false;
  return timingSafeEqual(await derive(password, Buffer.from(parts[1], "hex")), Buffer.from(parts[2], "hex"));
}
