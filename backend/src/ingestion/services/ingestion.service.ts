
import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import {
  ProviderIntegration,
} from '../../database/schemas/provider-integration.schema';

import {
  TrackerProvider,
} from '../../database/schemas/tracker-provider.schema';

import {
  IntegrationSyncState,
} from '../../database/schemas/integration-sync-state.schema';

import { ProviderVehicle } from '../../database/schemas/provider-vehicle.schema';
import { IntegrationLog } from '../../database/schemas/integration-log.schema';
import { TrackerVehicle } from '../../common/interfaces/tracker-vehicle.interface';

import { TrackerAdapterRegistry } from '../../trackers/registry/tracker-adapter.registry';


import {
  TrackerLocation,
} from '../../common/interfaces/tracker-location.interface';
import { TrackerIntegrationConfig } from 'src/common/interfaces/tracker-integration-config.interface';
import { LocationPersistenceService } from './location-persistence.service';
import { CredentialCipherService } from '../../trackers/auth/credential-cipher.service';
import { buildIntegrationConfig } from '../../trackers/build-integration-config';

@Injectable()
export class IngestionService implements OnModuleInit {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    @InjectModel(ProviderIntegration.name)
    private readonly integrationModel: Model<ProviderIntegration>,

    @InjectModel(TrackerProvider.name)
    private readonly providerModel: Model<TrackerProvider>,

    @InjectModel(IntegrationSyncState.name)
    private readonly syncStateModel: Model<IntegrationSyncState>,

    @InjectModel(ProviderVehicle.name)
    private readonly vehicleModel: Model<ProviderVehicle>,

    @InjectModel(IntegrationLog.name)
    private readonly logModel: Model<IntegrationLog>,

    private readonly adapterRegistry: TrackerAdapterRegistry,
    private readonly locationPersistenceService: LocationPersistenceService,
    private readonly cipher: CredentialCipherService,
  ) {}

  /**
   * Runs once when NestJS initializes this provider.
   *
   * This initializes sync-state documents for integrations
   * that existed before the sync-state logic was introduced.
   */
  async onModuleInit(): Promise<void> {
    await this.initializeMissingSyncStates();
  }

  /**
   * Create missing sync-state records for active integrations.
   *
   * Existing sync-state records are not overwritten.
   */
  async initializeMissingSyncStates(): Promise<void> {
    this.logger.log('Initializing missing integration sync states...');

    const integrations = await this.integrationModel
      .find({
        //status: 'active',
        'polling.enabled': true,
      })
      .select('_id')
      .lean()
      .exec();

    if (!integrations.length) {
      this.logger.log('No active integrations found.');
      return;
    }

    const now = new Date();

    const operations = integrations.map((integration) => ({
      updateOne: {
        filter: {
          integrationId: integration._id,
        },
        update: {
          $setOnInsert: {
            integrationId: integration._id,
            nextRunAt: now,
            leaseUntil: null,
            attempts: 0,
            lastStatus: 'pending',
            metadata: {},
          },
        },
        upsert: true,
      },
    }));

    const result = await this.syncStateModel.bulkWrite(operations);

    this.logger.log(
      `Sync-state initialization completed. Found: ${integrations.length}, created: ${result.upsertedCount}`,
    );
  }

  /**
   * Execute one polling cycle for an integration.
   *
   * This method only fetches and normalizes data.
   * Phase 4 will add persistence of locations into MongoDB.
   */

  
  async executeIntegration(
    integrationId: string,
  ): Promise<{
    integrationId: string;
    providerId: string;
    recordsFetched: number;
    locations: TrackerLocation[];
  }> {
    const startedAt = new Date();
    let providerId: Types.ObjectId | undefined;

    try {
      // 1. Load integration
      const integration = await this.integrationModel
        .findOne({
          _id: integrationId,
          //status: 'active',
          'polling.enabled': true,
        })
        .select('+credentials')
        .lean()
        .exec();

      if (!integration) {
        throw new NotFoundException(
          `Active integration ${integrationId} was not found.`,
        );
      }

      // 2. Load provider
      const provider = await this.providerModel
        .findOne({
          _id: integration.providerId,
          isActive: true,
        })
        .lean()
        .exec();

      if (!provider) {
        throw new NotFoundException(
          `Active provider for integration ${integrationId} was not found.`,
        );
      }
      providerId = provider._id;

      // 3. Resolve adapter using provider.adapterKey
      const adapter = this.adapterRegistry.getAdapter(provider.adapterKey);

      if (!adapter) {
        throw new Error(
          `No tracker adapter registered for key: ${provider.adapterKey}`,
        );
      }

      // 4. Build the adapter configuration: provider auth config + endpoints,
      // integration credentials (decrypted; lives only for this run).
      const config: TrackerIntegrationConfig = buildIntegrationConfig(
        provider,
        {
          integrationId: integration._id.toString(),
          name: integration.name,
          baseUrl: integration.baseUrl,
          authenticationType: integration.authenticationType,
          credentials: this.cipher.toRuntime(integration.credentials),
          timezone: integration.timezone,
        },
      );

      // 5. Mark execution as started
      await this.syncStateModel.updateOne(
        { integrationId: integration._id },
        {
          $set: {
            lastStartedAt: startedAt,
            lastStatus: 'running',
            lastError: null,
          },
          $inc: {
            attempts: 1,
          },
        },
      );

      this.logger.log(
        `Starting ingestion for integration ${integrationId}`,
      );

      // 6. Vehicles saved for this provider (filled by syncVehicles every 30 min).
      // None saved yet (e.g. a new integration) → fetch and save them now,
      // then continue with locations. If the provider still returns none,
      // skip locations this run.
      let licenseNums = await this.loadLicenseNums(integration._id);

      if (!licenseNums.length) {
        this.logger.log(
          `No vehicles saved for integration ${integrationId}, fetching them from the provider first`,
        );
        await this.syncVehicles(integrationId);
        licenseNums = await this.loadLicenseNums(integration._id);
      }

      if (!licenseNums.length) {
        this.logger.warn(
          `Provider returned no vehicles for integration ${integrationId}, skipping locations.`,
        );

        await this.syncStateModel.updateOne(
          { integrationId: integration._id },
          {
            $set: {
              lastCompletedAt: new Date(),
              lastStatus: 'skipped',
              lastError: 'No vehicles saved yet',
              attempts: 0,
              leaseUntil: null,
            },
          },
        );
        await this.writeLog({
          integrationId,
          providerId,
          jobType: 'locations',
          status: 'skipped',
          startedAt,
          errorMessage: 'No vehicles saved yet',
        });
        return {
          integrationId: integration._id.toString(),
          providerId: provider._id.toString(),
          recordsFetched: 0,
          locations: [],
        };
      }

      const locations = [];
      let recordsFetched = 0; // live + history points fetched this run
      let recordsInserted = 0;
      let recordsFailed = 0;
      let logMetadata: Record<string, unknown> = {
        vehicles: licenseNums.length,
      };

      // 7. Fetch locations for those vehicles (licenseNums go in the request body)
      // const locations = await adapter.fetchCurrentLocations(
      //   config,
      //   undefined,
      //   licenseNums,
      // );

      // const persistenceResult = await this.locationPersistenceService.saveLocations(
      //     integration._id.toString(),
      //     provider._id.toString(),
      //     locations,
      //   );

      // console.log('Location persistence completed', persistenceResult);

      // 7b. Live locations, for adapters without a history call (e.g. eDrive).
      if (!adapter.fetchHistoricalLocations) {
        const current = await adapter.fetchCurrentLocations(
          config,
          undefined,
          licenseNums,
        );
        const currentResult =
          await this.locationPersistenceService.saveLocations(
            integration._id.toString(),
            provider._id.toString(),
            current,
          );
        recordsFetched += current.length;
        recordsInserted += currentResult.inserted ?? 0;
        recordsFailed +=
          currentResult.received - (currentResult.valid ?? currentResult.saved);
        this.logger.log(
          `Live locations for ${integrationId}: ${current.length} points, saved ${currentResult.saved}`,
        );
      }

      // 8. History since the last successful run (adapters that implement
      // fetchHistoricalLocations and have a history endpoint saved;
      // currently Heto Magnum only). Window is capped at 24 hours.


      if (adapter.fetchHistoricalLocations && config.endpoints?.locations?.path) {
        const to = new Date();
        const intervalMs = (integration.polling?.intervalSeconds ?? 300) * 1000;
        const syncState = await this.syncStateModel
          .findOne({ integrationId: integration._id })
          .select('lastSuccessfulAt')
          .lean()
          .exec();
        const maxWindowMs = 24 * 60 * 60 * 1000;
        const from = new Date(
          Math.max(
            syncState?.lastSuccessfulAt
              ? new Date(syncState.lastSuccessfulAt).getTime()
              : to.getTime() - intervalMs,
            to.getTime() - maxWindowMs,
          ),
        );

        const history = await adapter.fetchHistoricalLocations(
          config,
          from,
          to,
          undefined,
          licenseNums,
        );
        const historyResult =
          await this.locationPersistenceService.saveLocations(
            integration._id.toString(),
            provider._id.toString(),
            history,
          );
        recordsFetched += history.length;
        recordsInserted += historyResult.inserted ?? 0;
        recordsFailed +=
          historyResult.received - (historyResult.valid ?? historyResult.saved);
        logMetadata = {
          ...logMetadata,
          from: from.toISOString(),
          to: to.toISOString(),
        };
        this.logger.log(
          `History for ${integrationId} ${from.toISOString()} to ${to.toISOString()}: ${history.length} points, saved ${historyResult.saved}`,
        );
      }

      const completedAt = new Date();

      // 7. Update sync state after success
      await this.syncStateModel.updateOne(
        { integrationId: integration._id },
        {
          $set: {
            lastCompletedAt: completedAt,
            lastSuccessfulAt: completedAt,
            lastStatus: 'success',
            lastError: null,
            attempts: 0,
            leaseUntil: null,
          },
        },
      );

      await this.writeLog({
        integrationId,
        providerId,
        jobType: 'locations',
        status: recordsFailed > 0 ? 'partial' : 'success',
        startedAt,
        completedAt,
        recordsFetched,
        recordsInserted,
        recordsFailed,
        metadata: logMetadata,
      });

      this.logger.log(
        `Ingestion completed for ${integrationId}. Records fetched: ${recordsFetched}`,
      );

      return {
        integrationId: integration._id.toString(),
        providerId: provider._id.toString(),
        recordsFetched,
        locations,
      };

    } catch (error) {
      const completedAt = new Date();
      const message =
        error instanceof Error ? error.message : 'Unknown ingestion error';

      this.logger.error(
        `Ingestion failed for integration ${integrationId}: ${message}`,
      );

      // Do not release the lease here.
      // BullMQ may retry this job. The final-failure handler
      // in the processor should release the lease.
      await this.syncStateModel.updateOne(
        { integrationId },
        {
          $set: {
            lastStartedAt: startedAt,
            lastCompletedAt: completedAt,
            lastStatus: 'failed',
            lastError: message,
          },
        },
      );

      await this.writeLog({
        integrationId,
        providerId,
        jobType: 'locations',
        status: 'failed',
        startedAt,
        completedAt,
        errorMessage: message,
        httpStatus: this.httpStatusOf(error),
      });

      throw error;
    }
  }

  /**
   * Vehicle sync (every 30 minutes, see IngestionScheduler): fetches the
   * integration's vehicles from the provider and inserts the new ones.
   */
  async syncVehicles(integrationId: string): Promise<{ fetched: number; added: number }> {
    const startedAt = new Date();
    let providerId: Types.ObjectId | undefined;

    try {
      const result = await this.runVehicleSync(integrationId, (id) => {
        providerId = id;
      });
      await this.writeLog({
        integrationId,
        providerId,
        jobType: 'vehicles',
        status: 'success',
        startedAt,
        recordsFetched: result.fetched,
        recordsInserted: result.added,
      });
      return result;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unknown vehicle sync error';
      await this.writeLog({
        integrationId,
        providerId,
        jobType: 'vehicles',
        status: 'failed',
        startedAt,
        errorMessage: message,
        httpStatus: this.httpStatusOf(error),
      });
      throw error;
    }
  }

  private async runVehicleSync(
    integrationId: string,
    onProvider: (providerId: Types.ObjectId) => void,
  ): Promise<{ fetched: number; added: number }> {
    // 1. Integration
    const integration = await this.integrationModel
      .findById(integrationId)
      .select('+credentials')
      .lean()
      .exec();
    if (!integration) {
      throw new NotFoundException(`Integration ${integrationId} was not found.`);
    }

    // 2. Provider
    const provider = await this.providerModel
      .findOne({ _id: integration.providerId, isActive: true })
      .lean()
      .exec();
    if (!provider) {
      throw new NotFoundException(
        `Active provider for integration ${integrationId} was not found.`,
      );
    }
    onProvider(provider._id);

    // 3. Adapter + config
    const adapter = this.adapterRegistry.getAdapter(provider.adapterKey);
    const config: TrackerIntegrationConfig = buildIntegrationConfig(provider, {
      integrationId: integration._id.toString(),
      name: integration.name,
      baseUrl: integration.baseUrl,
      authenticationType: integration.authenticationType,
      credentials: this.cipher.toRuntime(integration.credentials),
      timezone: integration.timezone,
    });

    // 4. Fetch vehicles and insert the new ones
    const vehicles = await adapter.fetchVehicles(config);
    const added = await this.saveNewVehicles(
      integration._id,
      provider._id,
      vehicles,
    );

    this.logger.log(
      `Vehicle sync for ${integrationId}: fetched ${vehicles.length}, new ${added}`,
    );
    return { fetched: vehicles.length, added };
  }

  /** License numbers of the integration's active saved vehicles. */
  private async loadLicenseNums(integrationId: Types.ObjectId): Promise<string[]> {
    const vehicles = await this.vehicleModel
      .find({ integrationId, isActive: true })
      .select('licenseNum')
      .lean()
      .exec();
    return vehicles.map((v) => v.licenseNum).filter(Boolean) as string[];
  }

  /**
   * Writes one integration_logs record per job run. Never throws: a failed
   * log write must not fail (or retry) the ingestion job itself.
   */
  private async writeLog(entry: {
    integrationId: string;
    providerId?: Types.ObjectId;
    jobType: 'locations' | 'vehicles';
    status: 'success' | 'failed' | 'partial' | 'skipped';
    startedAt: Date;
    completedAt?: Date;
    recordsFetched?: number;
    recordsInserted?: number;
    recordsUpdated?: number;
    recordsFailed?: number;
    httpStatus?: number;
    errorMessage?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    if (!Types.ObjectId.isValid(entry.integrationId)) return;
    const completedAt = entry.completedAt ?? new Date();
    try {
      await this.logModel.create({
        ...entry,
        integrationId: new Types.ObjectId(entry.integrationId),
        completedAt,
        durationMs: completedAt.getTime() - entry.startedAt.getTime(),
      });
    } catch (error) {
      this.logger.error(
        `Failed to write integration log for ${entry.integrationId}: ${
          error instanceof Error ? error.message : error
        }`,
      );
    }
  }

  /** HTTP status of a failed provider call (the HTTP client rethrows Axios errors). */
  private httpStatusOf(error: unknown): number | undefined {
    const status = (error as { response?: { status?: unknown } })?.response
      ?.status;
    return typeof status === 'number' ? status : undefined;
  }

  /**
   * Inserts vehicles that don't exist yet for this provider (matched on
   * providerId + externalVehicleId). Existing vehicles are left as they are.
   * Returns how many were inserted.
   */
  private async saveNewVehicles(
    integrationId: Types.ObjectId,
    providerId: Types.ObjectId,
    vehicles: TrackerVehicle[],
  ): Promise<number> {
    if (!vehicles.length) return 0;

    // Filter = the unique index (integrationId + externalVehicleId), so
    // MongoDB retries an upsert that races with another job instead of
    // failing. Duplicates that still slip through mean "already saved".
    const ops = vehicles.map((v) => ({
        updateOne: {
          filter: { integrationId, externalVehicleId: v.externalVehicleId },
          update: {
            $setOnInsert: {
              integrationId,
              providerId,
              externalVehicleId: v.externalVehicleId,
              licenseNum: v.licenseNum || v.externalVehicleId,
              imei: v.imei ?? undefined,
              isActive: v.isActive ?? true,
            },
          },
          upsert: true,
        },
      }));

    try {
      const result = await this.vehicleModel.bulkWrite(ops, { ordered: false });
      return result.upsertedCount;
    } catch (error) {
      const bulk = error as {
        code?: number;
        writeErrors?: { code?: number }[];
        result?: { upsertedCount?: number; nUpserted?: number };
      };
      const writeErrors = bulk.writeErrors ?? [];
      const onlyDuplicates =
        writeErrors.length > 0
          ? writeErrors.every((e) => e.code === 11000)
          : bulk.code === 11000;
      if (!onlyDuplicates) throw error;

      this.logger.warn(
        `Vehicle sync for ${integrationId}: ${writeErrors.length || 1} vehicle(s) were saved by another job at the same time, skipped`,
      );
      return bulk.result?.upsertedCount ?? bulk.result?.nUpserted ?? 0;
    }
  }
}
