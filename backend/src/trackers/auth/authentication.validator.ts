import { BadRequestException } from '@nestjs/common';
import {
  AuthenticationType,
  IntegrationCredentials,
} from '../../common/interfaces/authentication.interface';

type CredentialKey = keyof IntegrationCredentials;

/** Credential keys each auth type needs. All are required; others are dropped. */
export const CREDENTIAL_FIELDS: Record<
  AuthenticationType,
  { key: CredentialKey; label: string }[]
> = {
  [AuthenticationType.NONE]: [],
  [AuthenticationType.USERNAME_PASSWORD]: [
    { key: 'username', label: 'Username' },
    { key: 'password', label: 'Password' },
  ],
  [AuthenticationType.APP_CREDENTIALS]: [
    { key: 'appId', label: 'App ID' },
    { key: 'appSecret', label: 'App secret' },
  ],
  [AuthenticationType.API_KEY]: [{ key: 'apiKey', label: 'API key' }],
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

const isBlank = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

/**
 * Validates credentials for an auth type and returns a clean copy holding
 * only the keys that type uses, trimmed.
 *
 * @param existing  plain credentials already stored; fills keys the client
 *   left empty on update so users don't retype secrets.
 */
export function normalizeCredentials(
  type: AuthenticationType,
  input: unknown,
  existing?: IntegrationCredentials,
): IntegrationCredentials {
  const fields = CREDENTIAL_FIELDS[type];
  if (!fields) {
    throw new BadRequestException(
      `authenticationType must be one of: ${Object.values(AuthenticationType).join(', ')}`,
    );
  }
  if (input != null && typeof input !== 'object') {
    throw new BadRequestException('credentials must be an object');
  }

  const source = (input ?? {}) as Record<string, unknown>;
  const out: IntegrationCredentials = {};
  const errors: string[] = [];

  for (const { key, label } of fields) {
    let value = source[key];
    if (isBlank(value)) value = existing?.[key];
    if (isBlank(value)) {
      errors.push(`credentials.${key} (${label}) is required`);
      continue;
    }
    if (typeof value !== 'string') {
      errors.push(`credentials.${key} must be text`);
      continue;
    }
    out[key] = value.trim();
  }

  if (errors.length) throw new BadRequestException(errors);
  return out;
}
