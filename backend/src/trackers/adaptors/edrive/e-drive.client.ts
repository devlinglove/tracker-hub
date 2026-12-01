// import { Injectable } from '@nestjs/common';

// import { TrackerIntegrationConfig } from '../../../common/interfaces/tracker-integration-config.interface';
// import { TrackerHttpClient } from '../../clients/tracker-http.client';
// import { EDriveLocationDto } from './dto/e-drive-location.dto';

// const DEFAULT_LOCATIONS_PATH = '/api/vehicles/locations';

// @Injectable()
// export class EDriveClient {
//   constructor(private readonly http: TrackerHttpClient) {}



//   getCurrentLocations(config: TrackerIntegrationConfig) {
//     const endpoint = config.endpoints?.locations;
//     if (endpoint) {
//       return this.http.callEndpoint<EDriveLocationDto[]>(config, endpoint);
//     }
//     return this.http.get<EDriveLocationDto[]>(config, DEFAULT_LOCATIONS_PATH);
//   }

// }



import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { firstValueFrom } from 'rxjs';

import { TrackerIntegrationConfig } from '../../../common/interfaces/tracker-integration-config.interface';
import { AuthenticationType } from '../../../common/enums/authentication-type.enum';
import { CredentialPlacement } from '../../../common/enums/credential-placement.enum';
import { HttpMethod } from '../../../common/enums/http-method.enum';
import { ProviderIntegration } from '../../../database/schemas/provider-integration.schema';
import { TrackerProvider } from '../../../database/schemas/tracker-provider.schema';
import { TrackerHttpClient } from '../../clients/tracker-http.client';
import { CredentialCipherService } from '../../auth/credential-cipher.service';
import { getPath } from '../../auth/authentication.validator';

import { TrackerVehicle } from 'src/common/interfaces/tracker-vehicle.interface';
import { EDriveLocationDto } from './dto/e-drive-location.dto';
import { EDriveVehicleGroupDto } from './dto/e-drive-vehicle.dto';
import { EDriveVehicleMapper } from './e-drive.mapper';

export type EDriveLoginResponse = {
  token: string;
  userId: string;
};

@Injectable()
export class EDriveClient {
  constructor(
    private readonly http: TrackerHttpClient,
    private readonly httpService: HttpService,
    private readonly cipher: CredentialCipherService,
    @InjectModel(ProviderIntegration.name)
    private readonly integrationModel: Model<ProviderIntegration>,
    @InjectModel(TrackerProvider.name)
    private readonly providerModel: Model<TrackerProvider>,
  ) { }

  async getAuthToken(integrationId: string): Promise<EDriveLoginResponse> {
    // 1. Integration
    const integration = await this.integrationModel
      .findById(integrationId)
      .select('+credentials')
      .lean();

    if (!integration) {
      throw new NotFoundException(`Integration ${integrationId} not found`);
    }

    // 2. Provider
    const provider = await this.providerModel
      .findById(integration.providerId)
      .lean();
    if (!provider) {
      throw new NotFoundException(
        `Provider of integration ${integrationId} not found`,
      );
    }

    // 3. Login settings from the provider
    const auth = provider.authentication;
    if (!auth?.endpoint) {
      throw new BadRequestException(
        `Provider ${provider.name} has no login endpoint (authentication.endpoint)`,
      );
    }

    const credentials = this.cipher.toRuntime(integration.credentials)

    // const loginFields: Record<string, string> =  auth.type === AuthenticationType.USERNAME_PASSWORD
    //     ? {
    //         [auth.usernameField || 'username']: credentials.username ?? '',
    //         [auth.passwordField || 'password']: credentials.password ?? '',
    //       }
    //     : {
    //         [auth.usernameField || 'username']: credentials.username ?? '',
    //         [auth.passwordField || 'password']: credentials.password ?? '',
    //       };

    // const method = auth.method ?? HttpMethod.POST;
    //const placement = auth.credentialPlacement ?? (method === HttpMethod.GET ? CredentialPlacement.QUERY : CredentialPlacement.BODY);



    // const payload = {
    //   [auth.usernameField || 'username']: credentials.username ?? '',
    //   [auth.passwordField || 'password']: credentials.password ?? '',
    // };

    const resPath = auth.token?.responsePath;

    if (!resPath) {
      throw new BadGatewayException(
        'Token response path is not configured',
      );
    }


    let route = `${provider.baseUrl}${auth?.endpoint}/${credentials.username}/${credentials.password}`

    let token: string = ''

    try {

      const response = await firstValueFrom(
        this.httpService.post(route, {
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      );

      if (response.data) {
        token = response.data.token
      }

      if (typeof token !== 'string' || !token) {
        throw new BadGatewayException(
          `Login response has no token at "${resPath}": ${JSON.stringify(response.data).slice(0, 300)}`,
        );
      }

      return { userId: response.data.usrId, token: token };

    } catch (error) {
      console.error('Token API Error:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Live locations for several vehicles in one GET call:
   *   {baseUrl}{locations.path}/{vehRegNo1,vehRegNo2,...}/{token}
   * e.g. {{url}}/ios//locationVehLiveTrackingMultiple/C-2715,C-2966/{{token}}
   *
   */
  async getCurrentLocations(
    config: TrackerIntegrationConfig,
    vehRegNos?: string[],
  ): Promise<EDriveLocationDto[]> {
    const savedEndpoint = config.endpoints?.locations;
    if (!savedEndpoint?.path) {
      throw new BadGatewayException('eDrive provider has no locations endpoint saved');
    }

    const regNos = (vehRegNos ?? []).map((v) => v?.trim()).filter(Boolean);
    if (!regNos.length) return [];

    const { token } = await this.getAuthToken(config.integrationId);

    const vehiclesSegment = regNos.map(encodeURIComponent).join(',');
    const tokenSegment = encodeURIComponent(token);
    const path = savedEndpoint.path;


    let route = `${config.baseUrl}${path}/${vehiclesSegment}/${tokenSegment}`

    try {
      const response = await firstValueFrom(
        this.httpService.post(route, {
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const data = response.data;
      if (Array.isArray(data)) return data;
      if (data && typeof data === 'object' && Array.isArray(data.data)) {
        return data.data;
      }
      throw new BadGatewayException(
        `eDrive locations returned an unexpected response: ${JSON.stringify(data).slice(0, 300)}`,
      );
    } catch (error) {
      console.error('eDrive Locations API Error:', error.response?.data || error.message);
      throw error;
    }
  }

  async getHistoricalLocations(
    config: TrackerIntegrationConfig,
    from: Date,
    to: Date,
    licenseNums: string[],
  ): Promise<EDriveLocationDto[]> {

    const savedEndpoint = config.endpoints?.locations;
    if (!savedEndpoint?.path) {
      throw new BadGatewayException('eDrive provider has no locations endpoint saved');
    }

    const regNos = (licenseNums ?? []).map((v) => v?.trim()).filter(Boolean);
    if (!regNos.length) return [];

    const { token } = await this.getAuthToken(config.integrationId);

    const vehiclesSegment = regNos.map(encodeURIComponent).join(',');
    const tokenSegment = encodeURIComponent(token);
    const path = savedEndpoint.path;


    let route = `${config.baseUrl}${path}/${vehiclesSegment}/${tokenSegment}`

    try {
      const response = await firstValueFrom(
        this.httpService.post(route, {
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const data = response.data;
      if (Array.isArray(data)) return data;
      if (data && typeof data === 'object' && Array.isArray(data.data)) {
        return data.data;
      }
      throw new BadGatewayException(
        `eDrive locations returned an unexpected response: ${JSON.stringify(data).slice(0, 300)}`,
      );
    } catch (error) {
      console.error('eDrive Locations API Error:', error.response?.data || error.message);
      throw error;
    }
  }

  /**
   * Vehicle list:
   *   {baseUrl}{vehicles.path}/{userId}/{token}
   * userId and token both come from the login response, so login always runs.
   * Response: a flat list of rows { groupId, groupName, vehId, vehRegNo, ... }.
   */
  async fetchVehicles(config: TrackerIntegrationConfig): Promise<TrackerVehicle[]> {
    const endpoint = config.endpoints?.vehicles;
    if (!endpoint?.path) {
      throw new BadGatewayException('eDrive provider has no vehicles endpoint saved');
    }

    const { userId, token } = await this.getAuthToken(config.integrationId);
    if (!userId) {
      throw new BadGatewayException('eDrive login response has no user id (usrId)');
    }

    const path = endpoint.path.replace(/\/+$/, '');
    const route = `${config.baseUrl}${path}/${encodeURIComponent(userId)}/${encodeURIComponent(token)}`;

    try {
      const response = await firstValueFrom(
        this.httpService.post(route, null, {
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const data = response.data;
      const items: EDriveVehicleGroupDto[] = Array.isArray(data) ? data : []

      if (!Array.isArray(data)) {
        throw new BadGatewayException(
          `eDrive vehicles returned an unexpected response: ${JSON.stringify(data).slice(0, 300)}`,
        );
      }

      return EDriveVehicleMapper.toTrackerVehicles(items);

    } catch (error) {
      console.error('eDrive Vehicle API Error:', error.response?.data || error.message);
      throw error;
    }
  }


}
