import { IsMongoId, IsObject, IsOptional, IsUrl } from 'class-validator';

export class TestConnectionDto {
  @IsMongoId()
  providerId: string;

  @IsUrl({
    require_tld: false,
    require_protocol: true,
    protocols: ['http', 'https'],
  })
  baseUrl: string;

  @IsObject()
  authentication: Record<string, any>;

  /** When testing an existing integration, empty secrets fall back to the stored ones. */
  @IsOptional()
  @IsMongoId()
  integrationId?: string;

  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;
}
