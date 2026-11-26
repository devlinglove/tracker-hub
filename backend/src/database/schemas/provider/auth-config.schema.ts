
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { AuthenticationType } from 'src/common/enums/authentication-type.enum';
import { CredentialPlacement } from 'src/common/enums/credential-placement.enum';
import { HttpMethod } from 'src/common/enums/http-method.enum';
import { TokenConfig, TokenConfigSchema } from './token-config.schema';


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

export const AuthenticationConfigSchema = SchemaFactory.createForClass(AuthenticationConfig);

