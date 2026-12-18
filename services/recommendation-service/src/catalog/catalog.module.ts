import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RabbitConsumer } from '../messaging/rabbit.consumer';
import { CatalogService } from './catalog.service';
import { InternalController } from './internal.controller';
import { CatalogProject, CatalogProjectSchema, EventRef, EventRefSchema, ProcessedMessage, ProcessedMessageSchema } from './schemas';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CatalogProject.name, schema: CatalogProjectSchema },
      { name: EventRef.name, schema: EventRefSchema },
      { name: ProcessedMessage.name, schema: ProcessedMessageSchema },
    ]),
  ],
  controllers: [InternalController],
  providers: [CatalogService, RabbitConsumer],
  exports: [CatalogService, MongooseModule],
})
export class CatalogModule {}
