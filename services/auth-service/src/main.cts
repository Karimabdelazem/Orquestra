import "reflect-metadata";
import { Body, Controller, Delete, Get, Headers, HttpCode, Module, Param, Patch, Post, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ApiBearerAuth, DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Auth, AdminUpdateDto, Db, LoginDto, ProfileDto, RefreshDto, RegisterDto } from "./auth.cjs";

@Controller()
class Api {
  constructor(private readonly auth: Auth) {}
  @Get("health") health() { return { service: "auth", status: "ok" }; }
  @Post("auth/register") register(@Body() dto: RegisterDto) { return this.auth.register(dto); }
  @Post("auth/login") @HttpCode(200) login(@Body() dto: LoginDto) { return this.auth.login(dto); }
  @Post("auth/refresh") @HttpCode(200) refresh(@Body() dto: RefreshDto) { return this.auth.refresh(dto.refreshToken); }
  @Get("users/me") @ApiBearerAuth() async me(@Headers("authorization") header?: string) {
    return (await this.auth.session(header)).account;
  }
  @Patch("users/me") @ApiBearerAuth() update(@Body() dto: ProfileDto, @Headers("authorization") header?: string) { return this.auth.updateProfile(header, dto); }
  @Get("admin/users") @ApiBearerAuth() listUsers(@Headers("authorization") h?:string){return this.auth.listUsers(h);}
  @Get("admin/users/:id") @ApiBearerAuth() findUser(@Param("id") id:string,@Headers("authorization") h?:string){return this.auth.findUser(h,id);}
  @Post("admin/users") @ApiBearerAuth() createUser(@Body() dto:RegisterDto,@Headers("authorization") h?:string){return this.auth.createUser(h,dto);}
  @Patch("admin/users/:id") @ApiBearerAuth() editUser(@Param("id") id:string,@Body() dto:AdminUpdateDto,@Headers("authorization") h?:string){return this.auth.editUser(h,id,dto);}
  @Delete("admin/users/:id") @ApiBearerAuth() deleteUser(@Param("id") id:string,@Headers("authorization") h?:string){return this.auth.deleteUser(h,id);}
  @Post("auth/logout") @HttpCode(200) @ApiBearerAuth() logout(@Headers("authorization") header?: string) {
    return this.auth.logout(header);
  }
}
@Module({ controllers: [Api], providers: [Db, Auth] })
class App {}
export async function start() {
  const app = await NestFactory.create(App, { logger: ["error", "warn"], abortOnError: false, cors: false });
  // Bound expensive password requests in this loopback-only development instance.
  let active = 0;
  let count = 0;
  let since = Date.now();
  app.use((req: any, res: any, next: () => void) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST" || !["/auth/login", "/auth/register", "/auth/refresh"].includes(req.path)) return next();
    if (Date.now() - since >= 60000) { count = 0; since = Date.now(); }
    if (active >= 4 || count >= 60) return res.status(429).json({ statusCode: 429, message: "TRY_AGAIN_LATER" });
    active++; count++;
    let released = false;
    const release = () => { if (!released) { released = true; active--; } };
    res.once("finish", release); res.once("close", release);
    next();
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, validationError: { target: false, value: false } }));
  const spec = new DocumentBuilder().setTitle("Orquestra / Auth").setVersion("1").addBearerAuth().build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, spec));
  app.enableShutdownHooks();
  await app.get(Db).$connect();
  await app.listen(4001, "127.0.0.1");
  return app;
}
if (require.main === module) start().then(() => console.log("Auth ready: http://127.0.0.1:4001/docs")).catch(() => {
  console.error("Auth failed to start. Check AUTH_URL, migrations, Node version and port 4001.");
  process.exitCode = 1;
});
