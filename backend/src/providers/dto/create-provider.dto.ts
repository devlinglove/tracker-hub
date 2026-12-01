import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { AuthenticationType } from '../../common/enums/authentication-type.enum';
import { CredentialPlacement } from '../../common/enums/credential-placement.enum';
import { HttpMethod } from '../../common/enums/http-method.enum';
import { RequestPlacement } from '../../common/enums/request-placement.enum';

// ---- authentication ---------------------------------------------------------

export class TokenConfigDto {
  /** Dot path to the access token in the login response, e.g. data.token */
  @IsString()
  @IsNotEmpty()
  responsePath: string;

  /** Authorization prefix. Empty string sends the raw token. */
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  expiresInPath?: string;

  @IsOptional()
  @IsString()
  refreshTokenPath?: string;

  @IsOptional()
  @IsString()
  refreshEndpoint?: string;

  @IsOptional()
  @IsEnum(HttpMethod)
  refreshMethod?: HttpMethod;
}

export class AuthenticationConfigDto {
  @IsEnum(AuthenticationType)
  type: AuthenticationType;

  /** Login/token request. Leave empty to send credentials on every request. */
  @IsOptional()
  @IsEnum(HttpMethod)
  method?: HttpMethod;

  @IsOptional()
  @IsString()
  endpoint?: string;

  @IsOptional()
  @IsEnum(CredentialPlacement)
  credentialPlacement?: CredentialPlacement;

  @IsOptional()
  @IsString()
  usernameField?: string;

  @IsOptional()
  @IsString()
  passwordField?: string;

  @IsOptional()
  @IsString()
  appIdField?: string;

  @IsOptional()
  @IsString()
  appSecretField?: string;

  @IsOptional()
  @IsString()
  apiKeyField?: string;

  @IsOptional()
  @IsEnum(CredentialPlacement)
  apiKeyPlacement?: CredentialPlacement;

  @IsOptional()
  @IsString()
  apiKeyHeaderName?: string;

  /** Required when `endpoint` is set: tells the backend where the token is. */
  @ValidateIf((o: AuthenticationConfigDto) => Boolean(o.endpoint) || o.token != null)
  @IsDefined({ message: 'authentication.token is required when authentication.endpoint is set' })
  @ValidateNested()
  @Type(() => TokenConfigDto)
  token?: TokenConfigDto;

  @IsOptional()
  @IsObject()
  additionalHeaders?: Record<string, string>;
}

// ---- endpoints --------------------------------------------------------------

export class EndpointRequestConfigDto {
  @IsOptional()
  @IsEnum(RequestPlacement)
  placement?: RequestPlacement;

  @IsOptional()
  @IsObject()
  parameters?: Record<string, any>;

  @IsOptional()
  @IsObject()
  headers?: Record<string, any>;

  @IsOptional()
  @IsObject()
  body?: Record<string, any>;
}

export class EndpointResponseConfigDto {
  @IsOptional()
  @IsString()
  dataPath?: string;

  @IsOptional()
  @IsString()
  paginationPath?: string;

  @IsOptional()
  @IsString()
  totalPath?: string;
}

export class ProviderEndpointConfigDto {
  @IsEnum(HttpMethod)
  method: HttpMethod;

  @IsString()
  @IsNotEmpty()
  path: string;

  @IsOptional()
  @IsBoolean()
  authRequired?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => EndpointRequestConfigDto)
  request?: EndpointRequestConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => EndpointResponseConfigDto)
  response?: EndpointResponseConfigDto;
}

export class ProviderEndpointsDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => ProviderEndpointConfigDto)
  vehicles?: ProviderEndpointConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProviderEndpointConfigDto)
  locations?: ProviderEndpointConfigDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ProviderEndpointConfigDto)
  history?: ProviderEndpointConfigDto;
}

// ---- provider ---------------------------------------------------------------

export class CreateProviderDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  /** Stored uppercase. */
  @IsString()
  @Matches(/^[A-Za-z0-9_-]+$/)
  code: string;

  @IsString()
  @IsNotEmpty()
  adapterKey: string;

  @IsUrl({
    require_tld: false,
    require_protocol: true,
    protocols: ['http', 'https'],
  })
  baseUrl: string;

  @ValidateNested()
  @Type(() => AuthenticationConfigDto)
  authentication: AuthenticationConfigDto;

  /** Saved for the provider's adapter; test-connection does not call them. */
  @ValidateNested()
  @Type(() => ProviderEndpointsDto)
  endpoints: ProviderEndpointsDto;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
