import { startService } from "../../../packages/transport/src/app";
import { ConnectBus } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { Api, History, receive } from "./feature";

export const start = (bus?: ConnectBus) =>
  startService("audit", Db, [Api], [History], {
    consume: db => message => receive(db, message),
    invalidateOnConsume: false,
  }, bus);
if (require.main === module) void start();
