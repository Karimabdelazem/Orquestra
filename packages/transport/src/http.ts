import {
  ArgumentsHost,
  CanActivate,
  Catch,
  createParamDecorator,
  ExecutionContext,
  ExceptionFilter,
  ForbiddenException,
  HttpException,
  Injectable,
  UnauthorizedException,
  ServiceUnavailableException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { isUUID } from "class-validator";
import { verify } from "jsonwebtoken";
import type { Request, Response } from "express";
import { Actor, ports, Role, Route, Scope } from "../../shared-contracts/src";
export function required(key: string) {
  const v = process.env[key];
  if (!v) throw Error("Missing " + key);
  return v;
}
export function authenticate(token: string): Actor {
  try {
    const a = verify(token, required("JWT_SECRET"), {
      algorithms: ["HS256"],
      issuer: "orquestra-local",
      audience: "orquestra-ops",
    }) as Actor & { exp: number };
    if (
      !a.exp ||
      !isUUID(a.sub) ||
      !isUUID(a.organizationId) ||
      !isUUID(a.eventId) ||
      ![
        "Visitor",
        "Staff",
        "Judge",
        "Organizer",
        "Admin",
        "Exhibitor",
      ].includes(a.role) ||
      !Array.isArray(a.projects) ||
      !Array.isArray(a.judgeIds)
    )
      throw Error();
    return a;
  } catch {
    throw new UnauthorizedException("INVALID_SESSION");
  }
}
export function scope(a: Scope) {
  return { organizationId: a.organizationId, eventId: a.eventId };
}
export function allow(a: Actor, ...roles: Role[]) {
  if (!roles.includes(a.role)) throw new ForbiddenException("ROLE_FORBIDDEN");
}
export function organizer(a: Actor) {
  allow(a, "Organizer", "Admin");
}
export function check(value: unknown, code: string): asserts value {
  if (!value) throw new ConflictException(code);
}
export function valid(value: unknown, code: string): asserts value {
  if (!value) throw new BadRequestException(code);
}
export const User = createParamDecorator(
  (_: unknown, c: ExecutionContext) => c.switchToHttp().getRequest().actor,
);
export const Bearer = createParamDecorator(
  (_: unknown, c: ExecutionContext) =>
    c.switchToHttp().getRequest().headers.authorization,
);
@Injectable()
export class Guard implements CanActivate {
  canActivate(c: ExecutionContext) {
    const req = c.switchToHttp().getRequest<Request & { actor: Actor }>();
    if (req.path === "/health") return true;
    if (
      req.path.startsWith("/internal/") &&
      req.headers["x-ops-internal"] !== required("INTERNAL_KEY")
    )
      throw new ForbiddenException("INTERNAL_ONLY");
    const auth = req.headers.authorization;
    if (!auth?.startsWith("Bearer "))
      throw new UnauthorizedException("TOKEN_REQUIRED");
    req.actor = authenticate(auth.slice(7));
    return true;
  }
}
@Catch()
export class Errors implements ExceptionFilter {
  catch(e: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500,
      code = "INTERNAL_ERROR";
    if (e instanceof HttpException) {
      status = e.getStatus();
      code = /^[A-Z][A-Z_]+$/.test(e.message)
        ? e.message
        : status === 400
          ? "INVALID_INPUT"
          : status === 404
            ? "NOT_FOUND"
            : "REQUEST_FAILED";
    } else if ((e as { code?: string })?.code === "P2002") {
      status = 409;
      code = "ALREADY_EXISTS";
    } else if ((e as { code?: string })?.code === "P2025") {
      status = 404;
      code = "NOT_FOUND";
    } else if ((e as { code?: string })?.code === "P2034") {
      status = 409;
      code = "RETRY_CONFLICT";
    } else
      console.error(
        "Unexpected service error",
        e instanceof Error ? e.name : "unknown",
      );
    res
      .status(status)
      .json({ code, message: code.replaceAll("_", " ").toLowerCase() });
  }
}
export async function call<T>(
  route: Route,
  path: string,
  authorization: string,
  body?: unknown,
): Promise<T> {
  try {
    const r = await fetch("http://127.0.0.1:" + ports[route] + path, {
      method: body ? "POST" : "GET",
      headers: {
        authorization,
        "x-ops-internal": required("INTERNAL_KEY"),
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
      redirect: "error",
    });
    const data = await r.json();
    if (!r.ok) throw new HttpException(data.code || "UPSTREAM_ERROR", r.status);
    return data as T;
  } catch (e) {
    if (e instanceof HttpException) throw e;
    throw new ServiceUnavailableException("DEPENDENCY_UNAVAILABLE");
  }
}
