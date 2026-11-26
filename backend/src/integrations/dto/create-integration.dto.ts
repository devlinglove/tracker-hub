import {
  IsBoolean,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateIntegrationDto {
  @IsMongoId()
  providerId: string;

  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  baseUrl: string;

  @IsString()
  @IsOptional()
  status?: string;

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