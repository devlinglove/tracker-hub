import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  ValidateNested,
} from 'class-validator';

import { IntegrationStatus } from '../../database/schemas/provider-integration.schema';
import { AuthenticationType } from '../../common/enums/authentication-type.enum';
import { CreateProviderDto } from '../../providers/dto/create-provider.dto';

export const MIN_POLLING_INTERVAL_SECONDS = 30;

export class IntegrationPollingDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(MIN_POLLING_INTERVAL_SECONDS)
  intervalSeconds?: number;
}

export class CreateIntegrationDto {
  /** Existing provider. Send this or `provider`, not both. */
  @IsOptional()
  @IsMongoId()
  providerId?: string;

  /**
   * New provider, created together with the integration. If the integration
   * can't be saved, the provider is removed again.
   */
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateProviderDto)
  provider?: CreateProviderDto;

  @IsString()
  @IsNotEmpty()
  name: string;

  /** Optional override of the provider's baseUrl. */
  @IsOptional()
  @IsUrl({
    require_tld: false,
    require_protocol: true,
    protocols: ['http', 'https'],
  })
  baseUrl?: string;

  /**
   * Defaults to the provider's authentication.type and must match it.
   */
  @IsOptional()
  @IsEnum(AuthenticationType)
  authenticationType?: AuthenticationType;

  /**
   * Secret values for the auth type:
   *   USERNAME_PASSWORD → { username, password }
   *   APP_CREDENTIALS   → { appId, appSecret }
   *   API_KEY           → { apiKey }
   *   NONE              → omit
   * Checked in normalizeCredentials() (trackers/auth/authentication.validator.ts).
   */
  @IsOptional()
  @IsObject()
  credentials?: Record<string, string>;

  @IsOptional()
  @ValidateNested()
  @Type(() => IntegrationPollingDto)
  polling?: IntegrationPollingDto;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  timezone?: string;

  @IsOptional()
  @IsEnum(IntegrationStatus)
  status?: IntegrationStatus;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
