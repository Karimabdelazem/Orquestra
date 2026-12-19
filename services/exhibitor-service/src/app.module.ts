import { Module } from '@nestjs/common';
import { EnvironmentModule } from '../../../packages/transport/src/exhibition-config';
import { CategoriesModule } from './categories/categories.module';
import { ExhibitorsModule } from './exhibitors/exhibitors.module';
import { HealthModule } from './health/health.module';
import { MessagingModule } from './messaging/messaging.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProjectsModule } from './projects/projects.module';

// MODULE (root): config, this service's OWN database (exhibitor_db via Prisma), JWT verification and the feature modules.
@Module({
  imports: [
    EnvironmentModule,
    PrismaModule,
    MessagingModule,
    HealthModule,
    ExhibitorsModule,
    CategoriesModule,
    ProjectsModule,
  ],
})
export class AppModule {}
