
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';

export type IntegrationAuthStateDocument =
  HydratedDocument<IntegrationAuthState>;

@Schema({
  collection: 'integration_auth_states',
  timestamps: true,
})
export class IntegrationAuthState {
  @Prop({
    type: MongooseSchema.Types.ObjectId,
    ref: 'ProviderIntegration',
    required: true,
    unique: true,
  })
  integrationId: MongooseSchema.Types.ObjectId;

  @Prop({ select: false })
  accessToken?: string;

  @Prop({ select: false })
  refreshToken?: string;

  @Prop()
  tokenType?: string;

  @Prop()
  expiresAt?: Date;

  @Prop()
  lastAuthenticatedAt?: Date;

  @Prop()
  lastRefreshedAt?: Date;

  @Prop({ default: 'VALID' })
  status: string;
}

export const IntegrationAuthStateSchema =
  SchemaFactory.createForClass(IntegrationAuthState);

IntegrationAuthStateSchema.index(
  { integrationId: 1 },
  { unique: true },
);
