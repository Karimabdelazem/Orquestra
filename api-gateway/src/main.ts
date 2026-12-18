import { IdentityGateway } from "./identity";
import "reflect-metadata";
import {
  All,
  Controller,
  Get,
  Module,
  Post,
  Req,
  Res,
  ForbiddenException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { Request, Response } from "express";
import { Server } from "socket.io";
import { ports, Route, Scope } from "../../packages/shared-contracts/src";
import {
  authenticate,
  Errors,
  required,
} from "../../packages/transport/src/http";
const room = (s: Scope) => s.organizationId + ":" + s.eventId;
let io: Server;
const hallActivity = new Map<string, { readers: number; editing: boolean }>();
function guardHallChange(actor: Scope, path: string, method: string) {
  const edit = /^(PATCH|DELETE)$/.test(method) && /^venues\/[^/]+$/.test(path);
  const use =
    method !== "GET" &&
    (path === "checkins" ||
      path === "crowd/queue" ||
      path === "venues" ||
      path.startsWith("venues/booths"));
  if (!edit && !use) return () => {};
  const key = room(actor);
  const state = hallActivity.get(key) ?? { readers: 0, editing: false };
  if (state.editing || (edit && state.readers > 0))
    throw new ConflictException("HALL_OPERATION_BUSY");
  if (edit) state.editing = true;
  else state.readers++;
  hallActivity.set(key, state);
  return () => {
    if (edit) state.editing = false;
    else state.readers--;
    if (!state.editing && !state.readers) hallActivity.delete(key);
  };
}
@Controller()
class Gateway {
  @Get("health") health() {
    return { gateway: "ok", routes: Object.keys(ports) };
  }
  @Post("internal/change") change(@Req() req: Request) {
    if (req.headers["x-ops-internal"] !== required("INTERNAL_KEY"))
      throw new ForbiddenException("INTERNAL_ONLY");
    io.to(room(req.body)).emit("changed");
    return { ok: true };
  }
  @Get("api/v1/local-session") local(
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (
      !process.env.ORQ_DEMO_KEY ||
      !process.env.ORQ_DEMO_DATA ||
      req.headers.origin !== "http://localhost:3000" ||
      req.headers.authorization !== "Bearer " + process.env.ORQ_DEMO_KEY
    )
      throw new ForbiddenException("DEMO_LINK_REQUIRED");
    return res
      .set("Cache-Control", "no-store")
      .json(JSON.parse(process.env.ORQ_DEMO_DATA));
  }
  @All("api/v1/*path")
  async route(@Req() req: Request, @Res() res: Response) {
    const path = req.originalUrl.slice("/api/v1/".length).split("?")[0];
    const [name] = path.split("/");
    if (
      !Object.hasOwn(ports, name) ||
      !/^[-a-zA-Z0-9]+(\/[-a-zA-Z0-9]+)*$/.test(path) ||
      !["GET", "POST", "DELETE", "PATCH"].includes(req.method)
    )
      throw new NotFoundException("UNKNOWN_ROUTE");
    const auth = req.headers.authorization || "";
    const actor = authenticate(auth.startsWith("Bearer ") ? auth.slice(7) : "");
    const query = new URL(req.originalUrl, "http://localhost").search;
    const releaseHall = guardHallChange(actor, path, req.method);
    try {
      const upstream = await fetch(
        "http://127.0.0.1:" + ports[name as Route] + "/" + path + query,
        {
          method: req.method,
          headers: { authorization: auth, "content-type": "application/json" },
          body:
            req.method === "GET" ? undefined : JSON.stringify(req.body ?? {}),
          signal: AbortSignal.timeout(10000),
          redirect: "error",
        },
      );
      const data = await upstream.text();
      if (upstream.ok && req.method !== "GET")
        io.to(room(actor)).emit("changed");
      res
        .status(upstream.status)
        .set({
          "Cache-Control": "no-store",
          "Content-Type": "application/json",
        })
        .send(data);
    } catch {
      throw new ServiceUnavailableException("SERVICE_UNAVAILABLE");
    } finally {
      releaseHall();
    }
  }
}
@Module({ controllers: [IdentityGateway, Gateway] })
class App {}
export async function gateway() {
  const app = await NestFactory.create(App, {
    logger: ["error", "warn"],
    abortOnError: false,
  });
  const origin = "http://localhost:3000";
  app.enableCors({ origin, allowedHeaders: ["Content-Type", "Authorization"] });
  app.useGlobalFilters(new Errors());
  io = new Server(app.getHttpServer(), { cors: { origin }, serveClient: true });
  io.use((socket, next) => {
    try {
      const a = authenticate(socket.handshake.auth.token);
      socket.data.room = room(a);
      socket.data.exp = (a as typeof a & { exp: number }).exp;
      next();
    } catch {
      next(new Error("Unauthorized"));
    }
  });
  io.on("connection", (socket) => {
    socket.join(socket.data.room);
    const timeout = setTimeout(
      () => socket.disconnect(true),
      Math.max(0, socket.data.exp * 1000 - Date.now()),
    );
    socket.on("disconnect", () => clearTimeout(timeout));
  });
  await app.listen(4000, "127.0.0.1");
  return async () => {
    io.close();
    await app.close();
  };
}
if (require.main === module) void gateway();
