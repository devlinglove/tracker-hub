import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import {
  TrackerProvider,
  TrackerProviderSchema,
} from './schemas/tracker-provider.schema';

import {
  ProviderIntegration,
  ProviderIntegrationSchema,
} from './schemas/provider-integration.schema';

import {
  ProviderVehicle,
  ProviderVehicleSchema,
} from './schemas/provider-vehicle.schema';

import {
  VehiclePosition,
  VehiclePositionSchema,
} from './schemas/vehicle-position.schema';

import {
  LatestVehiclePosition,
  LatestVehiclePositionSchema,
} from './schemas/latest-vehicle-position.schema';

import {
  IntegrationSyncState,
  IntegrationSyncStateSchema,
} from './schemas/integration-sync-state.schema';

import {
  IntegrationLog,
  IntegrationLogSchema,
} from './schemas/integration-log.schema';

import {
  RawTrackerData,
  RawTrackerDataSchema,
} from './schemas/raw-tracker-data.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      {
        name: TrackerProvider.name,
        schema: TrackerProviderSchema,
      },
      {
        name: ProviderIntegration.name,
        schema: ProviderIntegrationSchema,
      },
      {
        name: ProviderVehicle.name,
        schema: ProviderVehicleSchema,
      },
      {
        name: VehiclePosition.name,
        schema: VehiclePositionSchema,
      },
      {
        name: LatestVehiclePosition.name,
        schema: LatestVehiclePositionSchema,
      },
      {
        name: IntegrationSyncState.name,
        schema: IntegrationSyncStateSchema,
      },
      {
        name: IntegrationLog.name,
        schema: IntegrationLogSchema,
      },
      {
        name: RawTrackerData.name,
        schema: RawTrackerDataSchema,
      },
    ]),
  ],

  exports: [MongooseModule],
})
export class DatabaseModule {}