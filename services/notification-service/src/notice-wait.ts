import { createHash } from "node:crypto";
import { HttpException } from "@nestjs/common";
import type { Actor, Scope } from "../../../packages/shared-contracts/src";

const listeners = new Map<string, Set<() => void>>();
const active = new Map<string, number>();
let total = 0;
function room(s: Scope) { return s.organizationId + ":" + s.eventId; }
export function noticeChanged(s: Scope) {
  for (const wake of listeners.get(room(s)) ?? []) wake();
}
export function noticeCursor(rows: unknown) {
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
}

// A long poll answers only when this account's visible list changes, or when
// its deadline expires. A different account's update cannot advance the cursor.
export async function waitForNotice(
  actor: Actor,
  cursor: string | undefined,
  read: () => Promise<unknown>,
  signal: AbortSignal,
  timeoutMs = 12000,
): Promise<{cursor: string}> {
  if (cursor !== undefined && (typeof cursor !== "string" || !/^[a-f0-9]{64}$/.test(cursor))) throw new HttpException("INVALID_CURSOR", 400);
  const account = actor.sub;
  if (total >= 200 || (active.get(account) ?? 0) >= 3) throw new HttpException("POLL_LIMIT", 429);
  const key=room(actor), group=listeners.get(key) ?? new Set<() => void>();
  listeners.set(key, group);
  total++;
  active.set(account, (active.get(account) ?? 0) + 1);
  const deadline=Date.now()+timeoutMs;
  let signaled=false, complete:(()=>void)|undefined;
  const wake=()=>{signaled=true;complete?.();};
  group.add(wake);
  signal.addEventListener("abort", wake);
  try {
    while (!signal.aborted) {
      signaled=false;
      const current=noticeCursor(await read());
      if (signal.aborted) break;
      if (current!==cursor || Date.now()>=deadline) return {cursor:current};
      if (signaled) continue;
      // Keep at most a single pending timer for this request.
      await new Promise<void>(resolve=>{
        const timer=setTimeout(finish, Math.max(0,deadline-Date.now()));
        function finish(){clearTimeout(timer);complete=undefined;resolve();}
        complete=finish;
        if(signaled||signal.aborted)finish();
      });
    }
    throw new HttpException("POLL_CANCELLED", 408);
  } finally {
    complete?.();
    signal.removeEventListener("abort",wake);
    group.delete(wake);
    if(!group.size)listeners.delete(key);
    const count=(active.get(account)??1)-1;
    if(count)active.set(account,count);else active.delete(account);
    total--;
  }
}
