import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';

export class CreateProviderDto {

  @IsString()
  name: string;

  @IsString()
  @Matches(/^[a-z0-9-]+$/)
  code: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  adapterKey: string;

  @IsOptional()
  capabilities?: {
    vehicleList?: boolean;
    currentLocation?: boolean;
    historicalLocation?: boolean;
    webhooks?: boolean;
  };

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}