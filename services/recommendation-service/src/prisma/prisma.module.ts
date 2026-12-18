import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// MODULE (global): one shared PrismaService (recommendation_db) injected by the feature services.
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
