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
} from '../database/schemas/provider-integration.schema';
import { TrackerProvider } from '../database/schemas/tracker-provider.schema';
import { IntegrationSyncState } from '../database/schemas/integration-sync-state.schema';
import { ProviderVehicle } from '../database/schemas/provider-vehicle.schema';
import { LatestVehiclePosition } from '../database/schemas/latest-vehicle-position.schema';

import { TrackerAdapterRegistry } from '../trackers/registry/tracker-adapter.registry';
import { CredentialCipherService } from '../trackers/auth/credential-cipher.service';
import { normalizeAuthentication } from '../trackers/auth/authentication.validator';
import { TrackerIntegrationConfig } from '../common/interfaces/tracker-integration-config.interface';

import { CreateIntegrationDto } from './dto/create-integration.dto';
import { UpdateIntegrationDto } from './dto/update-integration.dto';
import { TestConnectionDto } from './dto/test-connection.dto';

const TEST_TIMEOUT_MS = 20_000;
const PROVIDER_FIELDS = 'name code adapterKey';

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

    private readonly adapterRegistry: TrackerAdapterRegistry,
    private readonly cipher: CredentialCipherService,
  ) {}

  // ---- CREATE ----------------------------------------------------------------

  async create(dto: CreateIntegrationDto) {
    const provider = await this.getActiveProvider(dto.providerId);

    const existing = await this.integrationModel.exists({
      providerId: provider._id,
      name: dto.name.trim(),
    });
    if (existing) {
      throw new ConflictException(
        `${provider.name} already has an integration named "${dto.name}"`,
      );
    }

    const authentication = normalizeAuthentication(dto.authentication);

    const integration = await this.integrationModel.create({
      providerId: provider._id,
      name: dto.name.trim(),
      baseUrl: this.cleanBaseUrl(dto.baseUrl),
      status: dto.status ?? IntegrationStatus.ACTIVE,
      authentication: this.cipher.toStored(authentication),
      settings: dto.settings ?? {},
      polling: {
        enabled: dto.pollingEnabled,
        intervalSeconds: dto.pollingIntervalSeconds ?? 300,
      },
    });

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
    const integration = await this.integrationModel.findById(id);
    if (!integration) throw new NotFoundException('Integration not found');

    if (dto.providerId) {
      const provider = await this.getActiveProvider(dto.providerId);
      integration.providerId = provider._id;
    }

    if (dto.name !== undefined) integration.name = dto.name.trim();
    if (dto.baseUrl !== undefined)
      integration.baseUrl = this.cleanBaseUrl(dto.baseUrl);
    if (dto.status !== undefined) integration.status = dto.status;
    if (dto.settings !== undefined) integration.settings = dto.settings;

    if (dto.authentication !== undefined) {
      const current = this.cipher.toRuntime(integration.authentication);
      const existingCredentials =
        current.type === dto.authentication.type
          ? (current as { credentials?: Record<string, string> }).credentials
          : undefined;

      const next = normalizeAuthentication(
        dto.authentication,
        existingCredentials,
      );
      integration.authentication = this.cipher.toStored(next);
      integration.markModified('authentication');
    }

    if (dto.pollingEnabled !== undefined)
      integration.polling.enabled = dto.pollingEnabled;
    if (dto.pollingIntervalSeconds !== undefined) {
      integration.polling.intervalSeconds = dto.pollingIntervalSeconds;
    }
    integration.markModified('polling');

    await integration.save();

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
   * Signs in with the given settings and fetches current locations once.
   * Answers 200 with { ok: false, message } when the vendor call fails so
   * the UI can show why; invalid input still answers 400.
   */
  async testConnection(dto: TestConnectionDto) {
    const provider = await this.getActiveProvider(dto.providerId);

    let existingCredentials: Record<string, string> | undefined;
    if (dto.integrationId) {
      const saved = await this.integrationModel
        .findById(dto.integrationId)
        .lean();
      if (saved && saved.authentication?.type === dto.authentication.type) {
        existingCredentials = (
          this.cipher.toRuntime(saved.authentication) as {
            credentials?: Record<string, string>;
          }
        ).credentials;
      }
    }

    const authentication = normalizeAuthentication(
      dto.authentication,
      existingCredentials,
    );

    let adapter: ReturnType<TrackerAdapterRegistry['getAdapter']>;
    try {
      adapter = this.adapterRegistry.getAdapter(provider.adapterKey);
    } catch {
      return {
        ok: false,
        stage: 'adapter',
        message: `No adapter is registered for "${provider.adapterKey}". Add one in TrackersModule.`,
      };
    }

    const config: TrackerIntegrationConfig = {
      // No integrationId: connection tests never touch the token cache.
      providerId: provider._id.toString(),
      adapterKey: provider.adapterKey,
      name: 'connection-test',
      baseUrl: this.cleanBaseUrl(dto.baseUrl),
      authentication,
      settings: dto.settings ?? {},
    };

    const started = Date.now();
    try {
      const locations = await this.withTimeout(
        adapter.fetchCurrentLocations(config),
        TEST_TIMEOUT_MS,
      );
      return {
        ok: true,
        message: 'Connected',
        recordsFetched: locations.length,
        latencyMs: Date.now() - started,
      };
    } catch (error) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        ...this.describeError(error),
      };
    }
  }

  // ---- helpers ---------------------------------------------------------------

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

  private toPublic(doc: Record<string, any>) {
    return { ...doc, authentication: this.cipher.toPublic(doc.authentication) };
  }

  private cleanBaseUrl(url: string) {
    return url.trim().replace(/\/+$/, '');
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
  } {
    const axiosError = error as AxiosError;
    if (axiosError?.isAxiosError) {
      const status = axiosError.response?.status;
      if (status === 401 || status === 403) {
        return {
          stage: 'auth',
          status,
          message: `Vendor rejected the credentials (HTTP ${status})`,
        };
      }
      if (status) {
        return {
          stage: 'request',
          status,
          message: `Vendor answered HTTP ${status}`,
        };
      }
      return {
        stage: 'network',
        message: `Couldn't reach the vendor: ${axiosError.code ?? axiosError.message}`,
      };
    }
    const message = error instanceof Error ? error.message : 'Unknown error';
    this.logger.warn(`Connection test failed: ${message}`);
    return { stage: 'response', message };
  }
}
