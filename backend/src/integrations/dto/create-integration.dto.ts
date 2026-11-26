import {
  IsBoolean,
  IsIn,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Min,
} from 'class-validator';

import { IntegrationStatus } from '../../database/schemas/provider-integration.schema';

export class CreateIntegrationDto {
  @IsMongoId()
  providerId: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsUrl({
    require_tld: false,
    require_protocol: true,
    protocols: ['http', 'https'],
  })
  baseUrl: string;

  @IsOptional()
  @IsIn(Object.values(IntegrationStatus))
  status?: IntegrationStatus;

  /**
   * Validated and normalised per auth type in normalizeAuthentication()
   * (trackers/auth/authentication.validator.ts).
   */
  @IsObject()
  authentication: Record<string, any>;

  @IsObject()
  @IsOptional()
  settings?: Record<string, any>;

  @IsBoolean()
  pollingEnabled: boolean;

  @IsNumber()
  @Min(10)
  @IsOptional()
  pollingIntervalSeconds?: number;
}
