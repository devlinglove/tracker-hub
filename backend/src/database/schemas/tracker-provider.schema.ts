import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type TrackerProviderDocument = HydratedDocument<TrackerProvider>;

@Schema({ timestamps: true, collection: 'tracker_providers' })
export class TrackerProvider {

  @Prop({
    required: true,
    trim: true,
  })
  name: string;

  @Prop({
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  })
  code: string;

  @Prop()
  description?: string;

  @Prop({
    required: true,
    trim: true,
  })
  adapterKey: string;

  @Prop({
    type: Object,
    default: {},
  })
  capabilities: {
    vehicleList?: boolean;
    currentLocation?: boolean;
    historicalLocation?: boolean;
    webhooks?: boolean;
  };

  @Prop({ default: true })
  isActive: boolean;
}

export const TrackerProviderSchema = SchemaFactory.createForClass(TrackerProvider);