import { BadRequestException } from '@nestjs/common';
import {
  AuthenticationType,
  IntegrationAuthentication,
} from '../../common/interfaces/authentication.interface';

type Rule = {
  path: string;
  label: string;
  required?: boolean;
  oneOf?: string[];
  default?: unknown;
};

const loginRules: Rule[] = [
  { path: 'url', label: 'Login URL', required: true },
  { path: 'method', label: 'Method', oneOf: ['GET', 'POST'], default: 'POST' },
  { path: 'credentials.username', label: 'Username', required: true },
  { path: 'credentials.password', label: 'Password', required: true },
  {
    path: 'requestConfig.usernameField',
    label: 'Username field name',
    default: 'username',
  },
  {
    path: 'requestConfig.passwordField',
    label: 'Password field name',
    default: 'password',
  },
  {
    path: 'tokenConfig.accessTokenPath',
    label: 'Access token path',
    default: 'access_token',
  },
  { path: 'tokenConfig.expiresInPath', label: 'Expires-in path' },
  { path: 'tokenConfig.tokenType', label: 'Token prefix' },
  {
    path: 'tokenConfig.headerName',
    label: 'Header name',
    default: 'Authorization',
  },
];

/** Allowed (and required) keys per auth type. Anything else is dropped. */
export const AUTH_RULES: Record<AuthenticationType, Rule[]> = {
  [AuthenticationType.NONE]: [],
  [AuthenticationType.API_KEY]: [
    { path: 'credentials.apiKey', label: 'API key', required: true },
    {
      path: 'placement',
      label: 'Placement',
      oneOf: ['header', 'query'],
      default: 'header',
    },
    {
      path: 'headerName',
      label: 'Header or parameter name',
      default: 'X-API-Key',
    },
  ],
  [AuthenticationType.BEARER]: [
    { path: 'credentials.accessToken', label: 'Access token', required: true },
  ],
  [AuthenticationType.BASIC]: [
    { path: 'credentials.username', label: 'Username', required: true },
    { path: 'credentials.password', label: 'Password', required: true },
  ],
  [AuthenticationType.APP_CREDENTIALS]: [
    { path: 'credentials.appCid', label: 'App CID', required: true },
    { path: 'credentials.appSecret', label: 'App secret', required: true },
    {
      path: 'placement',
      label: 'Placement',
      oneOf: ['header', 'query'],
      default: 'header',
    },
    { path: 'appCidField', label: 'App CID field name', default: 'appCid' },
    {
      path: 'appSecretField',
      label: 'App secret field name',
      default: 'appSecret',
    },
  ],
  [AuthenticationType.LOGIN_TOKEN]: loginRules,
  [AuthenticationType.LOGIN_REFRESH_TOKEN]: [
    ...loginRules,
    {
      path: 'tokenConfig.refreshTokenPath',
      label: 'Refresh token path',
      default: 'refresh_token',
    },
    { path: 'refreshConfig.url', label: 'Refresh URL', required: true },
    {
      path: 'refreshConfig.refreshTokenField',
      label: 'Refresh token field name',
      default: 'refresh_token',
    },
  ],
};

export function getPath(obj: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>(
      (acc, k) =>
        acc == null ? undefined : (acc as Record<string, unknown>)[k],
      obj,
    );
}

function setPath(obj: Record<string, any>, path: string, value: unknown) {
  const keys = path.split('.');
  let cursor = obj;
  keys.slice(0, -1).forEach((k) => {
    cursor[k] ??= {};
    cursor = cursor[k];
  });
  cursor[keys[keys.length - 1]] = value;
}

const isBlank = (v: unknown) =>
  v === undefined || v === null || String(v).trim() === '';

/**
 * Validates an authentication object from the API and returns a clean copy
 * containing only known keys, with defaults applied.
 *
 * @param existingCredentials  plain credentials already stored; used to fill
 *   secrets the client left out on update so users don't retype passwords.
 */
export function normalizeAuthentication(
  input: unknown,
  existingCredentials?: Record<string, string>,
): IntegrationAuthentication {
  if (!input || typeof input !== 'object') {
    throw new BadRequestException('authentication must be an object');
  }

  const type = (input as { type?: string }).type as AuthenticationType;
  const rules = AUTH_RULES[type];
  if (!rules) {
    throw new BadRequestException(
      `authentication.type must be one of: ${Object.keys(AUTH_RULES).join(', ')}`,
    );
  }

  const out: Record<string, any> = { type };
  const errors: string[] = [];

  for (const rule of rules) {
    let value = getPath(input, rule.path);

    if (
      isBlank(value) &&
      rule.path.startsWith('credentials.') &&
      existingCredentials
    ) {
      value = existingCredentials[rule.path.slice('credentials.'.length)];
    }
    if (isBlank(value)) value = rule.default;

    if (isBlank(value)) {
      if (rule.required) errors.push(`${rule.label} is required`);
      continue;
    }
    if (typeof value !== 'string') {
      errors.push(`${rule.label} must be text`);
      continue;
    }
    const trimmed = value.trim();
    if (rule.oneOf && !rule.oneOf.includes(trimmed)) {
      errors.push(`${rule.label} must be one of: ${rule.oneOf.join(', ')}`);
      continue;
    }
    setPath(out, rule.path, trimmed);
  }

  if (errors.length) throw new BadRequestException(errors);
  return out as IntegrationAuthentication;
}
