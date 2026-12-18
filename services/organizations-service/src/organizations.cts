import { Injectable, BadRequestException, UnauthorizedException, ForbiddenException, NotFoundException, ConflictException, ServiceUnavailableException } from "@nestjs/common";
import { PrismaClient, Prisma } from "@orq-db/organizations";
import { randomBytes, createHash } from "node:crypto";
import { IsIn, IsString, Length, Matches } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

const roles = ["Organizer", "Staff", "Judge", "Exhibitor", "Visitor"] as const;
type MemberRole = typeof roles[number];
type Actor = { id: string; name: string; platformRole:"Admin"|"Visitor" };
type Transaction = Prisma.TransactionClient;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const publicInvite = {id:true, role:true, createdAt:true, expiresAt:true} as const;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export class NameDto {
  @ApiProperty({minLength:2,maxLength:100}) @IsString() @Length(2,100) name!: string;
}
export class RoleDto {
  @ApiProperty({enum:roles}) @IsIn(roles) role!: MemberRole;
}
export class AssignDto extends RoleDto {
  @ApiProperty() @IsString() @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i) accountId!:string;
}
export class JoinDto {
  @ApiProperty() @IsString() @Matches(/^[a-f0-9]{48}$/) code!: string;
}
@Injectable()
export class Db extends PrismaClient {
  async onModuleDestroy() { await this.$disconnect(); }
}
// Never trusts an account ID, role or organization sent from the browser.
@Injectable()
export class Identity {
  async actor(header?: string): Promise<Actor> {
    if (!header?.startsWith("Bearer ") || header.length > 2048) throw new UnauthorizedException("TOKEN_REQUIRED");
    let r: Response;
    try {
      r = await fetch("http://127.0.0.1:4001/users/me", {
        headers: {authorization: header}, signal: AbortSignal.timeout(7000), redirect: "error",
      });
    } catch { throw new ServiceUnavailableException("AUTH_UNAVAILABLE"); }
    if (r.status === 401 || r.status === 403) throw new UnauthorizedException("INVALID_SESSION");
    if (!r.ok) throw new ServiceUnavailableException("AUTH_UNAVAILABLE");
    const a = await r.json().catch(() => null);
    if (!a || typeof a.id !== "string" || !uuid.test(a.id) || typeof a.name !== "string" || !["Admin","Visitor"].includes(a.platformRole))
      throw new ServiceUnavailableException("AUTH_UNAVAILABLE");
    return {id:a.id,name:a.name,platformRole:a.platformRole};
  }
  async target(header:string|undefined,accountId:string):Promise<Actor>{
    let r:Response;
    try{r=await fetch("http://127.0.0.1:4001/admin/users/"+id(accountId),{headers:{authorization:header||""},redirect:"error",signal:AbortSignal.timeout(7000)});}
    catch{throw new ServiceUnavailableException("AUTH_UNAVAILABLE");}
    if(r.status===404)throw new NotFoundException("USER_NOT_FOUND");
    if(r.status===401||r.status===403)throw new ForbiddenException("ADMIN_REQUIRED");
    if(!r.ok)throw new ServiceUnavailableException("AUTH_UNAVAILABLE");
    const a=await r.json().catch(()=>null);
    if(!a||a.id!==accountId||typeof a.name!=="string"||a.platformRole!=="Visitor")throw new BadRequestException("INVALID_MEMBER");
    return a;
  }
}
function id(value: string) { if (!uuid.test(value)) throw new NotFoundException("NOT_FOUND"); return value; }
function name(value: string) { const n = value.trim(); if (n.length<2) throw new BadRequestException("INVALID_NAME"); return n; }
@Injectable()
export class Organizations {
  constructor(private readonly db: Db) {}
  private admin(a:Actor){if(a.platformRole!=="Admin")throw new ForbiddenException("ADMIN_REQUIRED");}
  private async organization(tx:Transaction,orgId:string){
    const org=await tx.organization.findUnique({where:{id:id(orgId)}});
    if(!org)throw new NotFoundException("ORGANIZATION_NOT_FOUND");
    return org;
  }
  async list(a:Actor){
    if(a.platformRole==="Admin"){
      const all=await this.db.organization.findMany({orderBy:{createdAt:"desc"}});
      return all.map(o=>({...o,role:"Admin"}));
    }
    const entries=await this.db.member.findMany({where:{accountId:a.id},include:{organization:true},orderBy:{createdAt:"desc"}});
    return entries.map(m=>({...m.organization,role:m.role==="Owner"?"Visitor":m.role}));
  }
  async create(a:Actor,dto:NameDto){
    this.admin(a);
    const org=await this.db.organization.create({data:{name:name(dto.name)}});
    return {...org,role:"Admin"};
  }
  async details(a:Actor,orgId:string){
    return this.db.$transaction(async tx=>{
      if(a.platformRole!=="Admin"){
        const m=await tx.member.findUnique({where:{organizationId_accountId:{organizationId:id(orgId),accountId:a.id}}});
        if(!m)throw new NotFoundException("ORGANIZATION_NOT_FOUND");
        return {...await this.organization(tx,orgId),role:m.role==="Owner"?"Visitor":m.role,members:[],invitations:[]};
      }
      const organization=await this.organization(tx,orgId);
      const members=await tx.member.findMany({where:{organizationId:orgId},select:{id:true,displayName:true,role:true,accountId:true},orderBy:{createdAt:"asc"}});
      const invitations=await tx.invitation.findMany({where:{organizationId:orgId,expiresAt:{gt:new Date()}},select:publicInvite,orderBy:{createdAt:"desc"}});
      return {...organization,role:"Admin",members,invitations};
    },{isolationLevel:"RepeatableRead"});
  }
  async operationsAccess(a:Actor,orgId:string){
    // One authoritative scope resolution. Operations roles are per organization,
    // not part of the account JWT or a value selected by the browser.
    return this.db.$transaction(async tx=>{
      const org=await this.organization(tx,orgId);
      let role:string=a.platformRole;
      if(role!=="Admin"){
        const m=await tx.member.findUnique({where:{organizationId_accountId:{organizationId:org.id,accountId:a.id}}});
        if(!m)throw new NotFoundException("ORGANIZATION_NOT_FOUND");
        role=m.role==="Owner"?"Visitor":m.role;
      }
      const judges=role==="Admin"||role==="Organizer"
        ? await tx.member.findMany({where:{organizationId:org.id,role:"Judge"},select:{accountId:true,displayName:true},orderBy:{createdAt:"asc"}})
        : [];
      return {accountId:a.id,organizationId:org.id,organizationName:org.name,role,
        judges:judges.map(j=>({id:j.accountId,name:j.displayName}))};
    },{isolationLevel:"RepeatableRead"});
  }
  async assign(a:Actor,orgId:string,target:Actor,dto:AssignDto){
    this.admin(a);
    return this.db.$transaction(async tx=>{
      await this.organization(tx,orgId);
      const m=await tx.member.upsert({where:{organizationId_accountId:{organizationId:orgId,accountId:target.id}},
        create:{organizationId:orgId,accountId:target.id,displayName:target.name,role:dto.role},
        update:{displayName:target.name,role:dto.role}});
      return {id:m.id,accountId:m.accountId,role:m.role};
    });
  }
  async rename(a: Actor, orgId: string, dto: NameDto) {
    return this.db.$transaction(async tx => {
      this.admin(a);
      await this.organization(tx,orgId);
      return tx.organization.update({where:{id:orgId},data:{name:name(dto.name)}});
    });
  }
  async invite(a: Actor, orgId: string, dto: RoleDto) {
    const code = randomBytes(24).toString("hex");
    const invitation = await this.db.$transaction(async tx => {
      this.admin(a);
      await this.organization(tx,orgId);
      await tx.invitation.deleteMany({where:{organizationId:orgId,expiresAt:{lte:new Date()}}});
      return tx.invitation.create({data:{organizationId:orgId,role:dto.role,tokenHash:digest(code),expiresAt:new Date(Date.now()+24*3600*1000)},select:publicInvite});
    });
    return {...invitation,code};
  }
  async join(a: Actor, dto: JoinDto) {
    if(a.platformRole==="Admin")throw new ForbiddenException("ADMIN_ALREADY_HAS_ACCESS");
    return this.db.$transaction(async tx => {
      const invitation = await tx.invitation.findUnique({where:{tokenHash:digest(dto.code)}});
      if (!invitation || invitation.expiresAt <= new Date() || invitation.role === "Owner") throw new NotFoundException("INVITATION_INVALID");
      const existing = await tx.member.findUnique({where:{organizationId_accountId:{organizationId:invitation.organizationId,accountId:a.id}}});
      if (existing?.role===invitation.role) throw new ConflictException("ALREADY_MEMBER");
      const deleted = await tx.invitation.deleteMany({where:{id:invitation.id,expiresAt:{gt:new Date()}}});
      if (deleted.count!==1) throw new NotFoundException("INVITATION_INVALID");
      try {
        const m=existing
          ? await tx.member.update({where:{id:existing.id},data:{role:invitation.role,displayName:a.name}})
          : await tx.member.create({data:{organizationId:invitation.organizationId,accountId:a.id,displayName:a.name,role:invitation.role}});
        return {organizationId:m.organizationId,role:m.role};
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code==="P2002") throw new ConflictException("ALREADY_MEMBER");
        throw e;
      }
    });
  }
  async revoke(a: Actor, orgId: string, inviteId: string) {
    return this.db.$transaction(async tx => {
      this.admin(a);
      await this.organization(tx,orgId);
      const r = await tx.invitation.deleteMany({where:{id:id(inviteId),organizationId:orgId}});
      if (r.count!==1) throw new NotFoundException("INVITATION_INVALID");
      return {ok:true};
    });
  }
  async changeRole(a: Actor, orgId: string, memberId: string, dto: RoleDto) {
    return this.db.$transaction(async tx => {
      this.admin(a);
      await this.organization(tx,orgId);
      const r = await tx.member.updateMany({where:{id:id(memberId),organizationId:orgId},data:{role:dto.role}});
      if (r.count!==1) throw new NotFoundException("MEMBER_NOT_FOUND");
      return {ok:true};
    });
  }
  async remove(a: Actor, orgId: string, memberId: string) {
    return this.db.$transaction(async tx => {
      this.admin(a);
      await this.organization(tx,orgId);
      const r = await tx.member.deleteMany({where:{id:id(memberId),organizationId:orgId}});
      if (r.count!==1) throw new NotFoundException("MEMBER_NOT_FOUND");
      return {ok:true};
    });
  }
}
