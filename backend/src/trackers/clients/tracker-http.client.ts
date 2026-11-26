import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosError, AxiosRequestConfig } from 'axios';

import { TrackerIntegrationConfig } from '../../common/interfaces/tracker-integration-config.interface';
import { TrackerAuthService } from '../auth/tracker-auth.service';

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

  private async send<T>(
    config: TrackerIntegrationConfig,
    request: AxiosRequestConfig,
    isRetry = false,
  ): Promise<T> {
    const { headers, params } = await this.auth.resolve(config);

    try {
      const response = await firstValueFrom(
        this.httpService.request<T>({
          ...request,
          baseURL: config.baseUrl,
          headers: {
            ...(request.headers as Record<string, string>),
            ...headers,
          },
          params: { ...(request.params ?? {}), ...params },
          timeout: 15000,
          maxRedirects: 0,
        }),
      );
      return response.data;
    } catch (error) {
      const status = (error as AxiosError).response?.status;
      if (status === 401 && !isRetry && this.auth.isRenewable(config)) {
        this.auth.invalidate(config);
        return this.send<T>(config, request, true);
      }
      throw error;
    }
  }
}
