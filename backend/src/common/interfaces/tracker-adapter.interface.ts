import { TrackerLocation } from '../../common/interfaces/tracker-location.interface';

import { TrackerVehicle } from '../../common/interfaces/tracker-vehicle.interface';

import { TrackerIntegrationConfig } from './tracker-integration-config.interface';

export interface TrackerAdapter {

  readonly adapterKey: string;

  fetchVehicles(
    config: TrackerIntegrationConfig,
  ): Promise<TrackerVehicle[]>;

  /** licenseNums: saved vehicles' license numbers, for providers that need them in the request. */
  fetchCurrentLocations(
    config: TrackerIntegrationConfig,
    externalVehicleIds?: string[],
    licenseNums?: string[],
  ): Promise<TrackerLocation[]>;

  fetchHistoricalLocations?(
    config: TrackerIntegrationConfig,
    from: Date,
    to: Date,
    externalVehicleIds?: string[],
    licenseNums?: string[],
  ): Promise<TrackerLocation[]>;


  /** Loads the integration and its provider, calls the login endpoint, returns the token. */
  getAuthToken(integrationId: string): Promise<string>;

}