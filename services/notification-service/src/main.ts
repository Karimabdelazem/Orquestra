import { startService } from "../../../packages/transport/src/app";
import { ConnectBus } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { Api, Notices, receive } from "./feature";
export const start = (bus?: ConnectBus) =>
  startService(
    "notifications",
    Db,
    [Api],
    [Notices],
    {
      consume: (db) => (m) => receive(db, m),
    },
    bus,
  );
if (require.main === module) void start();
