import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { AxiosRequestConfig } from 'axios';
import { TrackerIntegrationConfig } from 'src/common/interfaces/tracker-integration-config.interface';


@Injectable()
export class TrackerHttpClient {

  constructor(
    private readonly httpService: HttpService,
  ) {}

  private getHeaders(
    config: TrackerIntegrationConfig,
  ): Record<string, string> {

    const auth = config.authentication;

    switch (auth.type) {

      case 'bearer':
        return {
          Authorization: `Bearer ${auth.accessToken}`,
        };

      case 'apiKey':
        return {
          [auth.headerName]: auth.apiKey,
        };

      case 'basic': {
        const token = Buffer.from(
          `${auth.username}:${auth.password}`,
        ).toString('base64');

        return {
          Authorization: `Basic ${token}`,
        };
      }

      case 'none':
        return {};

      default:
        return {};
    }
  }

  async get<T>(
    config: TrackerIntegrationConfig,
    endpoint: string,
    params?: Record<string, unknown>,
  ): Promise<T> {

    const request: AxiosRequestConfig = {
      baseURL: config.baseUrl,
      url: endpoint,
      method: 'GET',
      headers: this.getHeaders(config),
      params,
      timeout: 15000,
      maxRedirects: 0,
    };

    const response = await firstValueFrom(
      this.httpService.request<T>(request),
    );

    return response.data;
  }

  async post<T>(
    config: TrackerIntegrationConfig,
    endpoint: string,
    body: unknown,
  ): Promise<T> {

    const response = await firstValueFrom(
      this.httpService.request<T>({
        baseURL: config.baseUrl,
        url: endpoint,
        method: 'POST',
        headers: this.getHeaders(config),
        data: body,
        timeout: 15000,
        maxRedirects: 0,
      }),
    );

    return response.data;
  }
}