import { Injectable } from '@nestjs/common';
import { TrackerAdapter } from 'src/common/interfaces/tracker-adapter.interface';
import { TrackerIntegrationConfig } from 'src/common/interfaces/tracker-integration-config.interface';
import { TrackerLocation } from 'src/common/interfaces/tracker-location.interface';
import { HetoMagnumClient } from './heto-magnum.client';
import { HetoMagnumMapper } from './heto-magnum.mapper';
import { TrackerVehicle } from 'src/common/interfaces/tracker-vehicle.interface';

@Injectable()
export class HetoMagnumAdapter implements TrackerAdapter {
  /** Set the provider's adapter key to this value. */
  readonly adapterKey = 'heto-magnum';

  constructor(private readonly client: HetoMagnumClient) {}

  async fetchCurrentLocations(
    config: TrackerIntegrationConfig,
    externalVehicleIds?: string[],
    licenseNums?: string[],
  ): Promise<TrackerLocation[]> {
    const items = await this.client.getCurrentLocations(config, licenseNums);
    const locations = HetoMagnumMapper.toTrackerLocations(
      items,
      config.timezone,
    );

    if (!externalVehicleIds?.length) return locations;
    const wanted = new Set(externalVehicleIds);
    return locations.filter((l) => wanted.has(l.externalVehicleId));
  }

  async fetchHistoricalLocations(
    config: TrackerIntegrationConfig,
    from: Date,
    to: Date,
    externalVehicleIds?: string[],
    licenseNums?: string[],
  ): Promise<TrackerLocation[]> {
    if (!licenseNums?.length) return [];
    const items = await this.client.getHistoricalLocations(
      config,
      from,
      to,
      licenseNums,
    );
    const locations = HetoMagnumMapper.toTrackerLocations(
      items,
      config.timezone,
    );

    if (!externalVehicleIds?.length) return locations;
    const wanted = new Set(externalVehicleIds);
    return locations.filter((l) => wanted.has(l.externalVehicleId));
  }

  /** Integration → provider → login endpoint → token. */
  getAuthToken(integrationId: string): Promise<string> {
    return this.client.getAuthToken(integrationId);
  }

  async fetchVehicles(
    config: TrackerIntegrationConfig,
  ): Promise<TrackerVehicle[]> {
    return this.client.fetchVehicles(config);
  }


}
