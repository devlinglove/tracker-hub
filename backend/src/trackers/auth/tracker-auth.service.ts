import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';

import { AuthenticationType } from '../../common/enums/authentication-type.enum';
import { CredentialPlacement } from '../../common/enums/credential-placement.enum';
import { HttpMethod } from '../../common/enums/http-method.enum';
import {
  IntegrationCredentials,
  ResolvedAuthorization,
} from '../../common/interfaces/authentication.interface';
import { TrackerIntegrationConfig } from '../../common/interfaces/tracker-integration-config.interface';
import { AuthenticationConfig } from '../../database/schemas/provider/auth-config.schema';
import { getPath } from './authentication.validator';

interface CachedToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

/** Result of a connection test's auth check. */
export interface AuthVerification {
  /** 'login': a login call succeeded. 'static': credentials are only attached to requests. */
  mode: 'login' | 'static';
  type: AuthenticationType;
  tokenExpiresAt?: string;
}

const EXPIRY_SKEW_MS = 60_000;
const DEFAULT_TOKEN_TTL_MS = 30 * 60_000;

/**
 * Turns an integration's authentication into request headers / query params /
 * body fields.
 *
 * USERNAME_PASSWORD with a login endpoint on the provider is a token login;
 * tokens are cached per integration (in-process; move to Redis for several
 * workers). Without a login endpoint it is HTTP Basic.
 */
@Injectable()
export class TrackerAuthService {
  private readonly logger = new Logger(TrackerAuthService.name);
  private readonly tokens = new Map<string, CachedToken>();
  private readonly inFlight = new Map<string, Promise<CachedToken>>();

  constructor(private readonly http: HttpService) {}

  async resolve(config: TrackerIntegrationConfig): Promise<ResolvedAuthorization> {
    const { type } = config.authentication;
    const auth = this.authConfig(config);
    const creds = this.credentials(config);

    const result: ResolvedAuthorization = {
      headers: { ...this.stringify(auth.additionalHeaders) },
      params: {},
      body: {},
    };

    switch (type) {
      case AuthenticationType.NONE:
        return result;

      case AuthenticationType.API_KEY: {
        const field = auth.apiKeyHeaderName || auth.apiKeyField || 'x-api-key';
        this.place(
          result,
          auth.apiKeyPlacement ?? CredentialPlacement.HEADER,
          { [field]: creds.apiKey ?? '' },
        );
        return result;
      }

      case AuthenticationType.APP_CREDENTIALS: {
        this.place(result, auth.credentialPlacement ?? CredentialPlacement.HEADER, {
          [auth.appIdField || 'appId']: creds.appId ?? '',
          [auth.appSecretField || 'appSecret']: creds.appSecret ?? '',
        });
        return result;
      }

      case AuthenticationType.USERNAME_PASSWORD: {
        if (!auth.endpoint) {
          const basic = Buffer.from(
            `${creds.username ?? ''}:${creds.password ?? ''}`,
          ).toString('base64');
          result.headers.Authorization = `Basic ${basic}`;
          return result;
        }
        const token = await this.getToken(config);
        const prefix = auth.token?.type ? `${auth.token.type} ` : '';
        result.headers.Authorization = `${prefix}${token.accessToken}`;
        return result;
      }

      default:
        throw new Error(`Unsupported authentication type: ${type as string}`);
    }
  }

  /** Connection test: logs in when the provider has a login endpoint. */
  async verify(config: TrackerIntegrationConfig): Promise<AuthVerification> {
    const { type } = config.authentication;
    if (this.isRenewable(config)) {
      const token = await this.login(config);
      return {
        mode: 'login',
        type,
        tokenExpiresAt: new Date(token.expiresAt).toISOString(),
      };
    }
    // Builds the headers/params, which checks the auth type is supported.
    await this.resolve(config);
    return { mode: 'static', type };
  }

  /** Whether a 401 could be fixed by logging in again. */
  isRenewable(config: TrackerIntegrationConfig): boolean {
    return (
      config.authentication.type === AuthenticationType.USERNAME_PASSWORD &&
      Boolean(this.authConfig(config).endpoint)
    );
  }

  /** Drop the cached token, e.g. after the vendor answers 401. */
  invalidate(config: TrackerIntegrationConfig) {
    if (config.integrationId) this.tokens.delete(config.integrationId);
  }

  // ---- login flows ---------------------------------------------------------

  private async getToken(config: TrackerIntegrationConfig): Promise<CachedToken> {
    const key = config.integrationId;
    if (!key) return this.login(config);

    const cached = this.tokens.get(key);
    if (cached && Date.now() < cached.expiresAt - EXPIRY_SKEW_MS) return cached;

    // De-duplicate concurrent logins for the same integration.
    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = (async () => {
      let token: CachedToken | null = null;
      if (cached?.refreshToken && this.authConfig(config).token?.refreshEndpoint) {
        token = await this.refresh(config, cached.refreshToken).catch((err) => {
          this.logger.warn(
            `Token refresh failed for ${key}, logging in again: ${err.message}`,
          );
          return null;
        });
      }
      token ??= await this.login(config);
      this.tokens.set(key, token);
      return token;
    })().finally(() => this.inFlight.delete(key));

    this.inFlight.set(key, promise);
    return promise;
  }

  private async login(config: TrackerIntegrationConfig): Promise<CachedToken> {
    const auth = this.authConfig(config);
    const creds = this.credentials(config);
    if (!auth.endpoint) {
      throw new Error('Provider has no login endpoint (authentication.endpoint)');
    }

    const method = auth.method ?? HttpMethod.POST;
    const isGet = method === HttpMethod.GET;
    const placement =
      auth.credentialPlacement ??
      (isGet ? CredentialPlacement.QUERY : CredentialPlacement.BODY);

    const payload = {
      [auth.usernameField || 'username']: creds.username ?? '',
      [auth.passwordField || 'password']: creds.password ?? '',
    };

    const response = await firstValueFrom(
      this.http.request({
        baseURL: config.baseUrl,
        url: auth.endpoint,
        method,
        headers: this.stringify({
          ...(auth.additionalHeaders ?? {}),
          ...(placement === CredentialPlacement.HEADER ? payload : {}),
        }),
        params:
          placement === CredentialPlacement.QUERY || (isGet && placement === CredentialPlacement.BODY)
            ? payload
            : undefined,
        data: !isGet && placement === CredentialPlacement.BODY ? payload : undefined,
        timeout: 15000,
        maxRedirects: 0,
      }),
    );

    return this.readToken(response.data, auth);
  }

  private async refresh(
    config: TrackerIntegrationConfig,
    refreshToken: string,
  ): Promise<CachedToken> {
    const auth = this.authConfig(config);
    const response = await firstValueFrom(
      this.http.request({
        baseURL: config.baseUrl,
        url: auth.token?.refreshEndpoint,
        method: auth.token?.refreshMethod ?? HttpMethod.POST,
        data: { refresh_token: refreshToken },
        timeout: 15000,
        maxRedirects: 0,
      }),
    );

    const token = this.readToken(response.data, auth);
    token.refreshToken ??= refreshToken;
    return token;
  }

  private readToken(data: unknown, auth: AuthenticationConfig): CachedToken {
    const path = auth.token?.responsePath || 'token';
    const accessToken = getPath(data, path);
    if (typeof accessToken !== 'string' || !accessToken) {
      throw new Error(`Login response has no token at "${path}"`);
    }

    const expiresIn = auth.token?.expiresInPath
      ? Number(getPath(data, auth.token.expiresInPath))
      : NaN;

    const refreshToken = auth.token?.refreshTokenPath
      ? (getPath(data, auth.token.refreshTokenPath) as string | undefined)
      : undefined;

    return {
      accessToken,
      refreshToken,
      expiresAt:
        Date.now() +
        (Number.isFinite(expiresIn) && expiresIn > 0
          ? expiresIn * 1000
          : DEFAULT_TOKEN_TTL_MS),
    };
  }

  // ---- helpers -------------------------------------------------------------

  private authConfig(config: TrackerIntegrationConfig): AuthenticationConfig {
    return (config.authentication.config ?? {}) as AuthenticationConfig;
  }

  /** Runtime credentials are the flat decrypted map from CredentialCipherService. */
  private credentials(config: TrackerIntegrationConfig): IntegrationCredentials {
    return (config.authentication.credentials ?? {}) as IntegrationCredentials;
  }

  private place(
    target: ResolvedAuthorization,
    placement: CredentialPlacement,
    values: Record<string, string>,
  ) {
    const bucket =
      placement === CredentialPlacement.QUERY
        ? target.params
        : placement === CredentialPlacement.BODY
          ? target.body
          : target.headers;
    Object.assign(bucket, values);
  }

  private stringify(values?: Record<string, unknown>): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(values ?? {})) {
      if (v !== undefined && v !== null) out[k] = String(v);
    }
    return out;
  }
}
