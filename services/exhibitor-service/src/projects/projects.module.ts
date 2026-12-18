import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module';
import { EventsClientModule } from '../events-client/events-client.module';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { GithubWebhookController } from './webhook/github-webhook.controller';
import { GithubWebhookService } from './webhook/github-webhook.service';

// MODULE: projects + the GitHub webhook (real-time) that updates them.
@Module({
  imports: [CategoriesModule, EventsClientModule],
  controllers: [GithubWebhookController, ProjectsController],
  providers: [ProjectsService, GithubWebhookService],
})
export class ProjectsModule {}
