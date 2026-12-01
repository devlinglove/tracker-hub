import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError, AxiosRequestConfig } from 'axios';

import { TrackerIntegrationConfig } from '../../common/interfaces/tracker-integration-config.interface';
import { ResolvedAuthorization } from '../../common/interfaces/authentication.interface';
import { ProviderEndpointConfig } from '../../database/schemas/provider/provider-endpoint-config.schema';
import { RequestPlacement } from '../../common/enums/request-placement.enum';
import { HttpMethod } from '../../common/enums/http-method.enum';
import { TrackerAuthService } from '../auth/tracker-auth.service';
import { getPath } from '../auth/authentication.validator';

/**
 * HTTP client every vendor adapter should use. It signs requests with the
 * integration's authentication and retries once with a fresh token when a
 * login-based token is rejected.
 */
@Injectable()
export class TrackerHttpClient {
  constructor(
    private readonly httpService: HttpService,
    private readonly auth: TrackerAuthService,
  ) {}

  get<T>(
    config: TrackerIntegrationConfig,
    endpoint: string,
    params?: Record<string, unknown>,
  ) {
    return this.send<T>(config, { url: endpoint, method: 'GET', params });
  }

  post<T>(config: TrackerIntegrationConfig, endpoint: string, body: unknown) {
    return this.send<T>(config, { url: endpoint, method: 'POST', data: body });
  }

  /**
   * Calls an endpoint defined on the provider (method, path, request
   * parameters/headers/body) and returns the value at response.dataPath,
   * or the whole response body when no dataPath is set.
   */
  async callEndpoint<T>(
    config: TrackerIntegrationConfig,
    endpoint: ProviderEndpointConfig,
  ): Promise<T> {
    const req = endpoint.request ?? {};
    const isGet = endpoint.method === HttpMethod.GET;
    const paramsGoInBody =
      req.placement === RequestPlacement.BODY && !isGet;

    const data = await this.send<unknown>(
      config,
      {
        url: endpoint.path,
        method: endpoint.method,
        headers: req.headers,
        params: paramsGoInBody ? undefined : req.parameters,
        data:
          paramsGoInBody || req.body
            ? { ...(req.body ?? {}), ...(paramsGoInBody ? req.parameters : {}) }
            : undefined,
      },
      false,
      endpoint.authRequired !== false,
    );

    const dataPath = endpoint.response?.dataPath;
    return (dataPath ? getPath(data, dataPath) : data) as T;
  }

  private async send<T>(
    config: TrackerIntegrationConfig,
    request: AxiosRequestConfig,
    isRetry = false,
    withAuth = true,
  ): Promise<T> {
    const signed: ResolvedAuthorization = withAuth
      ? await this.auth.resolve(config)
      : { headers: {}, params: {}, body: {} };

    const isGet = String(request.method ?? 'GET').toUpperCase() === 'GET';
    const hasAuthBody = Object.keys(signed.body).length > 0;

    try {
      const response = await firstValueFrom(
        this.httpService.request<T>({
          ...request,
          baseURL: config.baseUrl,
          headers: {
            ...(request.headers as Record<string, string>),
            ...signed.headers,
          },
          // A GET has no body, so BODY-placed credentials go in the query.
          params: {
            ...((request.params as Record<string, unknown>) ?? {}),
            ...signed.params,
            ...(isGet ? signed.body : {}),
          },
          data:
            !isGet && hasAuthBody
              ? { ...((request.data as object) ?? {}), ...signed.body }
              : (request.data as unknown),
          timeout: 15000,
          maxRedirects: 0,
        }),
      );
      return response.data;
    } catch (error) {
      const status = (error as AxiosError).response?.status;
      if (
        status === 401 &&
        withAuth &&
        !isRetry &&
        this.auth.isRenewable(config)
      ) {
        this.auth.invalidate(config);
        return this.send<T>(config, request, true, withAuth);
      }
      throw error;
    }
  }
}
