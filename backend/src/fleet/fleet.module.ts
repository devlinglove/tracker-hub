import { Module } from '@nestjs/common';

import { DatabaseModule } from '../database/database.module';
import { FleetController } from './fleet.controller';
import { FleetService } from './fleet.service';
import { DashboardService } from './dashboard.service';

/** Read-only endpoints for the Dashboard, Live Map, Devices and Sync Logs screens. */
@Module({
  imports: [DatabaseModule],
  controllers: [FleetController],
  providers: [FleetService, DashboardService],
})
export class FleetModule {}
