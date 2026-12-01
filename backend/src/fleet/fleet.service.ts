import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, PipelineStage, Types } from 'mongoose';

import { ProviderVehicle } from '../database/schemas/provider-vehicle.schema';
import { LatestVehiclePosition } from '../database/schemas/latest-vehicle-position.schema';
import { VehiclePosition } from '../database/schemas/vehicle-position.schema';
import { IntegrationLog } from '../database/schemas/integration-log.schema';

/** A vehicle whose last fix is older than this is shown as offline. */
const OFFLINE_AFTER_MS = 60 * 60 * 1000;
const MAX_TRACK_POINTS = 5000;
const LOG_STATUSES = ['success', 'failed', 'partial', 'skipped'];
const JOB_TYPES = ['locations', 'vehicles'];

/** Joins integration and provider names onto rows with integrationId/providerId. */
const NAME_LOOKUPS: PipelineStage[] = [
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
    $lookup: {
      from: 'tracker_providers',
      localField: 'providerId',
      foreignField: '_id',
      pipeline: [{ $project: { name: 1, code: 1 } }],
      as: 'provider',
    },
  },
  {
    $addFields: {
      integrationName: { $first: '$integration.name' },
      providerName: { $first: '$provider.name' },
      providerCode: { $first: '$provider.code' },
    },
  },
  { $project: { integration: 0, provider: 0 } },
];

/** $lookup that matches a row in another collection on integrationId + externalVehicleId. */
function sameVehicleLookup(
  from: string,
  project: Record<string, 1>,
  as: string,
): PipelineStage {
  return {
    $lookup: {
      from,
      let: { i: '$integrationId', v: '$externalVehicleId' },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [
                { $eq: ['$integrationId', '$$i'] },
                { $eq: ['$externalVehicleId', '$$v'] },
              ],
            },
          },
        },
        { $project: project },
      ],
      as,
    },
  };
}

type PositionLike = { gpsTime?: Date; speed?: number; ignition?: boolean };

@Injectable()
export class FleetService {
  constructor(
    @InjectModel(ProviderVehicle.name)
    private readonly vehicleModel: Model<ProviderVehicle>,
    @InjectModel(LatestVehiclePosition.name)
    private readonly latestModel: Model<LatestVehiclePosition>,
    @InjectModel(VehiclePosition.name)
    private readonly positionModel: Model<VehiclePosition>,
    @InjectModel(IntegrationLog.name)
    private readonly logModel: Model<IntegrationLog>,
  ) {}

  // ---- LIVE MAP ------------------------------------------------------------

  async livePositions(integrationId?: string) {
    const match: Record<string, unknown> = {};
    if (integrationId) match.integrationId = this.objectId(integrationId);

    const rows = await this.latestModel.aggregate([
      { $match: match },
      sameVehicleLookup('provider_vehicles', { licenseNum: 1, imei: 1 }, 'vehicle'),
      {
        $addFields: {
          licenseNum: { $first: '$vehicle.licenseNum' },
          imei: { $first: '$vehicle.imei' },
        },
      },
      { $project: { vehicle: 0, __v: 0 } },
      ...NAME_LOOKUPS,
    ]);

    return rows.map((r) => ({ ...r, state: this.stateOf(r) }));
  }

  // ---- DEVICES -------------------------------------------------------------

  async vehicles(integrationId?: string, search?: string) {
    const match: Record<string, unknown> = {};
    if (integrationId) match.integrationId = this.objectId(integrationId);
    if (search?.trim()) {
      const re = new RegExp(this.escapeRegex(search.trim()), 'i');
      match.$or = [{ licenseNum: re }, { externalVehicleId: re }, { imei: re }];
    }

    const rows = await this.vehicleModel.aggregate([
      { $match: match },
      sameVehicleLookup(
        'latest_vehicle_positions',
        {
          latitude: 1,
          longitude: 1,
          speed: 1,
          heading: 1,
          ignition: 1,
          gpsTime: 1,
          receivedAt: 1,
        },
        'position',
      ),
      { $addFields: { lastPosition: { $first: '$position' } } },
      { $project: { position: 0, __v: 0 } },
      ...NAME_LOOKUPS,
      { $sort: { licenseNum: 1 } },
    ]);

    return rows.map((r) => ({
      ...r,
      state: r.lastPosition ? this.stateOf(r.lastPosition) : 'no-data',
    }));
  }

  async track(
    integrationId: string,
    externalVehicleId: string,
    from?: string,
    to?: string,
    limit?: string,
  ) {
    const gpsTime: Record<string, Date> = {};
    if (from) gpsTime.$gte = this.date(from, 'from');
    if (to) gpsTime.$lte = this.date(to, 'to');
    if (!from && !to) gpsTime.$gte = new Date(Date.now() - 24 * 3600 * 1000);

    const max = Math.min(Math.max(Number(limit) || 1000, 1), MAX_TRACK_POINTS);

    return this.positionModel
      .find({
        integrationId: this.objectId(integrationId),
        externalVehicleId,
        gpsTime,
      })
      .select('latitude longitude speed heading ignition gpsTime -_id')
      .sort({ gpsTime: 1 })
      .limit(max)
      .lean()
      .exec();
  }

  // ---- SYNC LOGS -----------------------------------------------------------

  async logs(q: {
    integrationId?: string;
    jobType?: string;
    status?: string;
    page?: string;
    limit?: string;
  }) {
    const match: Record<string, unknown> = {};
    if (q.integrationId) match.integrationId = this.objectId(q.integrationId);
    if (q.jobType) {
      if (!JOB_TYPES.includes(q.jobType)) {
        throw new BadRequestException('Invalid jobType');
      }
      match.jobType = q.jobType;
    }
    if (q.status) {
      if (!LOG_STATUSES.includes(q.status)) {
        throw new BadRequestException('Invalid status');
      }
      match.status = q.status;
    }

    const limit = Math.min(Math.max(Number(q.limit) || 25, 1), 200);
    const page = Math.max(Number(q.page) || 1, 1);

    const [items, total] = await Promise.all([
      this.logModel.aggregate([
        { $match: match },
        { $sort: { startedAt: -1 } },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        { $project: { __v: 0 } },
        ...NAME_LOOKUPS,
      ]),
      this.logModel.countDocuments(match),
    ]);

    return { items, total, page, limit };
  }

  async logSummary() {
    const since = new Date(Date.now() - 24 * 3600 * 1000);

    const [counts, latest] = await Promise.all([
      this.logModel.aggregate<{ _id: string; count: number }>([
        { $match: { startedAt: { $gte: since } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      this.logModel.aggregate([
        { $sort: { startedAt: -1 } },
        {
          $group: {
            _id: { integrationId: '$integrationId', jobType: '$jobType' },
            log: { $first: '$$ROOT' },
          },
        },
        { $replaceRoot: { newRoot: '$log' } },
        { $project: { __v: 0 } },
        ...NAME_LOOKUPS,
        { $sort: { integrationName: 1, jobType: 1 } },
      ]),
    ]);

    const last24h: Record<string, number> = Object.fromEntries(
      LOG_STATUSES.map((s) => [s, 0]),
    );
    for (const c of counts) last24h[c._id] = c.count;

    return { last24h, latest };
  }

  // ---- HELPERS -------------------------------------------------------------

  private stateOf(p: PositionLike) {
    if (
      !p.gpsTime ||
      Date.now() - new Date(p.gpsTime).getTime() > OFFLINE_AFTER_MS
    ) {
      return 'offline';
    }
    if ((p.speed ?? 0) > 0) return 'moving';
    return p.ignition ? 'idle' : 'stopped';
  }

  private objectId(id: string) {
    if (!isValidObjectId(id)) throw new BadRequestException(`Invalid id: ${id}`);
    return new Types.ObjectId(id);
  }

  private date(value: string, name: string) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException(`Invalid ${name} date`);
    }
    return d;
  }

  private escapeRegex(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
