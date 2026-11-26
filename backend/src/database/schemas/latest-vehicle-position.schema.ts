import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type LatestVehiclePositionDocument =
  HydratedDocument<LatestVehiclePosition>;

@Schema({
  collection: 'latest_vehicle_positions',
  timestamps: true,
})
export class LatestVehiclePosition {

  @Prop({
    type: Types.ObjectId,
    required: true,
  })
  integrationId: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    required: true,
  })
  providerId: Types.ObjectId;

  @Prop({ required: true })
  externalVehicleId: string;

  @Prop({ required: true })
  latitude: number;

  @Prop({ required: true })
  longitude: number;

  @Prop({ default: 0 })
  speed: number;

  @Prop({ default: 0 })
  heading: number;

  @Prop()
  ignition?: boolean;

  @Prop({ required: true })
  gpsTime: Date;

  @Prop({ required: true })
  receivedAt: Date;
}

export const LatestVehiclePositionSchema =
  SchemaFactory.createForClass(LatestVehiclePosition);

LatestVehiclePositionSchema.index(
  {
    integrationId: 1,
    externalVehicleId: 1,
  },
  {
    unique: true,
  },
);