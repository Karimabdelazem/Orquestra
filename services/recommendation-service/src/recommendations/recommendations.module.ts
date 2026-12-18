import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogModule } from '../catalog/catalog.module';
import { InteractionsController } from '../interactions/interactions.controller';
import { Interaction, InteractionSchema } from '../interactions/interaction.schema';
import { InteractionsService } from '../interactions/interactions.service';
import { InterestsController } from '../interests/interests.controller';
import { InterestProfile, InterestProfileSchema } from '../interests/interest-profile.schema';
import { InterestsService } from '../interests/interests.service';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({
  imports: [
    CatalogModule,
    MongooseModule.forFeature([
      { name: InterestProfile.name, schema: InterestProfileSchema },
      { name: Interaction.name, schema: InteractionSchema },
    ]),
  ],
  controllers: [InterestsController, InteractionsController, RecommendationsController],
  providers: [InterestsService, InteractionsService, RecommendationsService],
})
export class RecommendationsModule {}
