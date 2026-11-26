
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { AuthenticationType } from 'src/common/enums/authentication-type.enum';
import { CredentialPlacement } from 'src/common/enums/credential-placement.enum';
import { HttpMethod } from 'src/common/enums/http-method.enum';
import { TokenConfig, TokenConfigSchema } from './provider/token-config.schema';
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

TrackerProviderSchema.index({ code: 1 }, { unique: true });
TrackerProviderSchema.index({ isActive: 1 });
