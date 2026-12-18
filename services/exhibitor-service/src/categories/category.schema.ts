import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// Collection "categories": the project categories of one event (AI, Health, ...).
@Schema({ collection: 'categories', timestamps: true, versionKey: false })
export class Category {
  @Prop({ required: true, index: true }) eventId: string;
  @Prop({ required: true, trim: true, maxlength: 60 }) name: string;
  @Prop({ required: true }) slug: string;
  @Prop({ trim: true, maxlength: 200 }) description?: string;
}
export type CategoryDocument = HydratedDocument<Category>;
export const CategorySchema = SchemaFactory.createForClass(Category);
CategorySchema.index({ eventId: 1, slug: 1 }, { unique: true });
