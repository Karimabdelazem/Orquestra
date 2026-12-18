import "reflect-metadata";
import { Body, Controller, Delete, Get, Headers, Module, Param, Patch, Post, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ApiBearerAuth, DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Db, Identity, Organizations, AssignDto, NameDto, RoleDto, JoinDto } from "./organizations.cjs";
@Controller()
@ApiBearerAuth()
class Api {
  constructor(private readonly identity: Identity, private readonly organizations: Organizations) {}
  @Get("health") health() { return {service:"organizations",status:"ok"}; }
  @Get("organizations") async list(@Headers("authorization") token?:string) { return this.organizations.list(await this.identity.actor(token)); }
  @Post("organizations") async create(@Body() dto:NameDto,@Headers("authorization") token?:string) { return this.organizations.create(await this.identity.actor(token),dto); }
  @Post("organizations/join") async join(@Body() dto:JoinDto,@Headers("authorization") token?:string) { return this.organizations.join(await this.identity.actor(token),dto); }
  @Get("organizations/:orgId/operations-access") async access(@Param("orgId") orgId:string,@Headers("authorization") token?:string){return this.organizations.operationsAccess(await this.identity.actor(token),orgId);}
  @Get("organizations/:orgId") async details(@Param("orgId") orgId:string,@Headers("authorization") token?:string) {return this.organizations.details(await this.identity.actor(token),orgId);}
  @Patch("organizations/:orgId") async rename(@Param("orgId") orgId:string,@Body() dto:NameDto,@Headers("authorization") token?:string){return this.organizations.rename(await this.identity.actor(token),orgId,dto);}
  @Post("organizations/:orgId/invitations") async invite(@Param("orgId") orgId:string,@Body() dto:RoleDto,@Headers("authorization") token?:string){return this.organizations.invite(await this.identity.actor(token),orgId,dto);}
  @Delete("organizations/:orgId/invitations/:inviteId") async revoke(@Param("orgId") orgId:string,@Param("inviteId") inviteId:string,@Headers("authorization") token?:string){return this.organizations.revoke(await this.identity.actor(token),orgId,inviteId);}
  @Post("organizations/:orgId/members") async assign(@Param("orgId") orgId:string,@Body() dto:AssignDto,@Headers("authorization") token?:string){
    const actor=await this.identity.actor(token);
    const target=await this.identity.target(token,dto.accountId);
    return this.organizations.assign(actor,orgId,target,dto);
  }
  @Patch("organizations/:orgId/members/:memberId") async role(@Param("orgId") orgId:string,@Param("memberId") memberId:string,@Body() dto:RoleDto,@Headers("authorization") token?:string){return this.organizations.changeRole(await this.identity.actor(token),orgId,memberId,dto);}
  @Delete("organizations/:orgId/members/:memberId") async remove(@Param("orgId") orgId:string,@Param("memberId") memberId:string,@Headers("authorization") token?:string){return this.organizations.remove(await this.identity.actor(token),orgId,memberId);}
}
@Module({controllers:[Api],providers:[Db,Identity,Organizations]})
class App {}
export async function start() {
  const app=await NestFactory.create(App,{logger:["error","warn"],abortOnError:false,cors:false});
  app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,validationError:{target:false,value:false}}));
  app.use((_req: unknown,res: {setHeader:(k:string,v:string)=>void},next:()=>void)=>{res.setHeader("Cache-Control","no-store");next();});
  SwaggerModule.setup("docs",app,SwaggerModule.createDocument(app,new DocumentBuilder().setTitle("Orquestra / Organizations").setVersion("1").addBearerAuth().build()));
  app.enableShutdownHooks();
  await app.get(Db).$connect();
  await app.listen(4002,"127.0.0.1");
  return app;
}
if (require.main===module) start().then(()=>console.log("Organizations ready: http://127.0.0.1:4002/docs")).catch(()=>{console.error("Organizations failed to start. Check migration and port 4002.");process.exitCode=1;});
