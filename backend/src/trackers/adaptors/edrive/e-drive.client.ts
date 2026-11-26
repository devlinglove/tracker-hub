import { Injectable } from '@nestjs/common';

import { TrackerIntegrationConfig } from '../../../common/interfaces/tracker-integration-config.interface';
import { TrackerHttpClient } from '../../clients/tracker-http.client';
import { EDriveLocationDto } from './dto/e-drive-location.dto';

@Injectable()
export class EDriveClient {
  constructor(private readonly http: TrackerHttpClient) {}

  /** Auth (login, token caching, refresh) is handled by TrackerHttpClient. */
  getCurrentLocations(config: TrackerIntegrationConfig) {
    const path =
      (config.settings?.locationsPath as string) || '/api/vehicles/locations';
    return this.http.get<EDriveLocationDto[]>(config, path);
  }
}
