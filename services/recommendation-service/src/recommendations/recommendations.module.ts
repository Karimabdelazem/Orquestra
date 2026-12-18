import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { InteractionsController } from '../interactions/interactions.controller';
import { InteractionsService } from '../interactions/interactions.service';
import { InterestsController } from '../interests/interests.controller';
import { InterestsService } from '../interests/interests.service';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({
  imports: [CatalogModule],
  controllers: [InterestsController, InteractionsController, RecommendationsController],
  providers: [InterestsService, InteractionsService, RecommendationsService],
})
export class RecommendationsModule {}
