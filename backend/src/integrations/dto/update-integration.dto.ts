import { PartialType } from '@nestjs/mapped-types';
import { CreateIntegrationDto } from './create-integration.dto';

/**
 * On update, credential fields left empty keep their stored values, so a
 * user can change e.g. the base URL without re-entering secrets.
 */
export class UpdateIntegrationDto extends PartialType(CreateIntegrationDto) {}
