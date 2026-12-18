import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaClient, Prisma } from "@orq-db/auth";
import { createHash, randomBytes } from "node:crypto";
import { sign, verify } from "jsonwebtoken";
import { IsEmail, IsString, Length, Matches, ValidateIf } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { hashPassword, verifyPassword } from "./password.cjs";

export class RegisterDto {
  @ApiProperty() @IsString() @Length(2, 80) name!: string;
  @ApiProperty() @IsEmail() @Length(3, 254) email!: string;
  @ApiProperty({ minLength: 12, maxLength: 128, writeOnly: true }) @IsString() @Length(12, 128) password!: string;
}
export class LoginDto {
  @ApiProperty() @IsEmail() @Length(3, 254) email!: string;
  @ApiProperty({ writeOnly: true }) @IsString() @Length(1, 128) password!: string;
}
export class ProfileDto {
  @ApiProperty() @IsString() @Length(2, 80) name!: string;
}
export class AdminUpdateDto {
  @ApiProperty() @IsString() @Length(2, 80) name!: string;
  @ApiProperty() @IsEmail() @Length(3, 254) email!: string;
  @ApiProperty({required:false,writeOnly:true}) @ValidateIf((_o,v)=>v!==undefined) @IsString() @Length(12,128) password?: string;
}
export class RefreshDto {
  @ApiProperty({ writeOnly: true }) @IsString() @Matches(/^[a-f0-9]{64}$/) refreshToken!: string;
}
@Injectable()
export class Db extends PrismaClient {
  async onModuleDestroy() { await this.$disconnect(); }
}
const select = { id: true, name: true, email: true, createdAt: true, platformRole: true } as const;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const secret = () => {
  const value = process.env.AUTH_JWT_SECRET;
  if (!value || !/^[a-f0-9]{64}$/.test(value)) throw new Error("AUTH_JWT_SECRET missing or invalid");
  return value;
};
const issuer = "orquestra-identity";
const audience = "orquestra-account";
const ttl = 900;
const lifetime = 7 * 24 * 60 * 60 * 1000;
const invalid = () => new UnauthorizedException("INVALID_CREDENTIALS");

@Injectable()
export class Auth {
  private dummy = "";
  constructor(private readonly db: Db) {}
  async onModuleInit() {
    secret();
    this.dummy = await hashPassword(randomBytes(32).toString("hex"));
  }
  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const name = dto.name.trim();
    if (name.length < 2) throw new BadRequestException("INVALID_NAME");
    try {
      return await this.db.account.create({ data: { email, name, passwordHash: await hashPassword(dto.password) }, select });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("EMAIL_ALREADY_EXISTS");
      throw error;
    }
  }
  private tokens(accountId: string, sid: string, refreshToken: string) {
    return {
      accessToken: sign({ sid, kind: "account" }, secret(), {
        subject: accountId, algorithm: "HS256", issuer, audience, expiresIn: ttl,
      }),
      refreshToken, expiresIn: ttl, tokenType: "Bearer",
    };
  }
  async login(dto: LoginDto) {
    const account = await this.db.account.findUnique({ where: { email: dto.email.trim().toLowerCase() } });
    const valid = await verifyPassword(dto.password, account?.passwordHash ?? this.dummy);
    if (!account || account.deletedAt || !valid) throw invalid();
    const refreshToken = randomBytes(32).toString("hex");
    const session = await this.db.$transaction(async tx => {
      // Serialize login with password resets and deletion. Recheck the exact
      // hash after locking the row so an old password cannot mint a session.
      const locked = await tx.$queryRaw<Array<{id:string}>>`SELECT id FROM "Account" WHERE id = ${account.id}::uuid AND "passwordHash" = ${account.passwordHash} AND "deletedAt" IS NULL FOR UPDATE`;
      if (!locked.length) throw invalid();
      return tx.session.create({data:{accountId:account.id,refreshHash:digest(refreshToken),expiresAt:new Date(Date.now()+lifetime)}});
    });
    return this.tokens(account.id, session.id, refreshToken);
  }
  async refresh(token: string) {
    const hash = digest(token);
    const session = await this.db.session.findUnique({ where: { refreshHash: hash } });
    if (!session) throw invalid();
    const next = randomBytes(32).toString("hex");
    const changed = await this.db.session.updateMany({
      where: { id: session.id, refreshHash: hash, expiresAt: { gt: new Date() }, account:{deletedAt:null} },
      data: { refreshHash: digest(next) },
    });
    if (changed.count !== 1) throw invalid();
    return this.tokens(session.accountId, session.id, next);
  }
  async session(header?: string) {
    if (!header?.startsWith("Bearer ") || header.length > 2048) throw invalid();
    let claims: { sub: string; sid: string; kind: string };
    try {
      const payload = verify(header.slice(7), secret(), { algorithms: ["HS256"], issuer, audience });
      if (typeof payload !== "object" || typeof payload.sub !== "string" ||
          typeof payload.sid !== "string" || payload.kind !== "account" ||
          !payload.exp ||
          !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(payload.sub) ||
          !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(payload.sid)) throw Error();
      claims = { sub: payload.sub, sid: payload.sid, kind: payload.kind };
    } catch { throw invalid(); }
    const session = await this.db.session.findFirst({ where: { id: claims.sid, accountId: claims.sub, expiresAt: { gt: new Date() }, account:{deletedAt:null} },
      select: { id: true, account: { select } } });
    if (!session) throw invalid();
    return session;
  }
  async updateProfile(header: string | undefined, dto: ProfileDto) {
    const session = await this.session(header);
    const name = dto.name.trim();
    if (name.length < 2) throw new BadRequestException("INVALID_NAME");
    return this.db.account.update({where:{id:session.account.id},data:{name},select});
  }
  async requireAdmin(header?:string) {
    const {account}=await this.session(header);
    if(account.platformRole!=="Admin")throw new ForbiddenException("ADMIN_REQUIRED");
    return account;
  }
  private userId(id:string) {
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw new NotFoundException("USER_NOT_FOUND");
    return id;
  }
  async listUsers(header?:string) {
    await this.requireAdmin(header);
    return this.db.account.findMany({where:{deletedAt:null},select,orderBy:{createdAt:"desc"}});
  }
  async findUser(header:string|undefined,id:string) {
    await this.requireAdmin(header);
    const row=await this.db.account.findFirst({where:{id:this.userId(id),deletedAt:null},select});
    if(!row)throw new NotFoundException("USER_NOT_FOUND");
    return row;
  }
  async createUser(header:string|undefined,dto:RegisterDto) {
    await this.requireAdmin(header);
    return this.register(dto);
  }
  async editUser(header:string|undefined,id:string,dto:AdminUpdateDto) {
    await this.requireAdmin(header);
    this.userId(id);
    const name=dto.name.trim(),email=dto.email.trim().toLowerCase();
    if(name.length<2)throw new BadRequestException("INVALID_NAME");
    const passwordHash=dto.password===undefined?undefined:await hashPassword(dto.password);
    try{
      return await this.db.$transaction(async tx=>{
        const changed=await tx.account.updateMany({where:{id,deletedAt:null,platformRole:"Visitor"},data:{name,email,...(passwordHash?{passwordHash}:{})}});
        if(changed.count!==1)throw new ForbiddenException("USER_NOT_EDITABLE");
        if(passwordHash)await tx.session.deleteMany({where:{accountId:id}});
        return tx.account.findUniqueOrThrow({where:{id},select});
      });
    }catch(e){
      if(e instanceof Prisma.PrismaClientKnownRequestError && e.code==="P2002")throw new ConflictException("EMAIL_ALREADY_EXISTS");
      throw e;
    }
  }
  async deleteUser(header:string|undefined,id:string) {
    await this.requireAdmin(header);
    this.userId(id);
    return this.db.$transaction(async tx=>{
      const changed=await tx.account.updateMany({where:{id,deletedAt:null,platformRole:"Visitor"},data:{deletedAt:new Date()}});
      if(changed.count!==1)throw new ForbiddenException("USER_NOT_EDITABLE");
      await tx.session.deleteMany({where:{accountId:id}});
      return {ok:true};
    });
  }
  async logout(header?: string) {
    const session = await this.session(header);
    await this.db.session.deleteMany({ where: { id: session.id } });
    return { ok: true };
  }
}
