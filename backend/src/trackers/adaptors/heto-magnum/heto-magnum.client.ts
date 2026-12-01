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
import {
  HetoMagnumLocationDto,
  HetoMagnumResponse,
} from './dto/heto-magnum-location.dto';
import { TrackerVehicle } from 'src/common/interfaces/tracker-vehicle.interface';
import { HetoMagnumVehicleDto } from './dto/heto-magnum-vehicle.dto';
import { HetoMagnumVehicleMapper, formatLocalTime } from './heto-magnum.mapper';

@Injectable()
export class HetoMagnumClient {
  constructor(
    private readonly http: TrackerHttpClient,
    private readonly httpService: HttpService,
    private readonly cipher: CredentialCipherService,
    @InjectModel(ProviderIntegration.name)
    private readonly integrationModel: Model<ProviderIntegration>,
    @InjectModel(TrackerProvider.name)
    private readonly providerModel: Model<TrackerProvider>,
  ) {}

  /**
   * Gets an access token for an integration:
   *   1. load the integration (with its encrypted credentials)
   *   2. load its provider
   *   3. read the login settings from provider.authentication
   *   4. call the provider's login endpoint with the integration's credentials
   *   5. return the token found at provider.authentication.token.responsePath
   */
  async getAuthToken(integrationId: string): Promise<string> {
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

    // if (!auth.token?.responsePath) {
    //   throw new BadRequestException(
    //     `Provider ${provider.name} has no token path (authentication.token.responsePath)`,
    //   );
    // }

    // Integration's credentials (stored encrypted), renamed to the
    // provider's field names.
    
    //const credentials = this.cipher.toRuntime(integration.credentials);

    const credentials = integration.credentials as any;

    const loginFields: Record<string, string> =
      auth.type === AuthenticationType.APP_CREDENTIALS
        ? {
            [auth.appIdField || 'appId']: credentials.appId ?? '',
            [auth.appSecretField || 'appSecret']: credentials.appSecret ?? '',
          }
        : {
            [auth.usernameField || 'username']: credentials.username ?? '',
            [auth.passwordField || 'password']: credentials.password ?? '',
          };

    const method = auth.method ?? HttpMethod.POST;
    const placement = auth.credentialPlacement ?? (method === HttpMethod.GET ? CredentialPlacement.QUERY : CredentialPlacement.BODY);

    let route = `${provider.baseUrl}${auth?.endpoint}`

    const payload = {
      [auth.appIdField || 'appId']: credentials.appId ?? '',
      [auth.appSecretField || 'appSecret']: credentials.appSecret ?? '',
    };

    const resPath = auth.token?.responsePath;

      if (!resPath) {
        throw new BadGatewayException(
          'Token response path is not configured',
        );
      }

    let token: string = ''

    try {

      const response = await firstValueFrom(
        this.httpService.post(route, payload, {
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      );

      if(response.data){
        token = response.data.data.Authorization
      }

      if (typeof token !== 'string' || !token) {
        throw new BadGatewayException(
          `Login response has no token at "${resPath}": ${JSON.stringify(response.data).slice(0, 300)}`,
        );
      }

      return token;

    } catch (error) {
      console.error('Token API Error:', error.response?.data || error.message);

      throw error;
    }

    //return token;
  }

  /**
   * Calls the locations endpoint saved on the provider. Auth (login, token
   * caching, retry on 401) is handled by TrackerHttpClient.
   *
   * Works whether or not the provider's response data path is set to
   * "data": a list is used as-is, the { code, message, data } wrapper is
   * checked and unwrapped.
   */
  async getCurrentLocations(
    config: TrackerIntegrationConfig,
    licenseNums?: string[],
  ): Promise<HetoMagnumLocationDto[]> {
    const savedEndpoint = config.endpoints?.locations;
    if (!savedEndpoint?.path) {
      throw new BadGatewayException(
        'Heto Magnum provider has no locations endpoint saved',
      );
    }

    // Saved body + the vehicles' license numbers.
    const endpoint = licenseNums?.length
      ? {
          ...savedEndpoint,
          request: {
            ...savedEndpoint.request,
            body: { ...(savedEndpoint.request?.body ?? {}), licenseNums },
          },
        }
      : savedEndpoint;

    const result = await this.http.callEndpoint<HetoMagnumLocationDto[] | HetoMagnumResponse<HetoMagnumLocationDto[]>>(config, endpoint);

    if (Array.isArray(result)) return result;

    if (!result || typeof result !== 'object') {
      throw new BadGatewayException(
        'Heto Magnum returned an empty or non-JSON response',
      );
    }
    if (result.code !== 200) {
      throw new BadGatewayException(
        `Heto Magnum returned code ${result.code}: ${result.message ?? 'no message'}`,
      );
    }
    return Array.isArray(result.data) ? result.data : [];
  }

  /**
   * Calls the history endpoint saved on the provider with:
   *   { startDate, endDate, licenseNums, interval }
   * Dates are "YYYY-MM-DD HH:mm:ss" in the integration's timezone.
   * `interval` comes from the saved body (default 30).
   */
  async getHistoricalLocations(
    config: TrackerIntegrationConfig,
    from: Date,
    to: Date,
    licenseNums: string[],
  ): Promise<HetoMagnumLocationDto[]> {
    const savedEndpoint = config.endpoints?.locations;
    
    if (!savedEndpoint?.path) {
      throw new BadGatewayException(
        'Heto Magnum provider has no history endpoint saved',
      );
    }

    
    let route = `${config.baseUrl}${savedEndpoint?.path}`

    let token = ''

    if (savedEndpoint.authRequired) {
      token = await this.getAuthToken(config.integrationId)
    }

    // const payload = {
    //   startDate: '2026-11-18 00:00:00',
    //   endDate: '2026-11-18 23:59:59',
    //   licenseNums: ['R-564'],
    //   interval: 30,
    // };

    const savedBody = savedEndpoint.request?.body ?? {};
    const body = {
      ...savedBody,
      startDate: formatLocalTime(from, config.timezone),
      endDate: formatLocalTime(to, config.timezone),
      licenseNums,
      interval: 30
    };

    const result = await firstValueFrom(
      this.httpService.post(route, body, {
        headers: {
          Authorization: `${token}`,
          'Content-Type': 'application/json',
        },
      }),
    );

    let data = result.data

    if(data){
      return Array.isArray(data.data) ? data.data : [] 
    }

    return []
  }


  // async fetchVehicles(
  //   config: TrackerIntegrationConfig,
  // ): Promise<TrackerVehicle[]> {
  //   const endpoint = config.endpoints?.locations;
  //   if (!endpoint?.path) {
  //     throw new BadGatewayException(
  //       'Heto Magnum provider has no vehicles endpoint saved',
  //     );
  //   }

  //   let token = ''

  //   if (endpoint.authRequired) {
  //     token = await this.getAuthToken(config.integrationId)
  //   }

  //   return []
  // }


  async fetchVehicles(config: TrackerIntegrationConfig): Promise<TrackerVehicle[]>  {
    const endpoint = config.endpoints?.vehicles;
    if (!endpoint?.path) {
      throw new BadGatewayException(
        'Heto Magnum provider has no vehicles endpoint saved',
      );
    }

    let token = ''

    if (endpoint.authRequired) {
      token = await this.getAuthToken(config.integrationId)
    }

    const payload = {
      licenseNum: '',
      motorcadeId: 1,
      onlineStatus: 1,
    };

    let route = `${config.baseUrl}${endpoint?.path}`

    try {
      const response = await firstValueFrom(
        this.httpService.post(route, payload, {
          headers: {
            Authorization: `${token}`,
            'Content-Type': 'application/json',
          },
        }),
      );

      // Response: { code, message, data: [vehicle, ...] }
      const body = response.data as HetoMagnumResponse<HetoMagnumVehicleDto[]>;
      if (body?.code !== 200) {
        throw new BadGatewayException(
          `Heto Magnum vehicles returned code ${body?.code}: ${body?.message ?? 'no message'}`,
        );
      }
      const items = Array.isArray(body.data) ? body.data : [];
      return HetoMagnumVehicleMapper.toTrackerVehicles(items);

    } catch (error) {
      console.error(
        'Vehicle API Error:',
        error.response?.data || error.message,
      );

      throw error;
    }
  }


















}
