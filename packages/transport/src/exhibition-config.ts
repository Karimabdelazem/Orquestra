import { Global, Injectable, Module } from "@nestjs/common";
@Injectable()
export class ConfigService {
  get<T=string>(name:string):T|undefined { return process.env[name] as T|undefined; }
  getOrThrow<T=string>(name:string):T { const v=this.get<T>(name); if(v===undefined) throw Error("Missing "+name); return v; }
}
@Global()
@Module({providers:[ConfigService],exports:[ConfigService]})
export class EnvironmentModule {}
