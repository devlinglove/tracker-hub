/**
 * Single source of truth for integration authentication.
 *
 * Stored shape:   { type, ...options, credentials: <encrypted string> }
 * Runtime shape:  { type, ...options, credentials: { ...plain secrets } }
 *
 * The `type` values are shared with the frontend (src/auth/authTypes.js).
 */
export enum AuthenticationType {
  NONE = 'none',
  API_KEY = 'apiKey',
  BEARER = 'bearer',
  BASIC = 'basic',
  APP_CREDENTIALS = 'appCredentials',
  LOGIN_TOKEN = 'login_token',
  LOGIN_REFRESH_TOKEN = 'login_refresh_token',
}

export type CredentialPlacement = 'header' | 'query';

export interface NoAuthentication {
  type: AuthenticationType.NONE;
}

export interface ApiKeyAuthentication {
  type: AuthenticationType.API_KEY;
  credentials: { apiKey: string };
  placement: CredentialPlacement;
  /** Header name, or query parameter name when placement is 'query'. */
  headerName: string;
}

export interface BearerAuthentication {
  type: AuthenticationType.BEARER;
  credentials: { accessToken: string };
}

export interface BasicAuthentication {
  type: AuthenticationType.BASIC;
  credentials: { username: string; password: string };
}

/**
 * Vendor issues an application ID (appCid) and secret (appSecret) that are
 * sent with every request, as headers or query parameters.
 */
export interface AppCredentialsAuthentication {
  type: AuthenticationType.APP_CREDENTIALS;
  credentials: { appCid: string; appSecret: string };
  placement: CredentialPlacement;
  appCidField: string;
  appSecretField: string;
}

export interface LoginTokenAuthentication {
  type: AuthenticationType.LOGIN_TOKEN;
  /** Absolute URL or path relative to the integration base URL. */
  url: string;
  method: 'GET' | 'POST';
  credentials: { username: string; password: string };
  requestConfig: { usernameField: string; passwordField: string };
  tokenConfig: {
    accessTokenPath: string;
    expiresInPath?: string;
    tokenType?: string;
    headerName?: string;
  };
}

export interface LoginRefreshTokenAuthentication extends Omit<
  LoginTokenAuthentication,
  'type' | 'tokenConfig'
> {
  type: AuthenticationType.LOGIN_REFRESH_TOKEN;
  tokenConfig: LoginTokenAuthentication['tokenConfig'] & {
    refreshTokenPath: string;
  };
  refreshConfig: { url: string; refreshTokenField?: string };
}

export type IntegrationAuthentication =
  | NoAuthentication
  | ApiKeyAuthentication
  | BearerAuthentication
  | BasicAuthentication
  | AppCredentialsAuthentication
  | LoginTokenAuthentication
  | LoginRefreshTokenAuthentication;

/** Headers and query params to attach to an outgoing vendor request. */
export interface ResolvedAuthorization {
  headers: Record<string, string>;
  params: Record<string, string>;
}
