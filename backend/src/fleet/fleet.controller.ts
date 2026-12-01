import { Controller, Get, Param, Query } from '@nestjs/common';

import { FleetService } from './fleet.service';
import { DashboardService } from './dashboard.service';

@Controller()
export class FleetController {
  constructor(
    private readonly fleet: FleetService,
    private readonly dashboard: DashboardService,
  ) {}

  /**
   * Everything the dashboard shows. `range` is 24h | 7d | 30d; `tz` is an
   * IANA zone used to bucket the charts (defaults to UTC).
   */
  @Get('dashboard')
  overview(
    @Query('range') range?: string,
    @Query('integrationId') integrationId?: string,
    @Query('tz') tz?: string,
  ) {
    return this.dashboard.overview(range || '24h', integrationId, tz || 'UTC');
  }

  /** Latest position of every vehicle, for the live map. */
  @Get('fleet/live')
  live(@Query('integrationId') integrationId?: string) {
    return this.fleet.livePositions(integrationId);
  }

  /** Vehicles (provider_vehicles) with their latest position. */
  @Get('fleet/vehicles')
  vehicles(
    @Query('integrationId') integrationId?: string,
    @Query('search') search?: string,
  ) {
    return this.fleet.vehicles(integrationId, search);
  }

  /** Position history of one vehicle (vehicle_positions), oldest first. */
  @Get('fleet/vehicles/:integrationId/:externalVehicleId/track')
  track(
    @Param('integrationId') integrationId: string,
    @Param('externalVehicleId') externalVehicleId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    return this.fleet.track(integrationId, externalVehicleId, from, to, limit);
  }

  /** Paginated integration_logs, newest first. */
  @Get('sync-logs')
  logs(
    @Query('integrationId') integrationId?: string,
    @Query('jobType') jobType?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.fleet.logs({ integrationId, jobType, status, page, limit });
  }

  /** Counts by status for the last 24 hours and the latest run per job. */
  @Get('sync-logs/summary')
  logSummary() {
    return this.fleet.logSummary();
  }
}
