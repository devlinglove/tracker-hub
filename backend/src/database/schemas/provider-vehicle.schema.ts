import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';

export type ProviderVehicleDocument =
  HydratedDocument<ProviderVehicle>;

@Schema({
  timestamps: true,
  collection: 'provider_vehicles',
})
export class ProviderVehicle {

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

  @Prop({ required: true })
  externalVehicleId: string;

  @Prop({ required: true, index: true })
  licenseNum: string;

  @Prop()
  imei?: string;

  @Prop({ default: true })
  isActive: boolean;
}

export const ProviderVehicleSchema =
  SchemaFactory.createForClass(ProviderVehicle);

ProviderVehicleSchema.index(
  {
    integrationId: 1,
    externalVehicleId: 1,
  },
  { unique: true },
);