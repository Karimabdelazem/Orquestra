import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// recommendation_db never reads another service's database. It keeps its OWN small copies,
// filled from messages: project.published (my exhibitor-service) and event.* (Omar's event-service).

@Schema({ collection: 'project_catalog', timestamps: true, versionKey: false })
export class CatalogProject {
  @Prop({ required: true, unique: true }) projectId: string;
  @Prop({ required: true, index: true }) eventId: string;
  @Prop() organizationId?: string;
  @Prop({ required: true }) title: string;
  @Prop() summary?: string;
  @Prop({ required: true, index: true }) category: string;
  @Prop({ type: [String], default: [] }) tags: string[];
  @Prop() coverImageUrl?: string;
  @Prop({ required: true }) publishedAt: Date;
}
export type CatalogProjectDocument = HydratedDocument<CatalogProject>;
export const CatalogProjectSchema = SchemaFactory.createForClass(CatalogProject);

@Schema({ collection: 'event_refs', timestamps: true, versionKey: false })
export class EventRef {
  @Prop({ required: true, unique: true }) eventId: string;
  @Prop() title?: string;
  @Prop({ required: true }) status: string; // published | cancelled | completed ...
  @Prop() startsAt?: Date;
  @Prop() endsAt?: Date;
}
export type EventRefDocument = HydratedDocument<EventRef>;
export const EventRefSchema = SchemaFactory.createForClass(EventRef);

// One row per handled message id → the same message delivered twice is processed once (idempotency).
@Schema({ collection: 'processed_messages', versionKey: false })
export class ProcessedMessage {
  @Prop({ required: true, unique: true }) messageId: string;
  @Prop({ required: true }) type: string;
  @Prop({ default: () => new Date() }) processedAt: Date;
}
export type ProcessedMessageDocument = HydratedDocument<ProcessedMessage>;
export const ProcessedMessageSchema = SchemaFactory.createForClass(ProcessedMessage);
ProcessedMessageSchema.index({ processedAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
