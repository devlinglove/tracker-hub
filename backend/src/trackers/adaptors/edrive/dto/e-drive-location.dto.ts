import {
  IsString,
  IsNumber,
  IsOptional,
  IsBoolean,
} from 'class-validator';
import { Type } from 'class-transformer';

export class EDriveLocationDto {
  @IsString()
  vehRegNo: string;

  @IsNumber()
  @Type(() => Number)
  veh_id: number;

  @IsNumber()
  @Type(() => Number)
  lat: number;

  @IsNumber()
  @Type(() => Number)
  lng: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  speed?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  heading?: number;

  @IsOptional()
  @IsBoolean()
  ignition?: boolean;

  @IsString()
  recDateTime: string;

  @IsOptional()
  @IsNumber()
  refDist?: number;

  @IsOptional()
  @IsString()
  refLoc?: string;

  @IsOptional()
  @IsString()
  accStatus?: string;

  @IsOptional()
  @IsString()
  drivingStatus?: string;

  @IsOptional()
  @IsString()
  driver?: string;

  @IsOptional()
  @IsNumber()
  temperature?: number;

  @IsOptional()
  @IsString()
  Imoblize?: string;
}