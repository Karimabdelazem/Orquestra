import { startService } from "../../../packages/transport/src/app";
import { ConnectBus } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { Api, Analytics, receive } from "./feature";
export const start = (bus?: ConnectBus) =>
  startService(
    "analytics",
    Db,
    [Api],
    [Analytics],
    {
      consume: (db) => (m) => receive(db, m),
    },
    bus,
  );
if (require.main === module) void start();
