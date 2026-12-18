import { startService } from "../../../packages/transport/src/app";
import { ConnectBus } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { Api, Venues } from "./feature";
export const start = (bus?: ConnectBus) =>
  startService("venues", Db, [Api], [Venues], {}, bus);
if (require.main === module) void start();
