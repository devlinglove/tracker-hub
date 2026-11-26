import { HttpService } from "@nestjs/axios";
import { Injectable } from "@nestjs/common";
import { EDriveAuthService } from "./e-drive.auth.service";
import { TrackerIntegrationConfig } from "src/common/interfaces/tracker-integration-config.interface";
import { firstValueFrom } from "rxjs";

@Injectable()
export class EDriveClient {
  constructor(
    private readonly http: HttpService,
    private readonly authService: EDriveAuthService,
  ) {}

  async getLocations(config: TrackerIntegrationConfig) {
    const token = await this.authService.getAccessToken(config);

    const response = await firstValueFrom(
      this.http.get(
        `${config.baseUrl}/api/vehicles/locations`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      ),
    );

    return response.data;
  }
}