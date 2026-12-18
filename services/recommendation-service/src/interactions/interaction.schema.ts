import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type InteractionType = 'view' | 'like';

// Collection "interactions": views and likes. A view is stored at most once per user/project/hour
// (bucket), so refreshing a page cannot inflate "trending".
@Schema({ collection: 'interactions', timestamps: { createdAt: true, updatedAt: false }, versionKey: false })
export class Interaction {
  @Prop({ required: true }) userId: string;
  @Prop({ required: true, index: true }) projectId: string;
  @Prop({ required: true, enum: ['view', 'like'] }) type: InteractionType;
  @Prop({ required: true }) bucket: string; // "2026-12-13T10" for views, "like" for likes
  @Prop({ index: true }) createdAt?: Date;
}
export type InteractionDocument = HydratedDocument<Interaction>;
export const InteractionSchema = SchemaFactory.createForClass(Interaction);
InteractionSchema.index({ userId: 1, projectId: 1, type: 1, bucket: 1 }, { unique: true });
