export type TrackerAuthentication =
  | {
      type: 'none';
    }
  | {
      type: 'bearer';
      accessToken: string;
    }
  | {
      type: 'apiKey';
      apiKey: string;
      headerName: string;
    }
  | {
      type: 'basic';
      username: string;
      password: string;
    };

export interface TrackerIntegrationConfig {
  integrationId: string;

  providerId: string;

  adapterKey: string;

  name: string;

  baseUrl: string;

  authentication: TrackerAuthentication;

  settings?: Record<string, unknown>;
}