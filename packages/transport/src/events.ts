import { randomUUID } from "node:crypto";
import { connect } from "amqplib";
import { isUUID } from "class-validator";
import {
  Message,
  Payload,
  producers,
  Route,
  subscriptions,
  Topic,
} from "../../shared-contracts/src";
import { required } from "./http";
export function message(type: Topic, data: Payload) {
  const id = randomUUID();
  const payload: Message = {
    messageId: id,
    type,
    version: 1,
    occurredAt: new Date().toISOString(),
    producer: producers[type],
    data,
  };
  return { id, payload };
}
export type Handler = (m: Message) => Promise<void>;
export interface Bus {
  publish: Handler;
  close: () => Promise<void>;
}
export type ConnectBus = (route: Route, consume?: Handler) => Promise<Bus>;
export function parse(text: string, route: Route) {
  const m = JSON.parse(text) as Message;
  if (
    !subscriptions[route]?.includes(m.type) ||
    m.version !== 1 ||
    !isUUID(m.messageId) ||
    producers[m.type] !== m.producer ||
    !isUUID(m.data?.eventId) ||
    !isUUID(m.data?.organizationId) ||
    !Number.isFinite(Date.parse(m.occurredAt))
  )
    throw Error("Invalid event");
  const d = m.data;
  if (
    (m.type.startsWith("visitor.") || m.type.startsWith("registration.")) &&
    (!isUUID(d.registrationId) || !isUUID(d.visitorId))
  )
    throw Error("Invalid registration");
  if (
    m.type.startsWith("visitor.") &&
    (!isUUID(d.scanId) ||
      !Number.isInteger(d.revision) ||
      Number(d.revision) < 1)
  )
    throw Error("Invalid scan");
  if (m.type.startsWith("visitor.zone_") && !isUUID(d.zoneId))
    throw Error("Invalid zone");
  if (m.type === "visitor.checked_out" && !isUUID(d.leaseId))
    throw Error("Invalid exit");
  if (
    m.type === "evaluation.submitted" &&
    (!isUUID(d.evaluationId) ||
      !isUUID(d.projectId) ||
      !Number.isInteger(d.total) ||
      Number(d.total) < 0 ||
      Number(d.total) > 100)
  )
    throw Error("Invalid score");
  return m;
}
const exchange = "orquestra.v1";
export const rabbit: ConnectBus = async (route, consume) => {
  const conn = await connect(required("AMQP_URL"));
  const ch = await conn.createConfirmChannel();
  let closing = false;
  conn.on("error", () => console.error("Broker unavailable"));
  conn.on("close", () => {
    if (!closing) {
      console.error("Broker disconnected. Restart to replay pending events.");
      process.exit(1);
    }
  });
  ch.on("error", () => {
    if (!closing) process.exit(1);
  });
  await ch.assertExchange(exchange, "topic", { durable: true });
  for (const [name, topics] of Object.entries(subscriptions)) {
    const q = exchange + "." + name;
    await ch.assertQueue(q + ".dead", { durable: true });
    await ch.assertQueue(q, {
      durable: true,
      arguments: {
        "x-dead-letter-exchange": "",
        "x-dead-letter-routing-key": q + ".dead",
      },
    });
    for (const key of topics) await ch.bindQueue(q, exchange, key);
  }
  const send = (ex: string, key: string, body: Buffer, retry: number) =>
    new Promise<void>((resolve, reject) =>
      ch.publish(
        ex,
        key,
        body,
        {
          persistent: true,
          contentType: "application/json",
          headers: { retry },
        },
        (err) => (err ? reject(err) : resolve()),
      ),
    );
  if (consume) {
    const q = exchange + "." + route;
    await ch.prefetch(1);
    await ch.consume(q, async (delivery) => {
      if (!delivery) return;
      try {
        await consume(parse(delivery.content.toString(), route));
        ch.ack(delivery);
      } catch {
        const retry = Number(delivery.properties.headers?.retry ?? 0);
        if (retry >= 3) {
          ch.nack(delivery, false, false);
          return;
        }
        try {
          await new Promise((r) => setTimeout(r, 200 * (retry + 1)));
          await send("", q, delivery.content, retry + 1);
          ch.ack(delivery);
        } catch {
          ch.nack(delivery, false, true);
        }
      }
    });
  }
  return {
    publish: (m) => send(exchange, m.type, Buffer.from(JSON.stringify(m)), 0),
    close: async () => {
      closing = true;
      await conn.close();
    },
  };
};
export function outbox(
  read: () => Promise<{ id: string; payload: unknown }[]>,
  remove: (id: string) => Promise<unknown>,
) {
  return async (bus: Bus) => {
    for (const row of await read()) {
      await bus.publish(row.payload as Message);
      await remove(row.id);
    }
  };
}
