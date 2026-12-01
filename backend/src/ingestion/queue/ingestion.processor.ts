import {
  Processor,
  WorkerHost,
  OnWorkerEvent,
} from '@nestjs/bullmq';

import { Job } from 'bullmq';

import { Logger } from '@nestjs/common';

import {
  INGESTION_QUEUE,
  INGESTION_DEFAULTS,
  INGESTION_JOB,
} from '../constants/ingestion.constants';

import { IngestionJob } from '../interfaces/ingestion-job.interface';

import { IngestionService } from '../services/ingestion.service';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  IntegrationSyncState,
  IntegrationSyncStateDocument,
} from '../../database/schemas/integration-sync-state.schema';

import {
  ProviderIntegration,
  ProviderIntegrationDocument,
} from '../../database/schemas/provider-integration.schema';

@Processor(INGESTION_QUEUE, {
  concurrency: INGESTION_DEFAULTS.CONCURRENCY,
  lockDuration: INGESTION_DEFAULTS.LOCK_DURATION_MS,
})
export class IngestionProcessor extends WorkerHost {

  private readonly logger = new Logger(
    IngestionProcessor.name,
  );

  constructor(

    private readonly ingestionService: IngestionService,

    @InjectModel(IntegrationSyncState.name)
    private readonly syncStateModel:
      Model<IntegrationSyncStateDocument>,

    @InjectModel(ProviderIntegration.name)
    private readonly integrationModel:
      Model<ProviderIntegrationDocument>,

  ) {
    super();
  }

  async process(
    job: Job<IngestionJob>,
  ) {

    const { integrationId } = job.data;

    // Vehicle sync (every 30 minutes)
    if (job.name === INGESTION_JOB.SYNC_VEHICLES) {
      this.logger.log(`Syncing vehicles: ${integrationId}`);
      const result = await this.ingestionService.syncVehicles(integrationId);
      return { integrationId, ...result, status: 'success' };
    }

    this.logger.log(
      `Processing integration: ${integrationId}`,
    );

    const result =
      await this.ingestionService.executeIntegration(
        integrationId,
      );

    // Do not store thousands of GPS records
    // inside the BullMQ job result.
    return {
      integrationId,
      recordsFetched: result.recordsFetched,
      status: 'success',
    };
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job<IngestionJob>) {

    this.logger.log(
      `Integration job completed: ${job.data.integrationId}`,
    );
  }

  @OnWorkerEvent('failed')
  async onFailed(
    job: Job<IngestionJob>,
    error: Error,
  ) {

    if (!job) {
      return;
    }

    const integrationId = job.data.integrationId;

    // Vehicle sync failures don't touch the locations sync state.
    if (job.name === INGESTION_JOB.SYNC_VEHICLES) {
      this.logger.error(
        `Vehicle sync failed: ${integrationId}. Attempt ${job.attemptsMade}. ${error.message}`,
      );
      return;
    }

    const maxAttempts =
      job.opts.attempts ??
      INGESTION_DEFAULTS.MAX_ATTEMPTS;

    const isFinalAttempt =
      job.attemptsMade >= maxAttempts;

    this.logger.error(
      `Integration job failed: ${integrationId}. ` +
      `Attempt ${job.attemptsMade}/${maxAttempts}. ` +
      error.message,
    );

    // BullMQ emits failed events for each attempt.
    // Only release the lease after the final attempt.
    if (!isFinalAttempt) {
      return;
    }

    const integration = await this.integrationModel
      .findById(integrationId)
      .select('polling.intervalSeconds')
      .lean()
      .exec();

    const intervalSeconds =
      integration?.polling?.intervalSeconds ??
      INGESTION_DEFAULTS.INTERVAL_SECONDS;

    const nextRunAt = new Date(
      Date.now() + intervalSeconds * 1000,
    );

    await this.syncStateModel.updateOne(
      {
        integrationId,
      },
      {
        $set: {
          leaseUntil: null,
          nextRunAt,
          lastStatus: 'failed',
          lastError: error.message,
          lastCompletedAt: new Date(),
        },
      },
    );

  }
}