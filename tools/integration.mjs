import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { fixture, issue } from "./fixtures.mjs";
const base = "http://127.0.0.1:4000/api/v1/";
const { scope: s } = fixture(),
  admin = issue(s, "Organizer"),
  staff = issue(s, "Staff"),
  judge = issue(s, "Judge", s.judgeIds[0]),
  visitor = issue(s, "Visitor"),
  other = issue(s, "Visitor");
let checks = 0;
async function request(token, path, body, expected, method) {
  const verb = method ?? (body ? "POST" : "GET");
  const res = await fetch(base + path, {
    method: verb,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json();
  if (expected !== null) {
    assert.equal(
      res.status,
      expected ?? (verb === "POST" ? 201 : 200),
      verb + " " + path + " " + (data.code ?? ""),
    );
    checks++;
  }
  return expected === null ? res.status : data;
}
async function until(test, label) {
  const before = checks;
  for (let n = 0; n < 60; n++) {
    if (await test()) {
      checks = before + 1;
      return;
    }
    await pause(200);
  }
  throw Error("Timeout: " + label);
}
const get = (token, path) => request(token, path);
const del = (token, path, status = 200) =>
  request(token, path, undefined, status, "DELETE");
const scan = (pass, action, zoneId, expected = 201, scanId = randomUUID()) =>
  request(staff, "checkins", { pass, action, zoneId, scanId }, expected);
// Hall CRUD: independent event, so existing attendance checks remain unchanged.
const hs = { ...s, eventId: randomUUID() };
const hm = issue(hs, "Organizer"),
  hv = issue(hs, "Visitor"),
  hv2 = issue(hs, "Visitor"),
  hstaff = issue(hs, "Staff");
const addHall = (name, capacity = 5) =>
  request(hm, "venues", { name, capacity });
const patchHall = (token, id, body, status = 200) =>
  request(token, "venues/" + id, body, status, "PATCH");
const hallA = await addHall("CRUD hall");
const hallB = await addHall("Other CRUD hall");
const renamed = await patchHall(hm, hallA.id, {
  name: "Renamed hall",
  capacity: 2,
});
assert.equal(renamed.name, "Renamed hall");
assert.equal(renamed.capacity, 2);
await patchHall(hm, hallB.id, { name: " renamed hall " }, 409);
await patchHall(hm, hallA.id, { capacity: 0 }, 400);
await patchHall(hm, hallA.id, { capacity: null }, 400);
await patchHall(hm, hallA.id, {}, 400);
await patchHall(hv, hallA.id, { capacity: 9 }, 403);
await patchHall(admin, hallA.id, { capacity: 9 }, 400);
await del(hv, "venues/" + hallA.id, 403);
await del(admin, "venues/" + hallA.id, 400);
// Booth CRUD and allocation across halls in the same event.
const bp = (id) => "venues/booths/" + id;
const patchBooth = (token, id, body, expected = 200) =>
  request(token, bp(id), body, expected, "PATCH");
const createBooth = (hallId, label, projectId) =>
  request(hm, "venues/booths", { hallId, label, projectId, createOnly: true });
const b1 = await createBooth(hallA.id, "b-01");
const b2 = await createBooth(hallB.id, "b-02");
assert.equal(b1.label, "B-01");
assert.equal(b1.projectId, null);
assert.equal((await get(hv, bp(b1.id))).hallId, hallA.id);
await request(
  hm,
  "venues/booths",
  {
    hallId: hallA.id,
    label: "b-01",
    projectId: hs.projects[0].id,
    createOnly: true,
  },
  409,
);
assert.equal((await get(hm, bp(b1.id))).projectId, null);
await request(
  hm,
  "venues/booths",
  { hallId: hallA.id, label: "bad ref", createOnly: true },
  400,
);
await request(
  hm,
  "venues/booths",
  { hallId: hallA.id, label: "B-03", createOnly: "yes" },
  400,
);
await patchBooth(hm, b1.id, { label: "b-02" }, 409);
await patchBooth(hm, b1.id, { label: null }, 400);
await patchBooth(hm, b1.id, { label: "bad ref" }, 400);
await patchBooth(hm, b1.id, {}, 400);
await patchBooth(hm, b1.id, { projectId: randomUUID() }, 400);
await patchBooth(hv, b1.id, { label: "HACK" }, 403);
await patchBooth(admin, b1.id, { label: "OTHER" }, 404);
await request(admin, bp(b1.id), undefined, 404);
await del(hv, bp(b1.id), 403);
await del(admin, bp(b1.id), 404);
const changedBooth = await patchBooth(hm, b1.id, {
  label: "b-11",
  projectId: hs.projects[0].id,
});
assert.equal(changedBooth.label, "B-11");
assert.equal(changedBooth.projectId, hs.projects[0].id);
await patchBooth(hm, b2.id, { projectId: hs.projects[0].id }, 409);
const moved = await patchBooth(hm, b1.id, { projectId: hs.projects[1].id });
assert.equal(moved.projectId, hs.projects[1].id);
assert.equal((await del(hm, bp(b1.id), 409)).code, "BOOTH_ASSIGNED");
await patchBooth(hm, b2.id, { projectId: hs.projects[0].id });
await patchBooth(hm, b1.id, { projectId: null });
await del(hm, bp(b1.id));
await request(hm, bp(b1.id), undefined, 404);
await del(hm, bp(b2.id) + "/assignment");
// Existing clients may still allocate an existing free booth by POST.
await request(hm, "venues/booths", {
  hallId: hallB.id,
  label: "B-02",
  projectId: hs.projects[0].id,
});
assert.equal((await get(hm, bp(b2.id))).projectId, hs.projects[0].id);
await del(hm, bp(b2.id) + "/assignment");
const assignDeleteRace = await Promise.all([
  patchBooth(hm, b2.id, { projectId: hs.projects[0].id }, null),
  request(hm, bp(b2.id), undefined, null, "DELETE"),
]);
assert.ok(
  !(assignDeleteRace[0] === 200 && assignDeleteRace[1] === 200),
  "assign and delete both succeeded",
);
assert.ok(
  assignDeleteRace[0] === 200 || assignDeleteRace[1] === 200,
  "both operations unexpectedly failed",
);
if (assignDeleteRace[0] === 200) {
  await del(hm, bp(b2.id) + "/assignment");
  await del(hm, bp(b2.id));
}
checks++;
assert.ok(
  !(await get(hm, "venues"))
    .flatMap((h) => h.booths)
    .some((b) => [b1.id, b2.id].includes(b.id)),
);
checks++;
const booth = await request(hm, "venues/booths", {
  hallId: hallA.id,
  label: "CRUD-1",
  projectId: hs.projects[0].id,
});
assert.equal(
  (await del(hm, "venues/" + hallA.id, 409)).code,
  "HALL_HAS_ASSIGNMENTS",
);
await del(hm, "venues/booths/" + booth.id + "/assignment");
await request(hv, "crowd/queue", { zoneId: hallA.id });
assert.equal((await del(hm, "venues/" + hallA.id, 409)).code, "HALL_HAS_QUEUE");
await del(hv, "crowd/queue");
const rp = await request(hv, "registrations", {});
const rp2 = await request(hv2, "registrations", {});
const hallScan = (pass, action, zoneId) =>
  request(hstaff, "checkins", { pass, action, zoneId, scanId: randomUUID() });
await hallScan(rp.pass, "entry");
await hallScan(rp2.pass, "entry");
await hallScan(rp.pass, "zone-enter", hallA.id);
await hallScan(rp2.pass, "zone-enter", hallA.id);
assert.equal(
  (await patchHall(hm, hallA.id, { capacity: 1 }, 409)).code,
  "CAPACITY_BELOW_OCCUPANCY",
);
assert.equal((await del(hm, "venues/" + hallA.id, 409)).code, "HALL_OCCUPIED");
await hallScan(rp.pass, "exit");
await hallScan(rp2.pass, "exit");
await until(
  async () =>
    (await get(hm, "crowd")).find((h) => h.id === hallA.id).occupied === 0,
  "CRUD hall exit",
);
const removed = await del(hm, "venues/" + hallA.id);
assert.equal(removed.removedBooths, 1);
assert.ok(!(await get(hm, "venues")).some((h) => h.id === hallA.id));
assert.ok(!(await get(hm, "crowd")).some((h) => h.id === hallA.id));
await request(hm, "venues/" + hallA.id, undefined, 400);
// Concurrent deletion and queue join cannot both succeed through the one gateway.
const raceResults = await Promise.all([
  request(hm, "venues/" + hallB.id, undefined, null, "DELETE"),
  request(hv, "crowd/queue", { zoneId: hallB.id }, null),
]);
assert.ok(
  !(raceResults[0] === 200 && raceResults[1] === 201),
  "delete and join both succeeded",
);
if (raceResults[1] === 201) await del(hv, "crowd/queue");
if (raceResults[0] !== 200) await del(hm, "venues/" + hallB.id);
checks++;
const tiny = { ...s, eventId: randomUUID(), capacity: 1 };
const race = await Promise.all(
  [1, 2].map(() => request(issue(tiny, "Visitor"), "registrations", {}, null)),
);
assert.deepEqual(race.sort(), [201, 409]);
checks++;
await request(
  issue({ ...s, eventId: randomUUID(), published: false }, "Visitor"),
  "registrations",
  {},
  409,
);
await request("fake", "analytics", undefined, 401);
await request(visitor, "analytics", undefined, 403);
await request(admin, "internal/close", {}, 404);
const first = await request(visitor, "registrations", {}),
  second = await request(other, "registrations", {});
assert.ok(
  first.pass &&
    !JSON.stringify(await get(admin, "registrations")).includes(first.pass),
);
checks++;
// A visitor's list and count only cover their own active reservations.
const ownList = await get(visitor, "registrations");
assert.equal(ownList.count, 1);
assert.deepEqual(ownList.items.map((r) => r.id), [first.id]);
assert.equal((await get(admin, "registrations")).count, 2);
checks++;
await request(visitor, "registrations", {}, 409);
await del(other, "registrations/" + first.id, 403);
await request(visitor, "venues", { name: "Mine", capacity: 1 }, 403);
const hall = await request(admin, "venues", { name: "Hall A", capacity: 1 });
await request(admin, "venues", { name: " hall a ", capacity: 5 }, 409);
await request(admin, "venues/booths", {
  hallId: hall.id,
  label: "A-01",
  projectId: s.projects[0].id,
});
await request(
  admin,
  "venues/booths",
  { hallId: hall.id, label: "A-01", projectId: s.projects[1].id },
  409,
);
await request(
  admin,
  "venues/booths",
  { hallId: hall.id, label: "A-02", projectId: s.projects[0].id },
  409,
);
await request(visitor, "crowd/queue", { zoneId: hall.id });
await scan(first.pass, "zone-enter", hall.id, 409);
await request(
  issue({ ...s, eventId: randomUUID() }, "Staff"),
  "checkins",
  { pass: first.pass, action: "entry", scanId: randomUUID() },
  409,
);
const id = randomUUID();
await scan(first.pass, "entry", undefined, 201, id);
await scan(first.pass, "entry", undefined, 409, id);
await scan(first.pass, "entry", undefined, 409);
assert.equal(
  (await del(visitor, "registrations/" + first.id, 409)).code,
  "CHECK_OUT_FIRST",
);
await scan(first.pass, "zone-enter", hall.id);
await scan(second.pass, "entry");
await scan(second.pass, "zone-enter", hall.id, 409);
await until(async () => {
  const [x] = await get(admin, "crowd");
  return x.occupied === 1 && x.waiting === 0 && x.level === "full";
}, "crowd");
await until(async () => {
  const x = await get(admin, "analytics");
  return x.registered === 2 && x.inside === 2 && x.arrived === 2;
}, "attendance");
await scan(first.pass, "exit");
await until(
  async () => !(await get(visitor, "registrations")).items[0].inside,
  "checkout",
);
await del(visitor, "registrations/" + first.id);
await scan(first.pass, "entry", undefined, 409);
await until(
  async () => (await get(admin, "crowd"))[0].occupied === 0,
  "automatic hall exit",
);
await scan(second.pass, "exit");
await until(async () => {
  const x = await get(admin, "analytics");
  return x.registered === 1 && x.inside === 0 && x.arrived === 2;
}, "counters");
// Pending-lease reconciliation: a crash after check-in grabs the lease but never commits a visit.
// Cancellation checks check-in's holds record and clears the stale lease instead of blocking forever.
const rs = { ...s, eventId: randomUUID() };
const rVisitor = issue(rs, "Visitor"),
  rStaff = issue(rs, "Staff");
const rRes = await request(rVisitor, "registrations", {});
const crash = await fetch("http://127.0.0.1:4005/internal/entry", {
  method: "POST",
  headers: {
    authorization: "Bearer " + rStaff,
    "x-ops-internal": process.env.INTERNAL_KEY,
    "content-type": "application/json",
  },
  body: JSON.stringify({ pass: rRes.pass, leaseId: randomUUID() }),
});
assert.equal(crash.status, 201);
assert.equal((await get(rVisitor, "registrations")).items[0].inside, true);
await del(rVisitor, "registrations/" + rRes.id);
assert.equal((await get(rVisitor, "registrations")).count, 0);
assert.equal(
  (
    await request(
      rStaff,
      "checkins",
      { pass: rRes.pass, action: "entry", scanId: randomUUID() },
      409,
    )
  ).code,
  "INVALID_PASS",
);
checks++;
// Queue cleanup: leaving the event or cancelling clears the visitor's waiting spot; one queue
// and one hall membership per visitor; entering any hall consumes the queue spot.
const qs = { ...s, eventId: randomUUID() };
const qOrg = issue(qs, "Organizer"),
  qV1 = issue(qs, "Visitor"),
  qV2 = issue(qs, "Visitor"),
  qV3 = issue(qs, "Visitor"),
  qV4 = issue(qs, "Visitor"),
  qStaff = issue(qs, "Staff");
const qHall = await request(qOrg, "venues", { name: "Queue Hall", capacity: 4 });
const qHall2 = await request(qOrg, "venues", { name: "Second Hall", capacity: 4 });
const q1 = await request(qV1, "registrations", {});
await request(qV1, "crowd/queue", { zoneId: qHall.id });
await request(qStaff, "checkins", { pass: q1.pass, action: "entry", scanId: randomUUID() });
await request(qStaff, "checkins", { pass: q1.pass, action: "exit", scanId: randomUUID() });
await until(
  async () =>
    (await get(qOrg, "crowd")).find((z) => z.id === qHall.id).waiting === 0,
  "queue cleared on event exit",
);
const q2 = await request(qV2, "registrations", {});
await request(qV2, "crowd/queue", { zoneId: qHall.id });
await del(qV2, "registrations/" + q2.id);
await until(
  async () =>
    (await get(qOrg, "crowd")).find((z) => z.id === qHall.id).waiting === 0,
  "queue cleared on cancel",
);
const q3 = await request(qV3, "registrations", {});
await request(qStaff, "checkins", { pass: q3.pass, action: "entry", scanId: randomUUID() });
await request(qStaff, "checkins", { pass: q3.pass, action: "zone-enter", zoneId: qHall2.id, scanId: randomUUID() });
await until(
  async () =>
    (await get(qOrg, "crowd")).find((z) => z.id === qHall2.id).occupied === 1,
  "q3 occupied second hall",
);
assert.equal((await request(qV3, "crowd/queue", { zoneId: qHall.id }, 409)).code, "ALREADY_IN_HALL");
await request(qStaff, "checkins", { pass: q3.pass, action: "exit", scanId: randomUUID() });
await until(
  async () =>
    (await get(qOrg, "crowd")).find((z) => z.id === qHall2.id).occupied === 0,
  "q3 left second hall",
);
await request(qV3, "crowd/queue", { zoneId: qHall.id });
assert.equal((await request(qV3, "crowd/queue", { zoneId: qHall2.id }, 409)).code, "ALREADY_QUEUED");
await request(qStaff, "checkins", { pass: q3.pass, action: "entry", scanId: randomUUID() });
await request(qStaff, "checkins", { pass: q3.pass, action: "zone-enter", zoneId: qHall2.id, scanId: randomUUID() });
await until(
  async () =>
    (await get(qOrg, "crowd")).find((z) => z.id === qHall.id).waiting === 0,
  "queue cleared on any zone entry",
);
await request(qStaff, "checkins", { pass: q3.pass, action: "exit", scanId: randomUUID() });
// Concurrent duplicate queue joins: one wins, the other gets ALREADY_QUEUED.
const joinRace = await Promise.all(
  [1, 2].map(async () => {
    const res = await fetch(base + "crowd/queue", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + qV4,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ zoneId: qHall.id }),
    });
    return { status: res.status, body: await res.json() };
  }),
);
assert.deepEqual(joinRace.map((r) => r.status).sort(), [201, 409]);
assert.equal(joinRace.find((r) => r.status === 409).body.code, "ALREADY_QUEUED");
await del(qV4, "crowd/queue");
await del(qOrg, "venues/" + qHall2.id);
await del(qOrg, "venues/" + qHall.id);
checks++;
const assign = (projectId) =>
  request(admin, "judging/assignments", { projectId, judgeId: s.judgeIds[0] });
const a = await assign(s.projects[0].id),
  b = await assign(s.projects[1].id);
const score = { assignmentId: a.id, scores: [9, 8, 8, 9] };
await request(
  judge,
  "judging/evaluations",
  { ...score, scores: [9, 8, 9, 99] },
  400,
);
await request(
  issue(s, "Judge", s.judgeIds[1]),
  "judging/evaluations",
  score,
  403,
);
await request(judge, "judging/evaluations", score);
await request(judge, "judging/evaluations", score, 409);
await request(admin, "awards/publish", { approved: true }, 409);
await request(visitor, "awards", undefined, 403);
await request(judge, "judging/evaluations", { ...score, assignmentId: b.id });
await until(
  async () => (await get(admin, "awards")).items.length === 2,
  "provisional ranks",
);
await request(admin, "awards/publish", { approved: false }, 400);
await request(admin, "awards/publish", { approved: true });
await request(admin, "awards/publish", { approved: true }, 409);
await request(
  admin,
  "judging/assignments",
  { judgeId: s.judgeIds[1], projectId: s.projects[2].id },
  409,
);
assert.deepEqual(
  (await get(visitor, "awards")).items.map((r) => [r.rank, r.score]),
  [
    [1, 84],
    [1, 84],
  ],
);
checks++;
// Concurrent publication: one organizer wins, the loser gets ALREADY_PUBLISHED (not ALREADY_EXISTS).
const ps = { ...s, eventId: randomUUID() };
const pOrg = issue(ps, "Organizer"),
  pJudge = issue(ps, "Judge", ps.judgeIds[0]),
  pVisitor = issue(ps, "Visitor");
const pAssign = await request(pOrg, "judging/assignments", {
  projectId: ps.projects[0].id,
  judgeId: ps.judgeIds[0],
});
await request(pJudge, "judging/evaluations", { assignmentId: pAssign.id, scores: [9, 8, 8, 9] });
const publishRace = await Promise.all(
  [1, 2].map(async () => {
    const res = await fetch(base + "awards/publish", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + pOrg,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ approved: true }),
    });
    return { status: res.status, body: await res.json() };
  }),
);
assert.deepEqual(publishRace.map((r) => r.status).sort(), [201, 409]);
assert.equal(publishRace.find((r) => r.status === 409).body.code, "ALREADY_PUBLISHED");
const pBoard = await get(pVisitor, "awards");
assert.equal(pBoard.published, true);
assert.deepEqual(pBoard.items.map((r) => [r.rank, r.score]), [[1, 84]]);
checks++;
// Publication retry after an interruption between judging close and awards creation:
// close is idempotent, judging stays frozen (no resubmission, no new assignments), publish succeeds.
const es = { ...s, eventId: randomUUID() };
const eOrg = issue(es, "Organizer"),
  eJudge = issue(es, "Judge", es.judgeIds[0]);
const eAssign = await request(eOrg, "judging/assignments", {
  projectId: es.projects[0].id,
  judgeId: es.judgeIds[0],
});
await request(eJudge, "judging/evaluations", { assignmentId: eAssign.id, scores: [7, 7, 7, 7] });
const closeRes = await fetch("http://127.0.0.1:4011/internal/close", {
  method: "POST",
  headers: {
    authorization: "Bearer " + eOrg,
    "x-ops-internal": process.env.INTERNAL_KEY,
    "content-type": "application/json",
  },
  body: "{}",
});
assert.equal(closeRes.status, 201);
assert.equal(
  (
    await request(
      eJudge,
      "judging/evaluations",
      { assignmentId: eAssign.id, scores: [8, 8, 8, 8] },
      409,
    )
  ).code,
  "JUDGING_CLOSED",
);
assert.equal(
  (
    await request(
      eOrg,
      "judging/assignments",
      { projectId: es.projects[1].id, judgeId: es.judgeIds[0] },
      409,
    )
  ).code,
  "JUDGING_CLOSED",
);
const retry = await request(eOrg, "awards/publish", { approved: true });
assert.equal(retry.published, true);
assert.deepEqual(retry.items.map((r) => [r.rank, r.score]), [[1, 70]]);
checks++;
// An event without any assignment cannot be published (completing assignments is required).
const zs = { ...s, eventId: randomUUID() };
assert.equal(
  (await request(issue(zs, "Organizer"), "awards/publish", { approved: true }, 409)).code,
  "EVALUATIONS_PENDING",
);
checks++;
await until(
  async () => (await get(admin, "analytics")).evaluations === 2,
  "evaluations",
);
await until(
  async () =>
    (await get(visitor, "notifications")).some(
      (n) => n.kind === "awards.published",
    ),
  "notification",
);
const notes = await get(visitor, "notifications");
const personal = notes.find((n) => n.kind === "registration.confirmed");
assert.equal(
  notes.filter((n) => n.kind === "registration.confirmed").length,
  1,
);
checks++;
await request(
  other,
  "notifications/" + personal.id + "/read",
  {},
  403,
  "PATCH",
);
await request(
  visitor,
  "notifications/" + personal.id + "/read",
  {},
  200,
  "PATCH",
);
assert.ok(
  (await get(visitor, "notifications")).find((n) => n.id === personal.id).read,
);
checks++;
for (const port of [4005, 4006, 4007, 4008, 4011, 4012, 4013, 4014]) {
  const base = "http://127.0.0.1:" + port;
  assert.equal((await fetch(base + "/health")).status, 200);
  checks++;
  const spec = await (await fetch(base + "/docs-json")).json();
  assert.ok(
    Object.keys(spec.paths).length > 1 &&
      !Object.keys(spec.paths).some((p) => p.startsWith("/internal/")),
  );
  checks++;
}
console.log(
  "PASS — " + checks + " integration checks with isolated synthetic event IDs.",
);
