import { Module } from '@nestjs/common';
import { RabbitConsumer } from '../messaging/rabbit.consumer';
import { CatalogService } from './catalog.service';
import { InternalController } from './internal.controller';

@Module({
  controllers: [InternalController],
  providers: [CatalogService, RabbitConsumer],
  exports: [CatalogService],
})
export class CatalogModule {}
