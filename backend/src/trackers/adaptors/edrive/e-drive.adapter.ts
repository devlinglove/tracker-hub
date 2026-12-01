import { Injectable } from '@nestjs/common';
import { TrackerAdapter } from 'src/common/interfaces/tracker-adapter.interface';
import { TrackerIntegrationConfig } from 'src/common/interfaces/tracker-integration-config.interface';
import { TrackerLocation } from 'src/common/interfaces/tracker-location.interface';
import { EDriveClient, EDriveLoginResponse } from './e-drive.client';
import { EDriveMapper } from './e-drive.mapper';
import { TrackerVehicle } from 'src/common/interfaces/tracker-vehicle.interface';
import { config } from 'process';


@Injectable()
export class EDriveAdapter implements TrackerAdapter {

  /** Set the provider's adapter key to this value. */
  readonly adapterKey = 'e-drive';

  constructor(
    private readonly edriveClient: EDriveClient,
  ) {}

  async fetchCurrentLocations(
    config: TrackerIntegrationConfig,
    externalVehicleIds?: string[],
    licenseNums?: string[],
  ): Promise<TrackerLocation[]> {

    // eDrive takes vehicle registration numbers (e.g. C-2715) in the URL.
    const response = await this.edriveClient.getCurrentLocations(
      config,
      licenseNums?.length ? licenseNums : externalVehicleIds,
    );

    const locations = EDriveMapper.toTrackerLocations(response);

    if (!externalVehicleIds?.length) {
      return locations;
    }

    const vehicleIds = new Set(externalVehicleIds);

    return locations.filter((location) =>
      vehicleIds.has(location.externalVehicleId),
    );
  }

  async fetchVehicles(config: TrackerIntegrationConfig): Promise<TrackerVehicle[]> {
    return this.edriveClient.fetchVehicles(config);
  }


  async getAuthToken(integrationId: string): Promise<string> {
    const response = await this.edriveClient.getAuthToken(integrationId);
    return response.token;
  }



}