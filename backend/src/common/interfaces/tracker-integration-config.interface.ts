import { IntegrationAuthentication } from './authentication.interface';

export interface TrackerIntegrationConfig {
  /** Absent when testing a connection before the integration is saved. */
  integrationId?: string;

  providerId: string;

  adapterKey: string;

  name: string;

  baseUrl: string;

  /** Decrypted authentication. Never persist or return this object. */
  authentication: IntegrationAuthentication;

  settings?: Record<string, unknown>;
}
