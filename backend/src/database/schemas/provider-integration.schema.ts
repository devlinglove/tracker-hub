import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';

export type ProviderIntegrationDocument =
  HydratedDocument<ProviderIntegration>;

export enum IntegrationStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ERROR = 'error',
  PAUSED = 'paused',
}

@Schema({
  timestamps: true,
  collection: 'provider_integrations',
})
export class ProviderIntegration {

  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'TrackerProvider',
    required: true,
    index: true,
  })
  providerId: Types.ObjectId;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  baseUrl: string;

  // { type, ...options, credentials: 'enc:v1:...' } — see CredentialCipherService
@Prop({
  type: MongooseSchema.Types.Mixed,
  required: true,
})
authentication: Record<string, any>;

@Prop({
  type: MongooseSchema.Types.Mixed,
  default: {},
})
endpoints: Record<string, any>;

@Prop({
  type: MongooseSchema.Types.Mixed,
  default: {},
})
settings: Record<string, any>;

@Prop({
  type: MongooseSchema.Types.Mixed,
  default: {
    enabled: true,
    intervalSeconds: 300,
  },
})
polling: {
  enabled: boolean;
  intervalSeconds: number;
};

  @Prop({
    enum: IntegrationStatus,
    default: IntegrationStatus.ACTIVE,
  })
  status: IntegrationStatus;

  @Prop()
  lastSuccessfulSyncAt?: Date;
}

export const ProviderIntegrationSchema =
  SchemaFactory.createForClass(ProviderIntegration);

ProviderIntegrationSchema.index({
  providerId: 1,
  name: 1,
});