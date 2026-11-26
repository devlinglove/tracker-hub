import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types, Schema as MongooseSchema } from 'mongoose';
import { AuthenticationType } from 'src/common/enums/authentication-type.enum';

// export type ProviderIntegrationDocument =
//   HydratedDocument<ProviderIntegration>;

// export enum IntegrationStatus {
//   ACTIVE = 'active',
//   INACTIVE = 'inactive',
//   ERROR = 'error',
//   PAUSED = 'paused',
// }

// @Schema({
//   timestamps: true,
//   collection: 'provider_integrations',
// })
// export class ProviderIntegration {

//   @Prop({
//     type: MongooseSchema.Types.ObjectId,
//     ref: 'TrackerProvider',
//     required: true,
//     index: true,
//   })
//   providerId: Types.ObjectId;

//   @Prop({ required: true })
//   name: string;

//   @Prop({ required: true })
//   baseUrl: string;

//   // { type, ...options, credentials: 'enc:v1:...' } — see CredentialCipherService
// @Prop({
//   type: MongooseSchema.Types.Mixed,
//   required: true,
// })
// authentication: Record<string, any>;

// @Prop({
//   type: MongooseSchema.Types.Mixed,
//   default: {},
// })
// endpoints: Record<string, any>;

// @Prop({
//   type: MongooseSchema.Types.Mixed,
//   default: {},
// })
// settings: Record<string, any>;

// @Prop({
//   type: MongooseSchema.Types.Mixed,
//   default: {
//     enabled: true,
//     intervalSeconds: 300,
//   },
// })
// polling: {
//   enabled: boolean;
//   intervalSeconds: number;
// };

//   @Prop({
//     enum: IntegrationStatus,
//     default: IntegrationStatus.ACTIVE,
//   })
//   status: IntegrationStatus;

//   @Prop()
//   lastSuccessfulSyncAt?: Date;
// }

// export const ProviderIntegrationSchema =
//   SchemaFactory.createForClass(ProviderIntegration);

// ProviderIntegrationSchema.index({
//   providerId: 1,
//   name: 1,
// });






export type ProviderIntegrationDocument =
  HydratedDocument<ProviderIntegration>;

export enum IntegrationStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ERROR = 'ERROR',
}

@Schema({ _id: false })
export class IntegrationPollingConfig {
  @Prop({ default: true })
  enabled: boolean;

  @Prop({ default: 300, min: 30 })
  intervalSeconds: number;
}

export const IntegrationPollingConfigSchema =
  SchemaFactory.createForClass(IntegrationPollingConfig);


@Schema({
  collection: 'provider_integrations',
  timestamps: true,
})
export class ProviderIntegration {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'TrackerProvider',
    required: true,
  })
  providerId: MongooseSchema.Types.ObjectId;

  @Prop({ required: true, trim: true })
  name: string;

  // Optional override if customer uses a different API URL
  @Prop({ trim: true })
  baseUrl?: string;

  // Credentials are encrypted before saving
  @Prop({
    required: true,
    enum: AuthenticationType,
  })
  authenticationType: AuthenticationType;

  @Prop({
    type: MongooseSchema.Types.Mixed,
    required: true,
    select: false,
  })
  credentials: Record<string, any>;

  @Prop({
    type: IntegrationPollingConfigSchema,
    default: () => ({
      enabled: true,
      intervalSeconds: 300,
    }),
  })
  polling: IntegrationPollingConfig;

  @Prop({ default: 'Asia/Karachi' })
  timezone: string;

  @Prop({
    enum: IntegrationStatus,
    default: IntegrationStatus.ACTIVE,
  })
  status: IntegrationStatus;

  @Prop()
  lastError?: string;

  @Prop()
  lastSyncedAt?: Date;

  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, any>;
}

export const ProviderIntegrationSchema =
  SchemaFactory.createForClass(ProviderIntegration);

ProviderIntegrationSchema.index({
  companyId: 1,
  providerId: 1,
});

ProviderIntegrationSchema.index({
  status: 1,
  'polling.enabled': 1,
});
