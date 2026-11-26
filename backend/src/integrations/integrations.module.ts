import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';

import {
  ProviderIntegration,
  ProviderIntegrationSchema,
} from '../database/schemas/provider-integration.schema';

import {
  TrackerProvider,
  TrackerProviderSchema,
} from '../database/schemas/tracker-provider.schema';

import {
  IntegrationSyncState,
  IntegrationSyncStateSchema,
} from '../database/schemas/integration-sync-state.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: ProviderIntegration.name,
        schema: ProviderIntegrationSchema,
      },
      {
        name: TrackerProvider.name,
        schema: TrackerProviderSchema,
      },
      {
        name: IntegrationSyncState.name,
        schema: IntegrationSyncStateSchema,
      },
    ]),
  ],
  controllers: [IntegrationsController],
  providers: [IntegrationsService],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}