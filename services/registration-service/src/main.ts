import { startService } from "../../../packages/transport/src/app";
import { ConnectBus, outbox } from "../../../packages/transport/src/events";
import { Db } from "./db";
import { Api, Reservations, Internal, receive } from "./feature";
export const start = (bus?: ConnectBus) =>
  startService(
    "registrations",
    Db,
    [Api, Internal],
    [Reservations],
    {
      consume: (db) => (m) => receive(db, m),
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
