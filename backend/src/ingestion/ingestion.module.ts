import { Module } from '@nestjs/common';

import { BullModule } from '@nestjs/bullmq';

import { DatabaseModule } from '../database/database.module';

import { TrackersModule } from '../trackers/trackers.module';

import { INGESTION_QUEUE } from './constants/ingestion.constants';

import { IngestionQueue } from './queue/ingestion.queue';

import { IngestionProcessor } from './queue/ingestion.processor';

import { IngestionScheduler } from './scheduler/ingestion.scheduler';

import { IngestionService } from './services/ingestion.service';

import { LocationPersistenceService } from './services/location-persistence.service';

@Module({

  imports: [
    DatabaseModule,
    TrackersModule,
    BullModule.registerQueue({
      name: INGESTION_QUEUE,
    }),
  ],

  providers: [
    LocationPersistenceService,
    IngestionService,
    IngestionQueue,
    IngestionProcessor,
    IngestionScheduler,
  ],

  exports: [
    IngestionService,
    LocationPersistenceService,
    IngestionQueue,
  ],

})
export class IngestionModule {}