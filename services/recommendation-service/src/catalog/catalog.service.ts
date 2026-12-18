import { Injectable, Logger } from '@nestjs/common';
import { isUniqueViolation } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { HANDLED_TYPES, HandledType } from './message.dto';

export interface Envelope {
  messageId: string;
  type: HandledType | string;
  data: Record<string, any>;
}
export type HandleResult = { processed: true; type: string } | { duplicate: true } | { ignored: true; reason: string };

const dateOrNull = (value: unknown): Date | null => (value ? new Date(value as string) : null);

// SERVICE: turns incoming messages into our local catalog (the same code for RabbitMQ and HTTP).
// The processed-message marker and the catalog/event write happen in ONE PostgreSQL transaction:
// a message is never marked as handled unless its data was applied, and duplicates are ignored.
@Injectable()
export class CatalogService {
  private readonly logger = new Logger('Catalog');

  constructor(private readonly prisma: PrismaService) {}

  async handle(msg: Envelope): Promise<HandleResult> {
    if (!msg?.messageId || !msg.data) return { ignored: true, reason: 'not a valid envelope' };
    if (!HANDLED_TYPES.includes(msg.type as HandledType)) {
      return { ignored: true, reason: `type ${msg.type} is not used here` };
    }
    const d = msg.data;
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.processedMessage.create({ data: { messageId: msg.messageId, type: msg.type } });
        if (msg.type === 'project.published') {
          const fields = {
            eventId: String(d.eventId),
            organizationId: d.organizationId ?? null,
            title: String(d.title),
            summary: d.summary ?? null,
            category: String(d.category).toLowerCase(),
            tags: Array.isArray(d.tags) ? d.tags.map((t: unknown) => String(t).toLowerCase()) : [],
            coverImageUrl: d.coverImageUrl ?? null,
            publishedAt: d.publishedAt ? new Date(d.publishedAt) : new Date(),
          };
          const projectId = String(d.projectId);
          await tx.catalogProject.upsert({ where: { projectId }, create: { projectId, ...fields }, update: fields });
        } else {
          const status = msg.type === 'event.cancelled' ? 'cancelled' : msg.type === 'event.published' ? 'published' : (d.status ?? 'published');
          const fields = { title: d.title ?? null, status, startsAt: dateOrNull(d.startsAt), endsAt: dateOrNull(d.endsAt) };
          const eventId = String(d.eventId);
          await tx.eventRef.upsert({ where: { eventId }, create: { eventId, ...fields }, update: fields });
        }
      });
    } catch (err) {
      if (isUniqueViolation(err)) return { duplicate: true };
      throw err;
    }
    this.logger.log(`processed ${msg.type} (${msg.messageId})`);
    return { processed: true, type: msg.type };
  }

  async cancelledEventIds(): Promise<string[]> {
    const rows = await this.prisma.eventRef.findMany({ where: { status: 'cancelled' }, select: { eventId: true } });
    return rows.map((r) => r.eventId);
  }
}
