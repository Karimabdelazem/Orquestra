import { startService } from "../../../packages/transport/src/app";
import { ConnectBus } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { Api, HallUsageApi, Crowd, receive } from "./feature";
export const start = (bus?: ConnectBus) =>
  startService(
    "crowd",
    Db,
    [Api, HallUsageApi],
    [Crowd],
    {
      consume: (db) => (m) => receive(db, m),
    },
    bus,
  );
if (require.main === module) void start();
