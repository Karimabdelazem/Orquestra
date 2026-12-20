// Local-demo bridge (loopback only): gives the workspace Venue operations screen the same signed
// operations sessions as the private /operations link, without putting the demo key in the URL.
// It reads the key that tools/start.mjs writes to <repo>/.orquestra/demo.key and asks the loopback
// gateway for the session fixture. Returns 503 when the local operations demo is not running.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const GATEWAY = (process.env.OPERATIONS_GATEWAY_URL ?? "http://127.0.0.1:4000").replace(/\/+$/, "");
const OFFLINE = {
  code: "OPERATIONS_DEMO_OFFLINE",
  message: "Start the local operations demo (npm run demo) first.",
};

async function readDemoKey(): Promise<string | null> {
  for (const file of [
    path.resolve(process.cwd(), "..", ".orquestra", "demo.key"),
    path.resolve(process.cwd(), ".orquestra", "demo.key"),
  ]) {
    try {
      const key = (await readFile(/* turbopackIgnore: true */ file, "utf8")).trim();
      if (/^[0-9a-f]{64}$/.test(key)) return key;
    } catch {
      // try the next location
    }
  }
  return null;
}

export async function GET(req: Request) {
  if(process.env.ORQ_RELEASE==="1")return NextResponse.json({code:"NOT_FOUND"},{status:404});
  const host = new URL(req.url).hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    return NextResponse.json({ code: "NOT_FOUND", message: "Not available" }, { status: 404 });
  }
  const key = await readDemoKey();
  if (!key) return NextResponse.json(OFFLINE, { status: 503 });
  try {
    const res = await fetch(`${GATEWAY}/api/v1/local-session`, {
      // The gateway only accepts local-session requests coming from the local frontend origin.
      headers: { authorization: `Bearer ${key}`, origin: "http://localhost:3000", accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return NextResponse.json(OFFLINE, { status: 503 });
    return NextResponse.json(await res.json(), { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json(OFFLINE, { status: 503 });
  }
}
