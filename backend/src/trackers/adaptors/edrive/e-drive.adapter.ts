import { Injectable } from '@nestjs/common';
import { TrackerAdapter } from 'src/common/interfaces/tracker-adapter.interface';
import { TrackerIntegrationConfig } from 'src/common/interfaces/tracker-integration-config.interface';
import { TrackerLocation } from 'src/common/interfaces/tracker-location.interface';
import { EDriveClient } from './e-drive.client';
import { EDriveMapper } from './e-drive.mapper';


@Injectable()
export class EDriveAdapter implements TrackerAdapter {

  readonly adapterKey = 'company-a';

  constructor(
    private readonly edriveClient: EDriveClient,
  ) {}

  async fetchCurrentLocations(
    config: TrackerIntegrationConfig,
    externalVehicleIds?: string[],
  ): Promise<TrackerLocation[]> {

    const response =
      await this.edriveClient.getCurrentLocations(config);

    const locations = EDriveMapper.toTrackerLocations(response);

    if (!externalVehicleIds?.length) {
      return locations;
    }

    const vehicleIds = new Set(externalVehicleIds);

    return locations.filter((location) =>
      vehicleIds.has(location.externalVehicleId),
    );
  }
}