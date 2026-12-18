import { startService } from "../../../packages/transport/src/app";
import { ConnectBus, outbox } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { Api, Judging, Internal } from "./feature";
export const start = (bus?: ConnectBus) =>
  startService(
    "judging",
    Db,
    [Api, Internal],
    [Judging],
    {
      flush: (db, bus) =>
        outbox(
          () =>
            db.outbox.findMany({
              take: 50,
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            }),
          (id) => db.outbox.delete({ where: { id } }),
        )(bus),
    },
    bus,
  );
if (require.main === module) void start();
