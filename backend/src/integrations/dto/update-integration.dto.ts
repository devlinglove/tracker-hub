import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateIntegrationDto } from './create-integration.dto';

/**
 * On update, credential fields left empty keep their stored values, so a
 * user can change e.g. the base URL without re-entering secrets.
 * Providers are edited through /providers, not here.
 */
export class UpdateIntegrationDto extends PartialType(
  OmitType(CreateIntegrationDto, ['provider'] as const),
) {}
