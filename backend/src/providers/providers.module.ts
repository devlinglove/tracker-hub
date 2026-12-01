import { Module } from '@nestjs/common';

import { DatabaseModule } from '../database/database.module';
import { TrackersModule } from '../trackers/trackers.module';

import { ProvidersController } from './providers.controller';
import { ProvidersService } from './providers.service';

@Module({
  imports: [DatabaseModule, TrackersModule],

  controllers: [ProvidersController],

  providers: [ProvidersService],

  exports: [ProvidersService],
})
export class ProvidersModule {}