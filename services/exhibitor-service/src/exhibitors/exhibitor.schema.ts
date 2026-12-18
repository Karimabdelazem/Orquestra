import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// Collection "exhibitors": the public profile of a student team / company that shows projects.
@Schema({ collection: 'exhibitors', timestamps: true, versionKey: false })
export class Exhibitor {
  @Prop({ required: true, unique: true }) userId: string; // JWT sub
  @Prop() organizationId?: string;
  @Prop({ required: true, trim: true, maxlength: 80 }) displayName: string;
  @Prop({ trim: true, maxlength: 600 }) bio?: string;
  @Prop() website?: string;
  @Prop() logoUrl?: string;
  @Prop() contactEmail?: string;
}
export type ExhibitorDocument = HydratedDocument<Exhibitor>;
export const ExhibitorSchema = SchemaFactory.createForClass(Exhibitor);
