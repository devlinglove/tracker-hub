import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  IntegrationSyncState,
  IntegrationSyncStateDocument,
} from '../../database/schemas/integration-sync-state.schema';

import {
  ProviderIntegration,
  ProviderIntegrationDocument,
  IntegrationStatus,
} from '../../database/schemas/provider-integration.schema';

import { IngestionQueue } from '../queue/ingestion.queue';

@Injectable()
export class IngestionScheduler {

  private readonly logger = new Logger(
    IngestionScheduler.name,
  );

  private readonly leaseDurationMs = 15 * 60 * 1000;

  constructor(

    @InjectModel(IntegrationSyncState.name)
    private readonly syncStateModel:
      Model<IntegrationSyncStateDocument>,

    @InjectModel(ProviderIntegration.name)
    private readonly integrationModel:
      Model<ProviderIntegrationDocument>,

    private readonly ingestionQueue: IngestionQueue,

  ) {}

  @Cron(CronExpression.EVERY_10_SECONDS)
  async scheduleDueIntegrations() {

    const now = new Date();

    const dueStates = await this.syncStateModel
      .find({
        nextRunAt: { $lte: now },

        $or: [
          { leaseUntil: null },
          { leaseUntil: { $exists: false } },
          { leaseUntil: { $lte: now } },
        ],
      })
      .sort({ nextRunAt: 1 })
      .limit(100)
      .lean()
      .exec();

    for (const state of dueStates) {

      await this.scheduleIntegration(
        state.integrationId.toString(),
      );
    }
  }

  private async scheduleIntegration(
    integrationId: string,
  ) {

    const now = new Date();

    const integration = await this.integrationModel
      .findOne({
        _id: integrationId,
        status: IntegrationStatus.ACTIVE,
        'polling.enabled': true,
      })
      .lean()
      .exec();

    if (!integration) {
      return;
    }

    const intervalSeconds =
      integration.polling?.intervalSeconds ?? 300;

    if (
      !Number.isFinite(intervalSeconds) ||
      intervalSeconds < 10
    ) {
      this.logger.warn(
        `Invalid polling interval: ${integrationId}`,
      );

      return;
    }

    const leaseUntil = new Date(
      now.getTime() + this.leaseDurationMs,
    );

    const nextRunAt = new Date(
      now.getTime() + intervalSeconds * 1000,
    );

    // Atomic claim.
    const claimed = await this.syncStateModel
      .findOneAndUpdate(
        {
          integrationId: integration._id,

          nextRunAt: { $lte: now },

          $or: [
            { leaseUntil: null },
            { leaseUntil: { $exists: false } },
            { leaseUntil: { $lte: now } },
          ],
        },
        {
          $set: {
            leaseUntil,
            nextRunAt,
            lastEnqueuedAt: now,
          },
        },
        {
          new: true,
        },
      )
      .exec();

    if (!claimed) {
      return;
    }

    const jobId = [
      'integration',
      integrationId,
      now.getTime(),
    ].join('-');

    try {

      await this.ingestionQueue.addIntegrationJob(
        integrationId,
        jobId,
      );

      this.logger.log(
        `Integration scheduled: ${integrationId}`,
      );

    } catch (error) {

      // Release the claim if queue insertion fails.
      await this.syncStateModel.updateOne(
        {
          _id: claimed._id,
          lastEnqueuedAt: now,
        },
        {
          $set: {
            nextRunAt: now,
            leaseUntil: null,
          },
        },
      );

      this.logger.error(
        `Failed to enqueue integration ${integrationId}`,
        error.stack,
      );

    }
  }
}