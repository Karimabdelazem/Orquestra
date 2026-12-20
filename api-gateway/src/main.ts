import {ExhibitionsGateway} from "./exhibitions";
import {PlanningGateway} from "./planning";
import { attendanceChanged, attendanceTicket, installAttendanceSocket } from "./attendance-socket";
import { evaluationChanged, streamEvaluation } from "./evaluation-stream";
import { IdentityGateway } from "./identity";
import { accountSnapshot, allowedWorkspaceRoute, resolveAccountOperations, visitStatus } from "./account-operations";
import { Actor } from "../../packages/shared-contracts/src";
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
  HttpException,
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
const hallActivity = new Map<string, { readers: number; editing: boolean; scans:number; queues:number }>();
function guardHallChange(actor: Scope, path: string, method: string) {
  const edit = /^(PATCH|DELETE)$/.test(method) && /^venues\/[^/]+$/.test(path);
  const scan=method!=="GET"&&(path==="checkins"||path==="checkins/self-exit");
  const queue=method!=="GET"&&path==="crowd/queue";
  const use =
    method !== "GET" &&
    (scan ||
      path === "crowd/queue" ||
      path === "venues" ||
      path.startsWith("venues/booths"));
  if (!edit && !use) return () => {};
  const key = room(actor);
  const state = hallActivity.get(key) ?? { readers: 0, editing: false, scans:0, queues:0 };
  if (state.editing || (edit && state.readers > 0) || (scan && state.queues>0) || (queue && state.scans>0))
    throw new ConflictException("HALL_OPERATION_BUSY");
  if (edit) state.editing = true;
  else state.readers++;
  if(scan)state.scans++;
  if(queue)state.queues++;
  hallActivity.set(key, state);
  return () => {
    if (edit) state.editing = false;
    else state.readers--;
    if(scan)state.scans--;
    if(queue)state.queues--;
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
    if (["evaluation.submitted", "awards.published"].includes(req.body.topic)) evaluationChanged(req.body);
    if (["visitor.checked_in","visitor.checked_out","visitor.zone_entered","visitor.zone_exited","registration.confirmed","registration.cancelled"].includes(req.body.topic)) attendanceChanged(req.body,req.body.visitorId);
    return { ok: true };
  }
  @Get("api/v1/local-session") local(
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (
      process.env.ORQ_RELEASE==="1" ||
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
  @All("api/v1/ops-workspace/:orgId/*path")
  async accountRoute(@Req() req:Request,@Res() res:Response){
    const [orgId,...segments]=req.originalUrl.split("?")[0].slice("api/v1/ops-workspace/".length+1).split("/");
    const eventId=segments[0]==="events"?segments[1]:undefined;
    const path=(eventId?segments.slice(2):segments).join("/");
    if(!(req.method==="GET"&&(path==="snapshot"||path==="evaluation-stream"||path==="notifications/wait"))&&!(req.method==="POST"&&path==="attendance-ticket")&&!allowedWorkspaceRoute(path,req.method))
      throw new NotFoundException("UNKNOWN_ROUTE");
    if(process.env.ORQ_RELEASE==="1"&&!eventId)throw new NotFoundException("EVENT_REQUIRED");
    if(path==="audit"&&(!eventId||process.env.ORQ_AUDIT!=="1"))throw new NotFoundException("UNKNOWN_ROUTE");
    const session=await resolveAccountOperations(req.headers.authorization||"",orgId,eventId);
    if(path==="attendance-ticket")return res.set("Cache-Control","no-store").json(attendanceTicket(req.headers.authorization||"",session));
    if(path==="notifications/wait") {
      // Bind the waiting response to the *current* account and organization.
      // The Notification service owns the persisted revision.
      const abort=new AbortController();
      const close=()=>abort.abort();
      res.once("close",close);
      try {
        const query=new URL(req.originalUrl,"http://localhost").search;
        const upstream=await fetch("http://127.0.0.1:"+ports.notifications+"/notifications/wait"+query,{
          headers:{authorization:session.authorization},cache:"no-store",redirect:"error",
          signal:AbortSignal.any([abort.signal,AbortSignal.timeout(18000)]),
        });
        const data=await upstream.json();
        const next=await resolveAccountOperations(req.headers.authorization||"",orgId,eventId);
        if(next.actor.sub!==session.actor.sub||next.actor.eventId!==session.actor.eventId)throw new ForbiddenException("ROLE_FORBIDDEN");
        if(!res.destroyed)res.status(upstream.status).set("Cache-Control","no-store").json(data);
      } catch(error) {
        if(abort.signal.aborted)return;
        if(error instanceof HttpException)throw error;
        throw new ServiceUnavailableException("SERVICE_UNAVAILABLE");
      } finally {res.off("close",close);}
      return;
    }
    if(path==="evaluation-stream")return streamEvaluation(req,res,session);
    if(path==="snapshot")return res.set("Cache-Control","no-store").json(await accountSnapshot(session));
    return this.forward(req,res,session.actor,session.authorization,path);
  }
  @All("api/v1/*path")
  async route(@Req() req: Request, @Res() res: Response) {
    const path = req.originalUrl.slice("/api/v1/".length).split("?")[0];
    const [name] = path.split("/");
    if (
      !Object.hasOwn(ports, name) || name==="events" || name==="schedules" || name==="audit" ||
      !/^[-a-zA-Z0-9]+(\/[-a-zA-Z0-9]+)*$/.test(path) ||
      !["GET", "POST", "DELETE", "PATCH"].includes(req.method)
    )
      throw new NotFoundException("UNKNOWN_ROUTE");
    const auth = req.headers.authorization || "";
    const actor = authenticate(auth.startsWith("Bearer ") ? auth.slice(7) : "");
    return this.forward(req,res,actor,auth,path);
  }
  private async forward(req:Request,res:Response,actor:Actor,auth:string,path:string) {
    const [name]=path.split("/");
    const query = new URL(req.originalUrl, "http://localhost").search;
    const releaseHall = guardHallChange(actor, path, req.method);
    try {
      // Queue writes cannot race with a hall scan through the public gateway.
      if (path==="crowd/queue" && req.method==="POST" && actor.role==="Visitor") {
        const status = await visitStatus(auth);
        if(status.visit?.zoneId)throw new ConflictException("ALREADY_IN_HALL");
      }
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
      if (upstream.ok && req.method !== "GET") {
        io.to(room(actor)).emit("changed");
        if (["judging/assignments", "judging/evaluations", "awards/publish"].includes(path)) evaluationChanged(actor);
      }
      res
        .status(upstream.status)
        .set({
          "Cache-Control": "no-store",
          "Content-Type": "application/json",
        })
        .send(data);
    } catch (error) {
      if(error instanceof HttpException)throw error;
      throw new ServiceUnavailableException("SERVICE_UNAVAILABLE");
    } finally {
      releaseHall();
    }
  }
}
@Module({ controllers: [IdentityGateway, PlanningGateway, ExhibitionsGateway, Gateway] })
class App {}
export async function gateway() {
  const app = await NestFactory.create(App, {
    logger: ["error", "warn"], rawBody:true,
    abortOnError: false,
  });
  const origin = process.env.ORQ_PUBLIC_ORIGIN || "http://localhost:3000";
  app.enableCors({ origin, allowedHeaders: ["Content-Type", "Authorization"] });
  app.useGlobalFilters(new Errors());
  io = new Server(app.getHttpServer(), { cors: { origin }, serveClient: true });
  installAttendanceSocket(io,origin);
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
