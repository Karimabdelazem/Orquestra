import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { isDuplicateKeyError } from '../common/mongo-errors';
import { HandledType } from './message.dto';
import { CatalogProject, CatalogProjectDocument, EventRef, EventRefDocument, ProcessedMessage, ProcessedMessageDocument } from './schemas';

export interface Envelope {
  messageId: string;
  type: HandledType | string;
  data: Record<string, any>;
}
export type HandleResult = { processed: true; type: string } | { duplicate: true } | { ignored: true; reason: string };

// SERVICE: turns incoming messages into our local catalog (the same code for RabbitMQ and HTTP).
@Injectable()
export class CatalogService {
  private readonly logger = new Logger('Catalog');

  constructor(
    @InjectModel(CatalogProject.name) private readonly catalog: Model<CatalogProjectDocument>,
    @InjectModel(EventRef.name) private readonly events: Model<EventRefDocument>,
    @InjectModel(ProcessedMessage.name) private readonly processed: Model<ProcessedMessageDocument>,
  ) {}

  async handle(msg: Envelope): Promise<HandleResult> {
    if (!msg?.messageId || !msg.data) return { ignored: true, reason: 'not a valid envelope' };
    if (!['project.published', 'event.published', 'event.updated', 'event.cancelled'].includes(msg.type)) {
      return { ignored: true, reason: `type ${msg.type} is not used here` };
    }
    try {
      await this.processed.create({ messageId: msg.messageId, type: msg.type });
    } catch (err) {
      if (isDuplicateKeyError(err)) return { duplicate: true };
      throw err;
    }

    const d = msg.data;
    if (msg.type === 'project.published') {
      await this.catalog
        .findOneAndUpdate(
          { projectId: String(d.projectId) },
          {
            $set: {
              projectId: String(d.projectId),
              eventId: String(d.eventId),
              organizationId: d.organizationId ?? undefined,
              title: String(d.title),
              summary: d.summary ?? undefined,
              category: String(d.category).toLowerCase(),
              tags: Array.isArray(d.tags) ? d.tags.map((t: unknown) => String(t).toLowerCase()) : [],
              coverImageUrl: d.coverImageUrl ?? undefined,
              publishedAt: d.publishedAt ? new Date(d.publishedAt) : new Date(),
            },
          },
          { upsert: true, new: true },
        )
        .exec();
    } else {
      const status = msg.type === 'event.cancelled' ? 'cancelled' : msg.type === 'event.published' ? 'published' : d.status ?? 'published';
      await this.events
        .findOneAndUpdate(
          { eventId: String(d.eventId) },
          { $set: { eventId: String(d.eventId), title: d.title, status, startsAt: d.startsAt, endsAt: d.endsAt } },
          { upsert: true, new: true },
        )
        .exec();
    }
    this.logger.log(`processed ${msg.type} (${msg.messageId})`);
    return { processed: true, type: msg.type };
  }

  async cancelledEventIds(): Promise<string[]> {
    const rows = await this.events.find({ status: 'cancelled' }).lean().exec();
    return rows.map((r) => r.eventId);
  }
}
