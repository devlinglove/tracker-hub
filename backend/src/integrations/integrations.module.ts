import { Module } from '@nestjs/common';

import { DatabaseModule } from '../database/database.module';
import { TrackersModule } from '../trackers/trackers.module';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';

@Module({
  imports: [DatabaseModule, TrackersModule],
  controllers: [IntegrationsController],
  providers: [IntegrationsService],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
