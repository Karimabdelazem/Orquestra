import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// Collection "interest_profiles": what a visitor told us they like.
@Schema({ collection: 'interest_profiles', timestamps: true, versionKey: false })
export class InterestProfile {
  @Prop({ required: true, unique: true }) userId: string;
  @Prop({ type: [String], default: [] }) categories: string[];
  @Prop({ type: [String], default: [] }) tags: string[];
  updatedAt?: Date;
}
export type InterestProfileDocument = HydratedDocument<InterestProfile>;
export const InterestProfileSchema = SchemaFactory.createForClass(InterestProfile);
