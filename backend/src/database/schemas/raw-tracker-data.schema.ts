import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';

export type RawTrackerDataDocument =
  HydratedDocument<RawTrackerData>;

@Schema({
  timestamps: true,
  collection: 'raw_tracker_data',
})
export class RawTrackerData {

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'ProviderIntegration',
    required: true,
  })
  integrationId: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'TrackerProvider',
    required: true,
  })
  providerId: Types.ObjectId;

  @Prop()
  externalVehicleId?: string;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    required: true,
  })
  payload: unknown;

  @Prop({ required: true })
  receivedAt: Date;

  @Prop()
  expireAt?: Date;
}

export const RawTrackerDataSchema =
  SchemaFactory.createForClass(RawTrackerData);

RawTrackerDataSchema.index({
  integrationId: 1,
  receivedAt: -1,
});

RawTrackerDataSchema.index(
  { expireAt: 1 },
  { expireAfterSeconds: 0 },
);