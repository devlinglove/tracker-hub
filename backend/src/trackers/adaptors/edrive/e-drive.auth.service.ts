import { HttpService } from "@nestjs/axios";
import { Injectable } from "@nestjs/common";
import { firstValueFrom } from "rxjs";
import { TrackerIntegrationConfig } from "src/common/interfaces/tracker-integration-config.interface";

@Injectable()
export class EDriveAuthService {
  private accessToken: string | null = null;
  private expiresAt = 0;

  constructor(private readonly http: HttpService) {}

  async getAccessToken(config: TrackerIntegrationConfig) {
    // Reuse token if it is still valid
    if (
      this.accessToken &&
      Date.now() < this.expiresAt - 60000
    ) {
      return this.accessToken;
    }

    const response = await firstValueFrom(
      this.http.post(
        `${config.baseUrl}/api/login`,
        {
          //username: config.authentication.username,
          //password: config.authentication.password,
        },
      ),
    );

    this.accessToken = response.data.access_token;

    this.expiresAt =
      Date.now() + response.data.expires_in * 1000;

    return this.accessToken;
  }
}