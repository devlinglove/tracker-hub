import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';

import {
  IntegrationStatus,
  ProviderIntegration,
} from '../database/schemas/provider-integration.schema';
import { ProviderVehicle } from '../database/schemas/provider-vehicle.schema';
import { LatestVehiclePosition } from '../database/schemas/latest-vehicle-position.schema';
import { IntegrationLog } from '../database/schemas/integration-log.schema';

/** Same threshold as FleetService: no fix for an hour means offline. */
const OFFLINE_AFTER_MS = 60 * 60 * 1000;

/** Chart window and bucket size for each range the dashboard offers. */
const RANGES = {
  '24h': { hours: 24, unit: 'hour', binSize: 1 },
  '7d': { hours: 24 * 7, unit: 'hour', binSize: 6 },
  '30d': { hours: 24 * 30, unit: 'day', binSize: 1 },
} as const;

export type DashboardRange = keyof typeof RANGES;

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(ProviderIntegration.name)
    private readonly integrationModel: Model<ProviderIntegration>,
    @InjectModel(ProviderVehicle.name)
    private readonly vehicleModel: Model<ProviderVehicle>,
    @InjectModel(LatestVehiclePosition.name)
    private readonly latestModel: Model<LatestVehiclePosition>,
    @InjectModel(IntegrationLog.name)
    private readonly logModel: Model<IntegrationLog>,
  ) {}

  async overview(rangeKey = '24h', integrationId?: string, timezone = 'UTC') {
    const range = RANGES[rangeKey as DashboardRange];
    if (!range) {
      throw new BadRequestException(
        `range must be one of ${Object.keys(RANGES).join(', ')}`,
      );
    }
    const tz = this.validTimezone(timezone);
    const now = new Date();
    const since = new Date(now.getTime() - range.hours * 3600 * 1000);
    const offlineBefore = new Date(now.getTime() - OFFLINE_AFTER_MS);

    const scope: Record<string, unknown> = {};
    if (integrationId) {
      if (!isValidObjectId(integrationId)) {
        throw new BadRequestException('Invalid integrationId');
      }
      scope.integrationId = new Types.ObjectId(integrationId);
    }
    const integrationScope = scope.integrationId ? { _id: scope.integrationId } : {};

    const [
      integrations,
      vehicleCounts,
      fleetStates,
      logBuckets,
      logTotals,
      lastRuns,
      recentFailures,
    ] = await Promise.all([
      this.integrationModel
        .find(integrationScope)
        .populate('providerId', 'name code')
        .select('name status polling providerId lastSyncedAt lastError')
        .sort({ name: 1 })
        .lean()
        .exec(),

      // Vehicles per integration.
      this.vehicleModel.aggregate<{ _id: Types.ObjectId; total: number }>([
        { $match: scope },
        { $group: { _id: '$integrationId', total: { $sum: 1 } } },
      ]),

      // Current state of every vehicle that has reported, per integration.
      this.latestModel.aggregate<{
        _id: { integrationId: Types.ObjectId; state: string };
        count: number;
      }>([
        { $match: scope },
        {
          $group: {
            _id: {
              integrationId: '$integrationId',
              state: {
                $switch: {
                  branches: [
                    { case: { $lt: ['$gpsTime', offlineBefore] }, then: 'offline' },
                    { case: { $gt: ['$speed', 0] }, then: 'moving' },
                    { case: { $eq: ['$ignition', true] }, then: 'idle' },
                  ],
                  default: 'stopped',
                },
              },
            },
            count: { $sum: 1 },
          },
        },
      ]),

      // Runs by result and positions ingested, per time bucket.
      this.logModel.aggregate<{
        _id: { t: Date; status: string };
        runs: number;
        inserted: number;
      }>([
        { $match: { ...scope, startedAt: { $gte: since } } },
        {
          $group: {
            _id: {
              t: {
                $dateTrunc: {
                  date: '$startedAt',
                  unit: range.unit,
                  binSize: range.binSize,
                  timezone: tz,
                },
              },
              status: '$status',
            },
            runs: { $sum: 1 },
            inserted: {
              $sum: {
                $cond: [{ $eq: ['$jobType', 'locations'] }, '$recordsInserted', 0],
              },
            },
          },
        },
      ]),

      // Totals for the KPI tiles and the per-integration failure count.
      this.logModel.aggregate<{
        _id: { integrationId: Types.ObjectId; status: string };
        runs: number;
      }>([
        { $match: { ...scope, startedAt: { $gte: since } } },
        {
          $group: {
            _id: { integrationId: '$integrationId', status: '$status' },
            runs: { $sum: 1 },
          },
        },
      ]),

      // Latest run of each job per integration (any age).
      this.logModel.aggregate([
        { $match: scope },
        { $sort: { startedAt: -1 } },
        {
          $group: {
            _id: { integrationId: '$integrationId', jobType: '$jobType' },
            status: { $first: '$status' },
            startedAt: { $first: '$startedAt' },
            errorMessage: { $first: '$errorMessage' },
            recordsFetched: { $first: '$recordsFetched' },
          },
        },
      ]),

      this.logModel.aggregate([
        {
          $match: {
            ...scope,
            startedAt: { $gte: since },
            status: { $in: ['failed', 'partial'] },
          },
        },
        { $sort: { startedAt: -1 } },
        { $limit: 6 },
        {
          $lookup: {
            from: 'provider_integrations',
            localField: 'integrationId',
            foreignField: '_id',
            pipeline: [{ $project: { name: 1 } }],
            as: 'integration',
          },
        },
        {
          $project: {
            integrationId: 1,
            jobType: 1,
            status: 1,
            startedAt: 1,
            errorMessage: 1,
            httpStatus: 1,
            integrationName: { $first: '$integration.name' },
          },
        },
      ]),
    ]);

    // ---- fleet state totals and per-integration breakdowns ----
    const key = (id: unknown) => String(id);
    const fleet = { moving: 0, idle: 0, stopped: 0, offline: 0, noData: 0 };
    const reportingBy = new Map<string, number>();
    const positionedBy = new Map<string, number>();
    for (const row of fleetStates) {
      const id = key(row._id.integrationId);
      fleet[row._id.state] += row.count;
      positionedBy.set(id, (positionedBy.get(id) ?? 0) + row.count);
      if (row._id.state !== 'offline') {
        reportingBy.set(id, (reportingBy.get(id) ?? 0) + row.count);
      }
    }
    const vehiclesBy = new Map(vehicleCounts.map((v) => [key(v._id), v.total]));
    let totalVehicles = 0;
    for (const [id, total] of vehiclesBy) {
      totalVehicles += total;
      // Registered vehicles that have never sent a position.
      fleet.noData += Math.max(total - (positionedBy.get(id) ?? 0), 0);
    }
    // Positions can exist for vehicles not (yet) in provider_vehicles.
    const totalPositioned = [...positionedBy.values()].reduce((a, b) => a + b, 0);
    const devices = Math.max(totalVehicles, totalPositioned);

    // ---- run totals ----
    const runs = { success: 0, partial: 0, failed: 0, skipped: 0 };
    const failedBy = new Map<string, number>();
    for (const row of logTotals) {
      runs[row._id.status] = (runs[row._id.status] ?? 0) + row.runs;
      if (row._id.status === 'failed') {
        const id = key(row._id.integrationId);
        failedBy.set(id, (failedBy.get(id) ?? 0) + row.runs);
      }
    }
    const attempted = runs.success + runs.partial + runs.failed;

    // ---- time series (every bucket present, oldest first) ----
    const bucketMap = new Map<number, {
      t: string;
      positions: number;
      success: number;
      partial: number;
      failed: number;
      skipped: number;
    }>();
    for (const row of logBuckets) {
      const t = new Date(row._id.t).getTime();
      const b = bucketMap.get(t) ?? {
        t: new Date(t).toISOString(),
        positions: 0,
        success: 0,
        partial: 0,
        failed: 0,
        skipped: 0,
      };
      b[row._id.status] = (b[row._id.status] ?? 0) + row.runs;
      b.positions += row.inserted;
      bucketMap.set(t, b);
    }
    const series = this.fillBuckets(bucketMap, since, now, range, tz);

    // ---- per-integration health ----
    const lastRunBy = new Map<string, Record<string, unknown>>();
    for (const r of lastRuns) {
      lastRunBy.set(`${key(r._id.integrationId)}:${r._id.jobType}`, {
        status: r.status,
        startedAt: r.startedAt,
        errorMessage: r.errorMessage,
        recordsFetched: r.recordsFetched,
      });
    }
    const health = integrations.map((i) => {
      const id = key(i._id);
      const provider = i.providerId as unknown as { name?: string; code?: string } | null;
      return {
        _id: id,
        name: i.name,
        status: i.status,
        providerName: provider?.name,
        providerCode: provider?.code,
        pollingEnabled: i.polling?.enabled ?? true,
        intervalSeconds: i.polling?.intervalSeconds,
        vehicles: Math.max(vehiclesBy.get(id) ?? 0, positionedBy.get(id) ?? 0),
        reporting: reportingBy.get(id) ?? 0,
        failedRuns: failedBy.get(id) ?? 0,
        lastLocations: lastRunBy.get(`${id}:locations`) ?? null,
        lastVehicles: lastRunBy.get(`${id}:vehicles`) ?? null,
      };
    });

    return {
      range: rangeKey,
      bucket: { unit: range.unit, size: range.binSize },
      timezone: tz,
      generatedAt: now,
      kpis: {
        integrations: integrations.length,
        activeIntegrations: integrations.filter(
          (i) => i.status === IntegrationStatus.ACTIVE,
        ).length,
        devices,
        reporting: fleet.moving + fleet.idle + fleet.stopped,
        moving: fleet.moving,
        positionsIngested: series.reduce((a, b) => a + b.positions, 0),
        runs: attempted + runs.skipped,
        failedRuns: runs.failed,
        successRate: attempted ? (runs.success + runs.partial) / attempted : null,
      },
      fleet,
      runs,
      series,
      integrations: health,
      recentFailures,
    };
  }

  /** Returns one entry per bucket from `since` to `now`, zero-filled. */
  private fillBuckets<T extends { t: string }>(
    found: Map<number, T>,
    since: Date,
    now: Date,
    range: (typeof RANGES)[DashboardRange],
    tz: string,
  ): T[] {
    const stepMs = (range.unit === 'day' ? 24 : 1) * range.binSize * 3600 * 1000;
    const keys = [...found.keys()];
    // $dateTrunc bins start at local midnight; flooring in the same zone
    // lines up with them. The first bucket may be partial.
    const start = this.floorTo(since.getTime(), stepMs, tz);

    const out: T[] = [];
    for (let t = start; t <= now.getTime(); t += stepMs) {
      // Across a DST change a bucket can be an hour off; match the nearest key.
      const near = keys.find((k) => Math.abs(k - t) < 3600_000);
      const hit = found.get(t) ?? (near !== undefined ? found.get(near) : undefined);
      out.push(
        hit ??
          ({
            t: new Date(t).toISOString(),
            positions: 0,
            success: 0,
            partial: 0,
            failed: 0,
            skipped: 0,
          } as unknown as T),
      );
    }
    return out;
  }

  /** Floors a timestamp to a bucket boundary in the given time zone. */
  private floorTo(ms: number, stepMs: number, tz: string) {
    const offset = this.tzOffsetMs(new Date(ms), tz);
    return Math.floor((ms + offset) / stepMs) * stepMs - offset;
  }

  private tzOffsetMs(date: Date, tz: string) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(date);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return asUtc - Math.floor(date.getTime() / 1000) * 1000;
  }

  private validTimezone(tz: string) {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return tz;
    } catch {
      throw new BadRequestException(`Unknown timezone: ${tz}`);
    }
  }
}
