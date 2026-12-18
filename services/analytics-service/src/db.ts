import { Injectable } from "@nestjs/common";
import { PrismaClient } from "@orq-db/analytics";
@Injectable()
export class Db extends PrismaClient {
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
