import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type VehiclePositionDocument =
  HydratedDocument<VehiclePosition>;

@Schema({
  collection: 'vehicle_positions',
  timestamps: true,
})
export class VehiclePosition {

  @Prop({
    type: Types.ObjectId,
    required: true,
    index: true,
  })
  integrationId: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    required: true,
    index: true,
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

  @Prop()
  altitude?: number;

  @Prop({ required: true })
  gpsTime: Date;

  @Prop({ required: true })
  receivedAt: Date;
}

export const VehiclePositionSchema =
  SchemaFactory.createForClass(VehiclePosition);

VehiclePositionSchema.index({
  integrationId: 1,
  externalVehicleId: 1,
  gpsTime: -1,
});

VehiclePositionSchema.index({
  providerId: 1,
  gpsTime: -1,
});