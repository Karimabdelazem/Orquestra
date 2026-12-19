import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '../../../../packages/transport/src/exhibition-config';
import * as amqp from 'amqplib';
import { CatalogService } from '../catalog/catalog.service';

export const EXCHANGE = 'orquestra.events';
export const QUEUE = 'recommendation-service';
export const BINDINGS = ['project.published', 'event.published', 'event.updated', 'event.cancelled'];

// Consumes messages from RabbitMQ when RABBITMQ_URL is set. Ack only after the message is saved;
// a broken message is rejected (not requeued forever). Without RabbitMQ the service still starts.
@Injectable()
export class RabbitConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RabbitConsumer');
  private connection?: amqp.ChannelModel;

  constructor(private readonly config: ConfigService, private readonly catalog: CatalogService) {}

  onModuleInit() {
    const url = this.config.get<string>('RABBITMQ_URL');
    if (!url) {
      this.logger.log('RABBITMQ_URL is empty – using the HTTP fallback POST /recommendations/internal/catalog');
      return;
    }
    void this.start(url).catch((e) => this.logger.warn(`RabbitMQ not available: ${(e as Error).message}`));
  }

  private async start(url: string) {
    this.connection = await amqp.connect(url);
    this.connection.on('error', (e) => this.logger.warn(`RabbitMQ error: ${e.message}`));
    const channel = await this.connection.createChannel();
    await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
    await channel.assertQueue(QUEUE, { durable: true });
    for (const key of BINDINGS) await channel.bindQueue(QUEUE, EXCHANGE, key);
    await channel.prefetch(10);
    await channel.consume(QUEUE, async (msg) => {
      if (!msg) return;
      try {
        const result = await this.catalog.handle(JSON.parse(msg.content.toString('utf8')));
        channel.ack(msg);
        this.logger.debug(JSON.stringify(result));
      } catch (err) {
        this.logger.warn(`message rejected: ${(err as Error).message}`);
        channel.nack(msg, false, false);
      }
    });
    this.logger.log(`consuming ${BINDINGS.join(', ')} from ${EXCHANGE}`);
  }

  async onModuleDestroy() {
    await this.connection?.close().catch(() => undefined);
  }
}
