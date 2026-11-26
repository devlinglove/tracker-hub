import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';

export type IntegrationLogDocument =
  HydratedDocument<IntegrationLog>;

@Schema({
  timestamps: true,
  collection: 'integration_logs',
})
export class IntegrationLog {

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'ProviderIntegration',
    required: true,
    index: true,
  })
  integrationId: Types.ObjectId;

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'TrackerProvider',
    required: true,
  })
  providerId: Types.ObjectId;

  @Prop({ required: true })
  startedAt: Date;

  @Prop()
  completedAt?: Date;

  @Prop({
    enum: ['success', 'failed', 'partial'],
    required: true,
  })
  status: string;

  @Prop({ default: 0 })
  recordsFetched: number;

  @Prop({ default: 0 })
  recordsInserted: number;

  @Prop({ default: 0 })
  recordsUpdated: number;

  @Prop({ default: 0 })
  recordsFailed: number;

  @Prop()
  httpStatus?: number;

  @Prop()
  durationMs?: number;

  @Prop()
  errorMessage?: string;
}

export const IntegrationLogSchema =
  SchemaFactory.createForClass(IntegrationLog);

IntegrationLogSchema.index({
  integrationId: 1,
  startedAt: -1,
});