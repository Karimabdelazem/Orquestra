import { Injectable } from "@nestjs/common";
import { PrismaClient } from "@orq-db/crowd";
@Injectable()
export class Db extends PrismaClient {
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
