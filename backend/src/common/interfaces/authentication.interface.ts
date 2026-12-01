import { AuthenticationType } from '../enums/authentication-type.enum';
import { AuthenticationConfig } from '../../database/schemas/provider/auth-config.schema';

export { AuthenticationType };

export interface BasicAuthCredentials {
  username: string;
  password: string;
}

export interface ApiKeyCredentials {
  apiKey: string;
}

export interface OAuthCredentials {
  clientId: string;
  clientSecret: string;
}

export interface AppCredentials {
  appId: string;
  appSecret: string;
}

export type CredentialsType =
  | BasicAuthCredentials
  | ApiKeyCredentials
  | OAuthCredentials
  | AppCredentials;

export interface CredentialsByType {
  [AuthenticationType.NONE]: Record<string, never>;
  [AuthenticationType.USERNAME_PASSWORD]: BasicAuthCredentials;
  [AuthenticationType.APP_CREDENTIALS]: AppCredentials;
  [AuthenticationType.API_KEY]: { apiKey: string };
}

/**
 * Credentials as stored on the integration: an 'enc:v1:...' string from
 * CredentialCipherService, or a plain object when no encryption key is set.
 * Use CredentialCipherService.toRuntime() to read them.
 */
export type StoredCredentials = string | Record<string, unknown>;

/** Decrypted credentials at runtime (flat; only the auth type's fields are set). */
export type IntegrationCredentials = Partial<
  Record<'username' | 'password' | 'appId' | 'appSecret' | 'apiKey', string>
>;

/**
 * Runtime authentication for one vendor call: the provider's config plus the
 * integration's decrypted credentials. Never persist or return this object.
 */
export interface ResolvedAuthentication {
  type: AuthenticationType;
  config: AuthenticationConfig;
  credentials: IntegrationCredentials;
}

/** Headers, query params and body fields to attach to an outgoing request. */
export interface ResolvedAuthorization {
  headers: Record<string, string>;
  params: Record<string, string>;
  body: Record<string, string>;
}
