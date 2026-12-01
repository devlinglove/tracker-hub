import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationCredentials } from '../../common/interfaces/authentication.interface';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto';

const PREFIX = 'enc:v1:';

/**
 * Encrypts integration credentials at rest with AES-256-GCM.
 *
 * The key is derived from CREDENTIAL_ENCRYPTION_KEY (any length) with SHA-256.
 * Values written before encryption was enabled are plain objects and are
 * still read correctly, so existing integrations keep working.
 */
@Injectable()
export class CredentialCipherService {
  private readonly logger = new Logger(CredentialCipherService.name);
  private readonly key: Buffer | null;

  constructor(config: ConfigService) {
    const secret = config.get<string>('CREDENTIAL_ENCRYPTION_KEY');
    this.key = secret ? createHash('sha256').update(secret).digest() : null;

    if (!this.key) {
      this.logger.warn(
        'CREDENTIAL_ENCRYPTION_KEY is not set. Integration credentials will be stored unencrypted.',
      );
    }
  }

  encrypt(
    credentials: Record<string, unknown> | undefined,
  ): string | Record<string, unknown> | undefined {
    if (!credentials) return undefined;
    if (!this.key) return credentials;

    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([
      cipher.update(JSON.stringify(credentials), 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();

    return PREFIX + [iv, tag, data].map((b) => b.toString('base64')).join(':');
  }

  decrypt(stored: unknown): Record<string, string> | undefined {
    if (stored == null) return undefined;
    if (typeof stored === 'object') return stored as Record<string, string>;

    if (typeof stored !== 'string' || !stored.startsWith(PREFIX)) {
      throw new Error('Unrecognised credential format');
    }
    if (!this.key) {
      throw new Error(
        'Credentials are encrypted but CREDENTIAL_ENCRYPTION_KEY is not set',
      );
    }

    const [iv, tag, data] = stored
      .slice(PREFIX.length)
      .split(':')
      .map((p) => Buffer.from(p, 'base64'));

    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]);

    return JSON.parse(plain.toString('utf8'));
  }

  /** Credentials ready to persist: encrypted, or undefined when empty. */
  toStored(credentials: IntegrationCredentials | undefined) {
    if (!credentials || Object.keys(credentials).length === 0) return undefined;
    return this.encrypt(credentials);
  }

  /** Stored credentials back to plain values ({} when none are stored). */
  toRuntime(stored: unknown): IntegrationCredentials {
    return this.decrypt(stored) ?? {};
  }

  /** Names of the credential fields that are set, safe to return from the API. */
  credentialKeys(stored: unknown): string[] {
    try {
      return Object.keys(this.decrypt(stored) ?? {});
    } catch {
      return [];
    }
  }
}
