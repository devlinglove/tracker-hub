import { TrackerIntegrationConfig } from '../common/interfaces/tracker-integration-config.interface';
import { IntegrationCredentials } from '../common/interfaces/authentication.interface';
import { TrackerProvider } from '../database/schemas/tracker-provider.schema';
import { AuthenticationType } from '../common/enums/authentication-type.enum';

type ProviderLike = Pick<
  TrackerProvider,
  'adapterKey' | 'baseUrl' | 'authentication' | 'endpoints'
> & { _id: { toString(): string } };

function toPlain<T>(value: unknown): T {
  return JSON.parse(JSON.stringify(value ?? {})) as T;
}

export function cleanBaseUrl(url: string) {
  return url.trim().replace(/\/+$/, '');
}

/**
 * Combines a provider (how to talk to the vendor) with one integration's
 * values (credentials, optional base URL override) into the runtime config
 * adapters receive.
 */
export function buildIntegrationConfig(
  provider: ProviderLike,
  integration: {
    integrationId: string;
    name: string;
    baseUrl?: string;
    authenticationType: AuthenticationType;
    credentials: IntegrationCredentials;
    timezone?: string;
  },
): TrackerIntegrationConfig {
  // Plain object either way (lean doc or hydrated subdoc).
  const authConfig = toPlain<TrackerProvider['authentication']>(
    provider.authentication,
  );
  const endpoints = toPlain<NonNullable<TrackerProvider['endpoints']>>(provider.endpoints);

  return {
    integrationId: integration.integrationId,
    providerId: provider._id.toString(),
    adapterKey: provider.adapterKey,
    name: integration.name,
    baseUrl: cleanBaseUrl(integration.baseUrl || provider.baseUrl),
    authentication: {
      type: integration.authenticationType,
      config: authConfig,
      credentials: integration.credentials,
    },
    endpoints,
    timezone: integration.timezone,
  };
}
