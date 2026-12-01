import { Type } from 'class-transformer';
import {
  IsEnum,
  IsMongoId,
  IsObject,
  IsOptional,
  IsUrl,
  ValidateNested,
} from 'class-validator';
import { AuthenticationType } from '../../common/enums/authentication-type.enum';
import { CreateProviderDto } from '../../providers/dto/create-provider.dto';

export class TestConnectionDto {
  /** Saved provider. Send this or `provider`, not both. */
  @IsOptional()
  @IsMongoId()
  providerId?: string;

  /** Unsaved provider settings, to test before anything is created. */
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateProviderDto)
  provider?: CreateProviderDto;

  /** Optional override of the provider's baseUrl. */
  @IsOptional()
  @IsUrl({
    require_tld: false,
    require_protocol: true,
    protocols: ['http', 'https'],
  })
  baseUrl?: string;

  /** Defaults to the provider's authentication.type and must match it. */
  @IsOptional()
  @IsEnum(AuthenticationType)
  authenticationType?: AuthenticationType;

  @IsOptional()
  @IsObject()
  credentials?: Record<string, string>;

  /** When testing an existing integration, empty secrets fall back to the stored ones. */
  @IsOptional()
  @IsMongoId()
  integrationId?: string;
}
