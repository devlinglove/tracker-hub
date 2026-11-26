import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';

import {
  AuthenticationType,
  IntegrationAuthentication,
  LoginRefreshTokenAuthentication,
  LoginTokenAuthentication,
  ResolvedAuthorization,
} from '../../common/interfaces/authentication.interface';
import { TrackerIntegrationConfig } from '../../common/interfaces/tracker-integration-config.interface';
import { getPath } from './authentication.validator';

interface CachedToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

const EXPIRY_SKEW_MS = 60_000;
const DEFAULT_TOKEN_TTL_MS = 30 * 60_000;

/**
 * Turns an integration's authentication into request headers / query params.
 *
 * Login-based tokens are cached per integration (never shared between
 * integrations). The cache is in-process; with several worker processes,
 * move it to Redis so they share tokens.
 */
@Injectable()
export class TrackerAuthService {
  private readonly logger = new Logger(TrackerAuthService.name);
  private readonly tokens = new Map<string, CachedToken>();
  private readonly inFlight = new Map<string, Promise<CachedToken>>();

  constructor(private readonly http: HttpService) {}

  async resolve(
    config: TrackerIntegrationConfig,
  ): Promise<ResolvedAuthorization> {
    const auth = config.authentication;
    const empty: ResolvedAuthorization = { headers: {}, params: {} };

    switch (auth.type) {
      case AuthenticationType.NONE:
        return empty;

      case AuthenticationType.API_KEY:
        return auth.placement === 'query'
          ? {
              headers: {},
              params: { [auth.headerName]: auth.credentials.apiKey },
            }
          : {
              headers: { [auth.headerName]: auth.credentials.apiKey },
              params: {},
            };

      case AuthenticationType.BEARER:
        return {
          headers: { Authorization: `Bearer ${auth.credentials.accessToken}` },
          params: {},
        };

      case AuthenticationType.BASIC: {
        const token = Buffer.from(
          `${auth.credentials.username}:${auth.credentials.password}`,
        ).toString('base64');
        return { headers: { Authorization: `Basic ${token}` }, params: {} };
      }

      case AuthenticationType.APP_CREDENTIALS: {
        const pair = {
          [auth.appCidField]: auth.credentials.appCid,
          [auth.appSecretField]: auth.credentials.appSecret,
        };
        return auth.placement === 'query'
          ? { headers: {}, params: pair }
          : { headers: pair, params: {} };
      }

      case AuthenticationType.LOGIN_TOKEN:
      case AuthenticationType.LOGIN_REFRESH_TOKEN: {
        const token = await this.getToken(config, auth);
        const headerName = auth.tokenConfig.headerName || 'Authorization';
        const prefix = auth.tokenConfig.tokenType
          ? `${auth.tokenConfig.tokenType} `
          : '';
        return {
          headers: { [headerName]: `${prefix}${token.accessToken}` },
          params: {},
        };
      }

      default:
        throw new Error(
          `Unsupported authentication type: ${(auth as IntegrationAuthentication).type}`,
        );
    }
  }

  /** Whether a 401 could be fixed by logging in again. */
  isRenewable(config: TrackerIntegrationConfig): boolean {
    const t = config.authentication.type;
    return (
      t === AuthenticationType.LOGIN_TOKEN ||
      t === AuthenticationType.LOGIN_REFRESH_TOKEN
    );
  }

  /** Drop the cached token, e.g. after the vendor answers 401. */
  invalidate(config: TrackerIntegrationConfig) {
    if (config.integrationId) this.tokens.delete(config.integrationId);
  }

  // ---- login flows ---------------------------------------------------------

  private async getToken(
    config: TrackerIntegrationConfig,
    auth: LoginTokenAuthentication | LoginRefreshTokenAuthentication,
  ): Promise<CachedToken> {
    const key = config.integrationId;

    // Unsaved integrations (connection tests) are never cached.
    if (!key) return this.login(config, auth);

    const cached = this.tokens.get(key);
    if (cached && Date.now() < cached.expiresAt - EXPIRY_SKEW_MS) return cached;

    // De-duplicate concurrent logins for the same integration.
    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const promise = (async () => {
      let token: CachedToken | null = null;
      if (
        cached?.refreshToken &&
        auth.type === AuthenticationType.LOGIN_REFRESH_TOKEN
      ) {
        token = await this.refresh(config, auth, cached.refreshToken).catch(
          (err) => {
            this.logger.warn(
              `Token refresh failed for ${key}, logging in again: ${err.message}`,
            );
            return null;
          },
        );
      }
      token ??= await this.login(config, auth);
      this.tokens.set(key, token);
      return token;
    })().finally(() => this.inFlight.delete(key));

    this.inFlight.set(key, promise);
    return promise;
  }

  private async login(
    config: TrackerIntegrationConfig,
    auth: LoginTokenAuthentication | LoginRefreshTokenAuthentication,
  ): Promise<CachedToken> {
    const payload = {
      [auth.requestConfig.usernameField]: auth.credentials.username,
      [auth.requestConfig.passwordField]: auth.credentials.password,
    };

    const response = await firstValueFrom(
      this.http.request({
        baseURL: config.baseUrl,
        url: auth.url,
        method: auth.method,
        data: auth.method === 'POST' ? payload : undefined,
        params: auth.method === 'GET' ? payload : undefined,
        timeout: 15000,
        maxRedirects: 0,
      }),
    );

    return this.readToken(response.data, auth);
  }

  private async refresh(
    config: TrackerIntegrationConfig,
    auth: LoginRefreshTokenAuthentication,
    refreshToken: string,
  ): Promise<CachedToken> {
    const response = await firstValueFrom(
      this.http.request({
        baseURL: config.baseUrl,
        url: auth.refreshConfig.url,
        method: 'POST',
        data: {
          [auth.refreshConfig.refreshTokenField || 'refresh_token']:
            refreshToken,
        },
        timeout: 15000,
        maxRedirects: 0,
      }),
    );

    const token = this.readToken(response.data, auth);
    token.refreshToken ??= refreshToken;
    return token;
  }

  private readToken(
    data: unknown,
    auth: LoginTokenAuthentication | LoginRefreshTokenAuthentication,
  ): CachedToken {
    const accessToken = getPath(data, auth.tokenConfig.accessTokenPath);
    if (typeof accessToken !== 'string' || !accessToken) {
      throw new Error(
        `Login response has no token at "${auth.tokenConfig.accessTokenPath}"`,
      );
    }

    const expiresIn = auth.tokenConfig.expiresInPath
      ? Number(getPath(data, auth.tokenConfig.expiresInPath))
      : NaN;

    const refreshToken =
      auth.type === AuthenticationType.LOGIN_REFRESH_TOKEN
        ? (getPath(data, auth.tokenConfig.refreshTokenPath) as
            string | undefined)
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
}
