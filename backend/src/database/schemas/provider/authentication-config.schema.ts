import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { TokenConfig, TokenConfigSchema } from './token-config.schema';


export enum AuthenticationType {
  NONE = 'NONE',
  USERNAME_PASSWORD = 'USERNAME_PASSWORD',
  APP_CREDENTIALS = 'APP_CREDENTIALS',
  API_KEY = 'API_KEY',
}

export enum HttpMethod {
  GET = 'GET',
  POST = 'POST',
  PUT = 'PUT',
  PATCH = 'PATCH',
}

export enum CredentialPlacement {
  BODY = 'BODY',
  QUERY = 'QUERY',
  HEADER = 'HEADER',
}

export enum RequestPlacement {
  BODY = 'BODY',
  QUERY = 'QUERY',
}


@Schema({ _id: false })
export class AuthenticationConfig {
  @Prop({
    required: true,
    enum: AuthenticationType,
    default: AuthenticationType.NONE,
  })
  type: AuthenticationType;

  @Prop({ enum: HttpMethod })
  method?: HttpMethod;

  @Prop()
  endpoint?: string;

  @Prop({ enum: CredentialPlacement })
  credentialPlacement?: CredentialPlacement;

  // Username/password field mappings

  @Prop()
  usernameField?: string;

  @Prop()
  passwordField?: string;

  // App credentials field mappings

  @Prop()
  appIdField?: string;

  @Prop()
  appSecretField?: string;

  // API key configuration

  @Prop()
  apiKeyField?: string;

  @Prop({ enum: CredentialPlacement })
  apiKeyPlacement?: CredentialPlacement;

  @Prop()
  apiKeyHeaderName?: string;

  // Token configuration

  @Prop({ type: TokenConfigSchema })
  token?: TokenConfig;

  @Prop({ type: MongooseSchema.Types.Mixed })
  additionalHeaders?: Record<string, any>;
}

export const AuthenticationConfigSchema =
  SchemaFactory.createForClass(AuthenticationConfig);
