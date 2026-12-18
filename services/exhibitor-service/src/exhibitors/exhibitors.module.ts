import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Exhibitor, ExhibitorSchema } from './exhibitor.schema';
import { ExhibitorsController } from './exhibitors.controller';
import { ExhibitorsService } from './exhibitors.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: Exhibitor.name, schema: ExhibitorSchema }])],
  controllers: [ExhibitorsController],
  providers: [ExhibitorsService],
})
export class ExhibitorsModule {}
