import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export enum ProjectStatus {
  Draft = 'draft',
  Submitted = 'submitted',
  Approved = 'approved',
  Rejected = 'rejected',
  Published = 'published',
}

@Schema({ _id: false })
export class TeamMember {
  @Prop({ required: true, trim: true, maxlength: 80 }) name: string;
  @Prop({ trim: true, maxlength: 60 }) role?: string;
}

@Schema({ _id: false })
export class LastCommit {
  @Prop() sha?: string;
  @Prop() message?: string;
  @Prop() author?: string;
  @Prop() url?: string;
  @Prop() at?: Date;
  @Prop() branch?: string;
}

// Collection "projects" in exhibitor_db.
// eventId / organizationId / ownerId are plain string ids owned by other services – never a cross-db ref.
@Schema({ collection: 'projects', timestamps: true, versionKey: false })
export class Project {
  @Prop({ required: true, index: true }) eventId: string;
  @Prop({ index: true }) organizationId?: string; // copied from Omar's event on submit
  @Prop({ required: true, index: true }) ownerId: string; // user id (JWT sub) of the exhibitor
  @Prop({ required: true, trim: true, maxlength: 120 }) title: string;
  @Prop({ required: true, trim: true, maxlength: 200 }) summary: string;
  @Prop({ trim: true, maxlength: 5000 }) description?: string;
  @Prop({ required: true, trim: true, index: true }) category: string; // category slug
  @Prop({ type: [String], default: [] }) tags: string[];
  @Prop({ type: [TeamMember], default: [] }) teamMembers: TeamMember[];
  @Prop() githubRepoUrl?: string;
  @Prop() demoUrl?: string;
  @Prop() coverImageUrl?: string;
  @Prop({ type: String, enum: ProjectStatus, default: ProjectStatus.Draft, index: true }) status: ProjectStatus;
  @Prop() reviewNote?: string;
  @Prop() reviewedBy?: string;
  @Prop() submittedAt?: Date;
  @Prop() publishedAt?: Date;
  /** Secret GitHub signs webhooks with. Never returned by the API except to the owner on /webhook-setup. */
  @Prop({ select: false }) webhookSecret?: string;
  @Prop({ type: LastCommit }) lastCommit?: LastCommit;
  @Prop() lastActivityAt?: Date;
  @Prop({ default: 0 }) pushCount: number;
  createdAt?: Date;
  updatedAt?: Date;
}
export type ProjectDocument = HydratedDocument<Project>;
export const ProjectSchema = SchemaFactory.createForClass(Project);
ProjectSchema.index({ status: 1, eventId: 1, publishedAt: -1 });
ProjectSchema.index({ title: 'text', summary: 'text', tags: 'text' });

// Collection "webhook_deliveries": one row per GitHub delivery id → a redelivery is ignored (idempotency).
@Schema({ collection: 'webhook_deliveries', versionKey: false })
export class WebhookDelivery {
  @Prop({ required: true, unique: true }) deliveryId: string;
  @Prop({ required: true, index: true }) projectId: string;
  @Prop({ required: true }) event: string;
  @Prop({ default: () => new Date() }) receivedAt: Date;
}
export type WebhookDeliveryDocument = HydratedDocument<WebhookDelivery>;
export const WebhookDeliverySchema = SchemaFactory.createForClass(WebhookDelivery);
// Keep 30 days of delivery ids – enough to catch GitHub's redeliveries.
WebhookDeliverySchema.index({ receivedAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
