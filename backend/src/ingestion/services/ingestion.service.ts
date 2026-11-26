
import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  ProviderIntegration,
} from '../../database/schemas/provider-integration.schema';

import {
  TrackerProvider,
} from '../../database/schemas/tracker-provider.schema';

import {
  IntegrationSyncState,
} from '../../database/schemas/integration-sync-state.schema';

import { TrackerAdapterRegistry } from '../../trackers/registry/tracker-adapter.registry';


import {
  TrackerLocation,
} from '../../common/interfaces/tracker-location.interface';
import { TrackerIntegrationConfig } from 'src/common/interfaces/tracker-integration-config.interface';
import { LocationPersistenceService } from './location-persistence.service';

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

    private readonly adapterRegistry: TrackerAdapterRegistry,
    private readonly locationPersistenceService: LocationPersistenceService,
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

    try {
      // 1. Load integration
      const integration = await this.integrationModel
        .findOne({
          _id: integrationId,
          //status: 'active',
          'polling.enabled': true,
        })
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

      // 3. Resolve adapter using provider.adapterKey
      const adapter = this.adapterRegistry.getAdapter(provider.adapterKey);

      if (!adapter) {
        throw new Error(
          `No tracker adapter registered for key: ${provider.adapterKey}`,
        );
      }

      // 4. Build the adapter configuration.
      // IMPORTANT: Map your database authentication structure
      // to the TrackerAuthentication union used by your adapters.
      const config: TrackerIntegrationConfig = {
        integrationId: integration._id.toString(),
        providerId: provider._id.toString(),
        adapterKey: provider.adapterKey,
        name: integration.name,
        baseUrl: integration.baseUrl,
        authentication: this.mapAuthentication(
          integration.authentication,
        ),
        //settings: integration.settings ?? {},
      };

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

      // 6. Fetch normalized locations from the provider
      const locations = await adapter.fetchCurrentLocations(config);

      // Save locations to MongoDB
      const persistenceResult =
        await this.locationPersistenceService.saveLocations(
          integration._id.toString(),
          provider._id.toString(),
          locations,
        );

      console.log('Location persistence completed', persistenceResult);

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

      this.logger.log(
        `Ingestion completed for ${integrationId}. Records fetched: ${locations.length}`,
      );

      return {
        integrationId: integration._id.toString(),
        providerId: provider._id.toString(),
        recordsFetched: locations.length,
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

      throw error;
    }
  }

  /**
   * Convert the authentication object stored in MongoDB
   * into the authentication format expected by tracker adapters.
   *
   * Adjust this method to match your actual schema.
   */
  private mapAuthentication(
    authentication: any,
  ): TrackerIntegrationConfig['authentication'] {
    if (!authentication || authentication.type === 'none') {
      return { type: 'none' };
    }

    switch (authentication.type) {
      case 'bearer':
        return {
          type: 'bearer',
          accessToken:
            authentication.credentials?.accessToken ??
            authentication.accessToken,
        };

      case 'apiKey':
        return {
          type: 'apiKey',
          apiKey:
            authentication.credentials?.apiKey ??
            authentication.apiKey,
          headerName:
            authentication.headerName ??
            authentication.credentials?.headerName,
        };

      case 'basic':
        return {
          type: 'basic',
          username:
            authentication.credentials?.username ??
            authentication.username,
          password:
            authentication.credentials?.password ??
            authentication.password,
        };

      default:
        throw new Error(
          `Unsupported authentication type: ${authentication.type}`,
        );
    }
  }
}
