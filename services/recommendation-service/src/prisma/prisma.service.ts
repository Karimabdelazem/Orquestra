import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@orq-db/recommendation';

// SERVICE (infrastructure): the single PrismaClient for this service's OWN PostgreSQL database.
// Prisma 7 connects through the pg driver adapter; DATABASE_URL is the pooled runtime connection.
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('PrismaService');

  constructor() { super(); }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect().catch(() => undefined);
  }

  /** Health probe: true when PostgreSQL answers SELECT 1. */
  async ping(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch (err) {
      this.logger.warn("Database ping failed");
      return false;
    }
  }
}
