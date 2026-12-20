import "reflect-metadata";
import { Controller, Get, Module, Type, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { ports, Route, Scope, Topic } from "../../shared-contracts/src";
import { Errors, Guard, required } from "./http";
import { RequestTimingInterceptor } from "./timing";
import { Bus, ConnectBus, Handler, rabbit } from "./events";
export async function invalidate(s: Scope & {visitorId?:string}, topic?: Topic) {
  await fetch("http://127.0.0.1:4000/internal/change", {
    method: "POST",
    headers: {
      "x-ops-internal": required("INTERNAL_KEY"),
      "content-type": "application/json",
    },
    body: JSON.stringify({
      eventId: s.eventId,
      organizationId: s.organizationId,
      topic,
      visitorId: s.visitorId,
    }),
    signal: AbortSignal.timeout(800),
  }).catch(() => {});
}
export async function startService<T extends { $connect: () => Promise<void> }>(
  route: Route,
  db: Type<T>,
  controllers: Type[],
  providers: Type[],
  options: {
    flush?: (db: T, bus: Bus) => Promise<void>;
    consume?: (db: T) => Handler;
    invalidateOnConsume?: boolean;
  },
  connect: ConnectBus = rabbit,
) {
  @Controller()
  class Health {
    @Get("health") health() {
      return { service: route, status: "ok" };
    }
  }
  @Module({
    controllers: [Health, ...controllers],
    providers: [db, ...providers],
  })
  class App {}
  const app = await NestFactory.create(App, {
    logger: ["error", "warn"],
    abortOnError: false,
  });
  app.useGlobalInterceptors(new RequestTimingInterceptor());
  app.useGlobalGuards(new Guard());
  app.useGlobalFilters(new Errors());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: { target: false, value: false },
    }),
  );
  const spec = new DocumentBuilder()
    .setTitle("Orquestra / " + route)
    .setVersion("1")
    .addBearerAuth()
    .addSecurityRequirements("bearer")
    .build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, spec));
  const database = app.get(db);
  await database.$connect();
  const handle = options.consume?.(database);
  const bus =
    options.flush || handle
      ? await connect(
          route,
          handle
            ? async (m) => {
                await handle(m);
                if (options.invalidateOnConsume !== false) await invalidate(m.data, m.type);
              }
            : undefined,
        )
      : undefined;
  let sending = false;
  const timer =
    options.flush && bus
      ? setInterval(async () => {
          if (sending) return;
          sending = true;
          try {
            await options.flush!(database, bus);
          } catch {
            console.error(route, "outbox pending, will retry");
          } finally {
            sending = false;
          }
        }, 400)
      : undefined;
  await app.listen(ports[route], "127.0.0.1");
  return async () => {
    clearInterval(timer);
    await bus?.close();
    await app.close();
  };
}
