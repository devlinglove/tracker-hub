import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import {
  INGESTION_QUEUE,
  INGESTION_JOB,
  INGESTION_DEFAULTS,
} from '../constants/ingestion.constants';

import { IngestionJob } from '../interfaces/ingestion-job.interface';

@Injectable()
export class IngestionQueue {

  constructor(
    @InjectQueue(INGESTION_QUEUE)
    private readonly queue: Queue<IngestionJob>,
  ) {}

  async addIntegrationJob(
    integrationId: string,
    jobId: string,
  ) {

    return this.queue.add(
      INGESTION_JOB.SYNC_INTEGRATION,
      {
        integrationId,
      },
      {
        jobId,

        attempts: INGESTION_DEFAULTS.MAX_ATTEMPTS,

        backoff: {
          type: 'exponential',
          delay: INGESTION_DEFAULTS.BACKOFF_DELAY_MS,
        },

        removeOnComplete: {
          age: 86400,
          count: 10000,
        },

        removeOnFail: {
          age: 604800,
        },
      },
    );
  }

  /** Vehicle sync job; runs every 30 minutes per integration. */
  async addVehiclesJob(integrationId: string, jobId: string) {
    return this.queue.add(
      INGESTION_JOB.SYNC_VEHICLES,
      { integrationId },
      {
        jobId,
        attempts: INGESTION_DEFAULTS.MAX_ATTEMPTS,
        backoff: {
          type: 'exponential',
          delay: INGESTION_DEFAULTS.BACKOFF_DELAY_MS,
        },
        removeOnComplete: { age: 86400, count: 10000 },
        removeOnFail: { age: 604800 },
      },
    );
  }
}