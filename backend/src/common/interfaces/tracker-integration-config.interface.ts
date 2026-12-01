import { ResolvedAuthentication } from './authentication.interface';
import { ProviderEndpoints } from '../../database/schemas/provider/provider-endpoints.schema';

export interface TrackerIntegrationConfig {
  /** Absent when testing a connection before the integration is saved. */
  integrationId: string;

  providerId: string;

  adapterKey: string;

  name: string;

  /** Integration override, else the provider's baseUrl. */
  baseUrl: string;

  /** Provider auth config + decrypted credentials. Never persist or return. */
  authentication: ResolvedAuthentication;

  /** Endpoint definitions from the provider. */
  endpoints: ProviderEndpoints;

  timezone?: string;
}
