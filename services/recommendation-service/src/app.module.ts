import { Module } from '@nestjs/common';
import { EnvironmentModule } from '../../../packages/transport/src/exhibition-config';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { RecommendationsModule } from './recommendations/recommendations.module';

// MODULE (root): config, this service's OWN database (recommendation_db via Prisma), JWT verification and features.
@Module({
  imports: [
    EnvironmentModule,
    PrismaModule,
    HealthModule,
    RecommendationsModule,
  ],
})
export class AppModule {}
