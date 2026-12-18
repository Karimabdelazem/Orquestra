import "reflect-metadata";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Test } from "@nestjs/testing";
import { fixture, issue } from "./fixtures.mjs";
import {
  Guard,
  Errors,
} from "../dist/neon-registration/packages/transport/src/http.js";
import { Db } from "../dist/neon-registration/services/registration-service/src/db.js";
import {
  Api,
  Reservations,
} from "../dist/neon-registration/services/registration-service/src/feature.js";

export async function smoke(url) {
  const db = new Db({ datasourceUrl: url, log: [] });
  const { scope, actors } = fixture();
  const visitor = actors.find((a) => a.role === "Visitor");
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.PASS_SECRET = randomBytes(32).toString("hex");
  const authorization = "Bearer " + issue(scope, visitor.role, visitor.sub);
  const rollback = new Error("Roll back the isolated test");
  const where = {
    eventId: scope.eventId,
    organizationId: scope.organizationId,
  };
  const events = {
    payload: { path: ["data", "eventId"], equals: scope.eventId },
  };
  // Keep all HTTP calls in the same transaction. No consumer can see these outbox events.
  let current;
  const scopedDb = {
    get reservation() {
      return current.reservation;
    },
    $transaction(op) {
      return typeof op === "function" ? op(current) : Promise.all(op);
    },
  };
  const module = await Test.createTestingModule({
    controllers: [Api],
    providers: [Reservations, { provide: Db, useValue: scopedDb }],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  app.useGlobalGuards(new Guard());
  app.useGlobalFilters(new Errors());
  try {
    await app.listen(0, "127.0.0.1");
    const base = (await app.getUrl()) + "/registrations";
    const request = async (method, path = "", auth = true) => {
      const res = await fetch(base + path, {
        method,
        headers: auth ? { authorization } : {},
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
      return { status: res.status, body: await res.json() };
    };
    assert.equal((await request("GET", "", false)).status, 401);
    try {
      await db.$transaction(
        async (tx) => {
          current = tx;
          const first = await request("POST");
          assert.equal(first.status, 201);
          assert.match(first.body.pass, /^[A-Za-z0-9_-]{43}$/);
          const duplicate = await request("POST");
          assert.equal(duplicate.status, 409);
          assert.equal(duplicate.body.code, "ALREADY_REGISTERED");
          const listing = await request("GET");
          assert.equal(listing.status, 200);
          assert.equal(listing.body.items[0].id, first.body.id);
          assert.equal(
            (await request("DELETE", "/" + first.body.id)).status,
            200,
          );
          assert.equal((await request("GET")).body.count, 0);
          assert.equal(await tx.outbox.count({ where: events }), 2);
          throw rollback;
        },
        { maxWait: 15000, timeout: 40000 },
      );
      throw Error("Missing rollback");
    } catch (e) {
      if (e !== rollback) throw e;
    }
    assert.equal(await db.reservation.count({ where }), 0);
    assert.equal(await db.outbox.count({ where: events }), 0);
  } finally {
    await app.close();
    await db.$disconnect();
  }
}
