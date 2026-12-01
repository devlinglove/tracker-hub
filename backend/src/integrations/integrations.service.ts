import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import { AxiosError } from 'axios';

import {
  IntegrationStatus,
  ProviderIntegration,
  ProviderIntegrationDocument,
} from '../database/schemas/provider-integration.schema';
import {
  TrackerProvider,
  TrackerProviderDocument,
} from '../database/schemas/tracker-provider.schema';
import { IntegrationSyncState } from '../database/schemas/integration-sync-state.schema';
import { ProviderVehicle } from '../database/schemas/provider-vehicle.schema';
import { LatestVehiclePosition } from '../database/schemas/latest-vehicle-position.schema';

import { CredentialCipherService } from '../trackers/auth/credential-cipher.service';
import { TrackerAuthService } from '../trackers/auth/tracker-auth.service';
import { normalizeCredentials } from '../trackers/auth/authentication.validator';
import {
  buildIntegrationConfig,
  cleanBaseUrl,
} from '../trackers/build-integration-config';
import { AuthenticationType } from '../common/enums/authentication-type.enum';
import { IntegrationCredentials } from '../common/interfaces/authentication.interface';

import { CreateIntegrationDto } from './dto/create-integration.dto';
import { UpdateIntegrationDto } from './dto/update-integration.dto';
import { TestConnectionDto } from './dto/test-connection.dto';

const TEST_TIMEOUT_MS = 20_000;
const DEFAULT_INTERVAL_SECONDS = 300;
const PROVIDER_FIELDS = 'name code adapterKey baseUrl authentication.type';

type ProviderForConfig = TrackerProvider & { _id: { toString(): string } };

@Injectable()
export class IntegrationsService {
  private readonly logger = new Logger(IntegrationsService.name);

  constructor(
    @InjectModel(ProviderIntegration.name)
    private readonly integrationModel: Model<ProviderIntegration>,

    @InjectModel(TrackerProvider.name)
    private readonly providerModel: Model<TrackerProvider>,

    @InjectModel(IntegrationSyncState.name)
    private readonly syncStateModel: Model<IntegrationSyncState>,

    @InjectModel(ProviderVehicle.name)
    private readonly vehicleModel: Model<ProviderVehicle>,

    @InjectModel(LatestVehiclePosition.name)
    private readonly latestPositionModel: Model<LatestVehiclePosition>,

    private readonly cipher: CredentialCipherService,
    private readonly auth: TrackerAuthService,
  ) {}

  // ---- CREATE ----------------------------------------------------------------

  /**
   * Creates an integration for an existing provider (`providerId`), or a new
   * provider and its integration in one go (`provider`). In the second case
   * the provider is removed again if the integration can't be saved.
   */
  async create(dto: CreateIntegrationDto) {
    this.assertOneProvider(dto);

    if (dto.providerId) {
      const provider = await this.getActiveProvider(dto.providerId);
      return this.createForProvider(provider, dto);
    }

    const draft = dto.provider!;
    // Check the integration half first so a bad request creates nothing.
    normalizeCredentials(
      this.resolveAuthType(draft, dto.authenticationType),
      dto.credentials,
    );

    let provider: TrackerProviderDocument;
    try {
      provider = await this.providerModel.create(draft);
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) {
        throw new ConflictException(
          `A provider with code "${draft.code.toUpperCase()}" already exists. Choose it as an existing provider instead.`,
        );
      }
      throw error;
    }

    try {
      return await this.createForProvider(provider, dto);
    } catch (error) {
      await this.providerModel.deleteOne({ _id: provider._id });
      throw error;
    }
  }

  private async createForProvider(
    provider: TrackerProviderDocument,
    dto: CreateIntegrationDto,
  ) {
    const name = dto.name.trim();

    const existing = await this.integrationModel.exists({
      providerId: provider._id,
      name,
    });
    if (existing) {
      throw new ConflictException(
        `${provider.name} already has an integration named "${name}"`,
      );
    }

    const authenticationType = this.resolveAuthType(
      provider,
      dto.authenticationType,
    );
    const credentials = normalizeCredentials(
      authenticationType,
      dto.credentials,
    );

    let integration: ProviderIntegrationDocument;
    try {
      integration = await this.integrationModel.create({
        providerId: provider._id,
        name,
        baseUrl: dto.baseUrl ? cleanBaseUrl(dto.baseUrl) : undefined,
        authenticationType,
        credentials: this.cipher.toStored(credentials),
        polling: {
          enabled: dto.polling?.enabled ?? true,
          intervalSeconds:
            dto.polling?.intervalSeconds ?? DEFAULT_INTERVAL_SECONDS,
        },
        ...(dto.timezone ? { timezone: dto.timezone } : {}),
        status: dto.status ?? IntegrationStatus.ACTIVE,
        metadata: dto.metadata,
      });
    } catch (error) {
      throw this.duplicateNameError(error, provider.name, name);
    }

    try {
      await this.ensureSyncState(integration._id);
    } catch (error) {
      await this.integrationModel.deleteOne({ _id: integration._id });
      throw error;
    }

    return {
      message: 'Integration created successfully',
      data: await this.findOne(integration._id.toString()),
    };
  }

  // ---- READ ------------------------------------------------------------------

  async findAll() {
    const rows = await this.integrationModel
      .find()
      .select('+credentials')
      .populate('providerId', PROVIDER_FIELDS)
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    return rows.map((r) => this.toPublic(r));
  }

  async findOne(id: string) {
    this.assertObjectId(id);
    const integration = await this.integrationModel
      .findById(id)
      .select('+credentials')
      .populate('providerId', PROVIDER_FIELDS)
      .lean()
      .exec();

    if (!integration) throw new NotFoundException('Integration not found');
    return this.toPublic(integration);
  }

  async stats() {
    const [
      vendorsRegistered,
      activeIntegrations,
      providersAvailable,
      vehicles,
      positions,
    ] = await Promise.all([
      this.integrationModel.countDocuments(),
      this.integrationModel.countDocuments({
        status: IntegrationStatus.ACTIVE,
      }),
      this.providerModel.countDocuments({ isActive: true }),
      this.vehicleModel.countDocuments({ isActive: true }),
      this.latestPositionModel.countDocuments(),
    ]);

    return {
      vendorsRegistered,
      activeIntegrations,
      providersAvailable,
      // provider_vehicles isn't populated by ingestion yet; fall back to the
      // number of vehicles that have reported a position.
      devicesRegistered: Math.max(vehicles, positions),
    };
  }

  // ---- UPDATE ----------------------------------------------------------------

  async update(id: string, dto: UpdateIntegrationDto) {
    this.assertObjectId(id);
    const integration = await this.integrationModel
      .findById(id)
      .select('+credentials');
    if (!integration) throw new NotFoundException('Integration not found');

    const authTouched =
      dto.providerId !== undefined ||
      dto.authenticationType !== undefined ||
      dto.credentials !== undefined;

    if (authTouched) {
      const provider = await this.getActiveProvider(
        dto.providerId ?? integration.providerId.toString(),
      );
      const type = this.resolveAuthType(provider, dto.authenticationType);
      // Keep stored secrets the client left empty, unless the type changed.
      const existing =
        type === integration.authenticationType
          ? this.cipher.toRuntime(integration.credentials)
          : undefined;

      integration.providerId = provider._id;
      integration.authenticationType = type;
      integration.credentials = this.cipher.toStored(
        normalizeCredentials(type, dto.credentials, existing),
      );
      integration.markModified('credentials');
    }

    if (dto.name !== undefined) integration.name = dto.name.trim();
    if (dto.baseUrl !== undefined)
      integration.baseUrl = dto.baseUrl ? cleanBaseUrl(dto.baseUrl) : undefined;
    if (dto.status !== undefined) integration.status = dto.status;
    if (dto.timezone !== undefined) integration.timezone = dto.timezone;
    if (dto.metadata !== undefined) {
      integration.metadata = dto.metadata;
      integration.markModified('metadata');
    }
    if (dto.polling?.enabled !== undefined)
      integration.polling.enabled = dto.polling.enabled;
    if (dto.polling?.intervalSeconds !== undefined)
      integration.polling.intervalSeconds = dto.polling.intervalSeconds;

    try {
      await integration.save();
    } catch (error) {
      throw this.duplicateNameError(error, 'This provider', integration.name);
    }

    if (
      integration.status === IntegrationStatus.ACTIVE &&
      integration.polling?.enabled
    ) {
      await this.ensureSyncState(integration._id);
    }

    return {
      message: 'Integration updated successfully',
      data: await this.findOne(id),
    };
  }

  // ---- DELETE ----------------------------------------------------------------

  async remove(id: string) {
    this.assertObjectId(id);
    const integration = await this.integrationModel.findById(id);
    if (!integration) throw new NotFoundException('Integration not found');

    await this.syncStateModel.deleteOne({ integrationId: integration._id });
    await this.integrationModel.deleteOne({ _id: integration._id });

    return { message: 'Integration deleted successfully' };
  }

  // ---- TEST CONNECTION -------------------------------------------------------

  /**
   * Checks only that the integration's authentication works; locations and
   * vehicles are fetched by each provider's adapter during ingestion.
   *  - Login endpoint configured: signs in, reads the token and lists what
   *    the login response contained.
   *  - API key / credentials sent on every request: there is no call that
   *    checks them on their own, so the answer is ok with verified: false.
   * Answers 200 with { ok: false, message } when the login fails so the UI
   * can show why; invalid input still answers 400.
   */
  async testConnection(dto: TestConnectionDto) {
    this.assertOneProvider(dto);
    // An unsaved provider is used as-is; nothing is written.
    const provider: ProviderForConfig = dto.providerId
      ? await this.getActiveProvider(dto.providerId)
      : {
          ...(dto.provider as unknown as TrackerProvider),
          _id: 'unsaved-provider',
        };
    const type = this.resolveAuthType(provider, dto.authenticationType);

    let existing: IntegrationCredentials | undefined;
    let savedBaseUrl: string | undefined;
    if (dto.integrationId) {
      const saved = await this.integrationModel
        .findById(dto.integrationId)
        .select('+credentials')
        .lean();
      savedBaseUrl = saved?.baseUrl;
      if (saved && saved.authenticationType === type) {
        existing = this.cipher.toRuntime(saved.credentials);
      }
    }

    const credentials = normalizeCredentials(type, dto.credentials, existing);

    // No integrationId: connection tests never touch the token cache.
    const config = buildIntegrationConfig(provider, {
      integrationId: '555555555555',
      name: 'connection-test',
      baseUrl: dto.baseUrl || savedBaseUrl,
      authenticationType: type,
      credentials,
    });

    const started = Date.now();
    try {
      const auth = await this.withTimeout(
        this.auth.verify(config),
        TEST_TIMEOUT_MS,
      );
      return {
        ok: true,
        verified: auth.mode === 'login',
        latencyMs: Date.now() - started,
        ...auth,
      };
    } catch (error) {
      return {
        ok: false,
        verified: false,
        latencyMs: Date.now() - started,
        ...this.describeError(error),
      };
    }
  }

  // ---- helpers ---------------------------------------------------------------

  private assertOneProvider(dto: { providerId?: string; provider?: unknown }) {
    if (Boolean(dto.providerId) === Boolean(dto.provider)) {
      throw new BadRequestException(
        'Send providerId (existing provider) or provider (new provider), not both',
      );
    }
  }

  private async getActiveProvider(providerId: string) {
    this.assertObjectId(providerId, 'providerId');
    const provider = await this.providerModel.findOne({
      _id: providerId,
      isActive: true,
    });


    if (!provider)
      throw new NotFoundException('Active tracker provider not found');
    return provider;
  }

  /** An integration's auth type is its provider's; reject a mismatch. */
  private resolveAuthType(
    provider: { name: string; authentication?: { type?: AuthenticationType } },
    requested?: AuthenticationType,
  ): AuthenticationType {
    const type = provider.authentication?.type ?? AuthenticationType.NONE;
    if (requested && requested !== type) {
      throw new BadRequestException(
        `${provider.name} uses ${type} authentication, not ${requested}`,
      );
    }
    return type;
  }

  private ensureSyncState(integrationId: Types.ObjectId) {
    return this.syncStateModel.updateOne(
      { integrationId },
      {
        $setOnInsert: {
          integrationId,
          nextRunAt: new Date(),
          leaseUntil: null,
          attempts: 0,
          lastStatus: 'pending',
          metadata: {},
        },
      },
      { upsert: true },
    );
  }

  /** Strips secrets; credentialsSet lists which credential fields are stored. */
  private toPublic(doc: Record<string, any>) {
    const { credentials, ...rest } = doc;
    return { ...rest, credentialsSet: this.cipher.credentialKeys(credentials) };
  }

  private duplicateNameError(error: unknown, owner: string, name: string) {
    if ((error as { code?: number })?.code === 11000) {
      return new ConflictException(
        `${owner} already has an integration named "${name}"`,
      );
    }
    return error;
  }

  private assertObjectId(id: string, field = 'id') {
    if (!isValidObjectId(id))
      throw new BadRequestException(`${field} is not a valid id`);
  }

  private withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new Error(`No response from the vendor within ${ms / 1000} s`),
          ),
        ms,
      );
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }

  private describeError(error: unknown): {
    stage: string;
    message: string;
    status?: number;
    vendorMessage?: string;
  } {
    const axiosError = error as AxiosError;
    if (axiosError?.isAxiosError) {
      const status = axiosError.response?.status;
      const url =
        `${axiosError.config?.method?.toUpperCase() ?? ''} ${axiosError.config?.url ?? ''}`.trim();
      const vendorMessage = vendorText(axiosError.response?.data);
      const said = vendorMessage ? `: ${vendorMessage}` : '';

      if (!status) {
        return {
          stage: 'network',
          message: `Couldn't reach the login endpoint (${url}): ${axiosError.code ?? axiosError.message}`,
        };
      }
      return {
        stage: 'auth',
        status,
        vendorMessage,
        message:
          status === 401 || status === 403
            ? `Login rejected the credentials (HTTP ${status})${said}`
            : status === 404 || status === 405
              ? `Login endpoint ${url} answered HTTP ${status}${said}. Check the login path and method on the provider.`
              : `Login failed with HTTP ${status}${said}`,
      };
    }

    const message = error instanceof Error ? error.message : 'Unknown error';
    this.logger.warn(`Connection test failed: ${message}`);
    return { stage: 'auth', message };
  }
}

/** A short error text from a vendor response body, if there is one. */
function vendorText(data: unknown): string | undefined {
  if (data == null || data === '') return undefined;
  if (typeof data === 'string') return data.slice(0, 200);
  if (typeof data !== 'object') return undefined;
  const body = data as Record<string, unknown>;
  for (const key of ['message', 'error_description', 'error', 'msg', 'detail', 'title']) {
    const v = body[key];
    if (typeof v === 'string' && v) return v.slice(0, 200);
    const nested = (v as { message?: unknown } | undefined)?.message;
    if (typeof nested === 'string' && nested) return nested.slice(0, 200);
  }
  return undefined;
}
