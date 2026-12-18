import { Injectable } from "@nestjs/common";
import { PrismaClient } from "@orq-db/judging";
@Injectable()
export class Db extends PrismaClient {
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
