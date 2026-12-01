import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { AuthenticationConfig, AuthenticationConfigSchema } from './provider/auth-config.schema';
import { ProviderEndpoints, ProviderEndpointsSchema } from './provider/provider-endpoints.schema';

export type TrackerProviderDocument = HydratedDocument<TrackerProvider>;

@Schema({
  collection: 'tracker_providers',
  timestamps: true,
})
export class TrackerProvider {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
  })
  code: string;

  @Prop({ required: true, trim: true })
  adapterKey: string;

  @Prop({ required: true, trim: true })
  baseUrl: string;

  @Prop({
    type: AuthenticationConfigSchema,
    required: true,
  })
  authentication: AuthenticationConfig;

  /** Saved for the provider's adapter; test-connection does not call them. */
  @Prop({
    type: ProviderEndpointsSchema,
    required: true,
  })
  endpoints: ProviderEndpoints;

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  description?: string;

  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, any>;
}

export const TrackerProviderSchema =
  SchemaFactory.createForClass(TrackerProvider);

TrackerProviderSchema.index({ isActive: 1 });
