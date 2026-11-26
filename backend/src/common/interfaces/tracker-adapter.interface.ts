import { TrackerLocation } from '../../common/interfaces/tracker-location.interface';

import { TrackerVehicle } from '../../common/interfaces/tracker-vehicle.interface';

import { TrackerIntegrationConfig } from './tracker-integration-config.interface';

export interface TrackerAdapter {

  readonly adapterKey: string;

  fetchVehicles?(
    config: TrackerIntegrationConfig,
  ): Promise<TrackerVehicle[]>;

  fetchCurrentLocations(
    config: TrackerIntegrationConfig,
    externalVehicleIds?: string[],
  ): Promise<TrackerLocation[]>;

  fetchHistoricalLocations?(
    config: TrackerIntegrationConfig,
    from: Date,
    to: Date,
    externalVehicleIds?: string[],
  ): Promise<TrackerLocation[]>;

}