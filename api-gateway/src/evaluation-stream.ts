import { HttpException } from "@nestjs/common";
import type { Request, Response } from "express";
import type { Scope } from "../../packages/shared-contracts/src";
import { organizer } from "../../packages/transport/src/http";
import { resolveAccountOperations } from "./account-operations";

type Session = Awaited<ReturnType<typeof resolveAccountOperations>>;
const keyFor = (scope: Scope) => scope.organizationId + ":" + scope.eventId;
const listeners = new Map<string, Set<() => void>>();
const accountCounts = new Map<string, number>();
let total = 0;

// A signal is not a score or an authorization grant. Clients fetch the scoped
// snapshot again; the service database remains the source of truth.
export function evaluationChanged(scope: Scope) {
  for (const listener of listeners.get(keyFor(scope)) ?? []) listener();
}

export function streamEvaluation(req: Request, res: Response, initial: Session) {
  organizer(initial.actor);
  const account = initial.actor.sub;
  if (total >= 200 || (accountCounts.get(account) ?? 0) >= 5)
    throw new HttpException("STREAM_LIMIT", 429);
  const key = keyFor(initial.actor);
  const group = listeners.get(key) ?? new Set<() => void>();
  listeners.set(key, group);
  accountCounts.set(account, (accountCounts.get(account) ?? 0) + 1);
  total++;

  let ended = false;
  let busy = false;
  let pending = false;
  let heartbeat: ReturnType<typeof setInterval>;
  let lifetime: ReturnType<typeof setTimeout>;

  function cleanup() {
    if (ended) return;
    ended = true;
    clearInterval(heartbeat);
    clearTimeout(lifetime);
    group.delete(notify);
    if (!group.size) listeners.delete(key);
    const count = (accountCounts.get(account) ?? 1) - 1;
    if (count) accountCounts.set(account, count);
    else accountCounts.delete(account);
    total--;
  }
  function close() {
    cleanup();
    if (!res.writableEnded && !res.destroyed) res.end();
  }
  function send(frame: string) {
    if (!ended && !res.destroyed && !res.write(frame)) close();
  }

  // Recheck permissions before every event and heartbeat. No original token or
  // private score is included in SSE data. Coalesce changes while authorization
  // is in flight instead of building up a queue.
  async function verifyAndSend() {
    if (ended || busy) return;
    busy = true;
    const changed = pending;
    pending = false;
    try {
      const next = await resolveAccountOperations(req.headers.authorization || "", initial.actor.organizationId,initial.context.testWorkspace?undefined:initial.actor.eventId);
      organizer(next.actor);
      if (next.actor.sub !== account || keyFor(next.actor) !== key) throw Error("Scope changed");
      send(changed ? "event: evaluation-changed\ndata: {}\n\n" : ": heartbeat\n\n");
    } catch {
      send("event: access-ended\ndata: {}\n\n");
      close();
    } finally {
      busy = false;
      if (pending && !ended) void verifyAndSend();
    }
  }

  function notify() {
    if (ended) return;
    pending = true;
    void verifyAndSend();
  }

  res.once("close", cleanup);
  res.once("error", cleanup);
  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
    Connection: "keep-alive",
  });
  heartbeat = setInterval(() => void verifyAndSend(), 10000);
  // A bounded lifetime forces a fresh cookie/session check on reconnect.
  lifetime = setTimeout(close, 45000);
  group.add(notify);
  res.flushHeaders();
  send("retry: 3000\nevent: ready\ndata: {}\n\n");
}
