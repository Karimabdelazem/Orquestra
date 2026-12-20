import { subscriptions } from "../dist/packages/shared-contracts/src/index.js";
import { parse } from "../dist/packages/transport/src/events.js";
const handlers = new Map();
export const localBus = async (route, consume) => {
  if (consume) handlers.set(route, consume);
  return {
    close: async () => {
      handlers.delete(route);
    },
    publish: async (m) => {
      for (const [name, topics] of Object.entries(subscriptions)) {
        if (!topics.includes(m.type)) continue;
        const handle = handlers.get(name);
        if (!handle && name==="recommendations" && process.env.ORQ_EXHIBITIONS!=="1") continue;
        if (!handle && name==="audit" && process.env.ORQ_AUDIT!=="1") continue;
        if (!handle) throw Error("Consumer unavailable");
        const event = parse(JSON.stringify(m), name);
        await handle(event);
        if (process.env.DUPLICATE_TEST === "1") await handle(event);
      }
    },
  };
};
