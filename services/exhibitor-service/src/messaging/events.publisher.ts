import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { randomUUID } from 'crypto';

export const EXCHANGE = 'orquestra.events';
export type ExhibitorMessageType = 'project.published';

/** Team message envelope (Orquestra documentation, messaging rules). */
export interface MessageEnvelope<T> {
  messageId: string;
  type: ExhibitorMessageType;
  version: 1;
  occurredAt: string;
  producer: 'exhibitor-service';
  data: T;
}

export interface ProjectPublishedData {
  projectId: string;
  eventId: string;
  organizationId: string | null;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  coverImageUrl: string | null;
  publishedAt: string;
}

// Publishes domain events.
// • RABBITMQ_URL set   → topic exchange "orquestra.events" (routing key = message type)
// • RABBITMQ_URL empty → HTTP fallback: POST to recommendation-service /recommendations/internal/catalog
// A messaging problem is logged and never breaks the HTTP request that caused it.
@Injectable()
export class EventsPublisher implements OnModuleDestroy {
  private readonly logger = new Logger('EventsPublisher');
  private readonly rabbitUrl: string;
  private readonly fallbackUrl: string;
  private readonly internalKey: string;
  private connection?: amqp.ChannelModel;
  private channel?: amqp.Channel;
  private connecting?: Promise<amqp.Channel>;

  constructor(config: ConfigService) {
    this.rabbitUrl = config.get<string>('RABBITMQ_URL') ?? '';
    const reco = (config.get<string>('RECOMMENDATION_SERVICE_URL') ?? '').replace(/\/+$/, '');
    this.fallbackUrl = reco ? `${reco}/recommendations/internal/catalog` : '';
    this.internalKey = config.get<string>('INTERNAL_API_KEY') ?? '';
  }

  envelope<T>(type: ExhibitorMessageType, data: T): MessageEnvelope<T> {
    return { messageId: randomUUID(), type, version: 1, occurredAt: new Date().toISOString(), producer: 'exhibitor-service', data };
  }

  async publish<T>(type: ExhibitorMessageType, data: T): Promise<MessageEnvelope<T>> {
    const message = this.envelope(type, data);
    try {
      if (this.rabbitUrl) await this.publishToRabbit(message);
      else await this.publishOverHttp(message);
    } catch (err) {
      this.logger.warn(`could not deliver ${type} (${message.messageId}): ${(err as Error).message}`);
    }
    return message;
  }

  private async publishToRabbit<T>(message: MessageEnvelope<T>) {
    const channel = await this.getChannel();
    channel.publish(EXCHANGE, message.type, Buffer.from(JSON.stringify(message)), {
      contentType: 'application/json',
      messageId: message.messageId,
      persistent: true,
    });
    this.logger.log(`published ${message.type} → RabbitMQ (${message.messageId})`);
  }

  private async publishOverHttp<T>(message: MessageEnvelope<T>) {
    if (!this.fallbackUrl) {
      this.logger.log(`[no RABBITMQ_URL, no RECOMMENDATION_SERVICE_URL] ${message.type} ${JSON.stringify(message.data)}`);
      return;
    }
    const res = await fetch(this.fallbackUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-internal-key': this.internalKey },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`fallback answered ${res.status}`);
    this.logger.log(`published ${message.type} → HTTP fallback (${message.messageId})`);
  }

  private getChannel(): Promise<amqp.Channel> {
    if (this.channel) return Promise.resolve(this.channel);
    this.connecting ??= (async () => {
      const connection = await amqp.connect(this.rabbitUrl);
      connection.on('error', (e) => this.logger.warn(`RabbitMQ error: ${e.message}`));
      connection.on('close', () => {
        this.channel = undefined;
        this.connection = undefined;
      });
      const channel = await connection.createChannel();
      await channel.assertExchange(EXCHANGE, 'topic', { durable: true });
      this.connection = connection;
      this.channel = channel;
      return channel;
    })().finally(() => (this.connecting = undefined));
    return this.connecting;
  }

  async onModuleDestroy() {
    await this.connection?.close().catch(() => undefined);
  }
}
