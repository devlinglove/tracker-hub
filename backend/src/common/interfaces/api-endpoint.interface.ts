export interface ApiEndpointConfig {
  url: string;

  method: 'GET' | 'POST' | 'PUT';

  headers?: Record<string, string>;

  queryParams?: Record<string, any>;

  body?: Record<string, any>;

  timeoutMs?: number;
}


export interface IntegrationEndpoints {
  locations: ApiEndpointConfig;

  vehicleDetails?: ApiEndpointConfig;
}