import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { VehiclePosition } from '../../database/schemas/vehicle-position.schema';

import { LatestVehiclePosition } from '../../database/schemas/latest-vehicle-position.schema';
import { TrackerLocation } from 'src/common/interfaces/tracker-location.interface';


@Injectable()
export class LocationPersistenceService {

  constructor(
    @InjectModel(VehiclePosition.name)
    private readonly positionModel: Model<VehiclePosition>,

    @InjectModel(LatestVehiclePosition.name)
    private readonly latestPositionModel: Model<LatestVehiclePosition>,
  ) {}

  async saveLocations(
    integrationId: string,
    providerId: string,
    locations: TrackerLocation[],
  ) {

    if (!locations.length) {
      return {
        received: 0,
        saved: 0,
      };
    }

    const validLocations = locations.filter((location) => {

      return (
        location.externalVehicleId &&
        Number.isFinite(location.latitude) &&
        Number.isFinite(location.longitude) &&
        location.latitude >= -90 &&
        location.latitude <= 90 &&
        location.longitude >= -180 &&
        location.longitude <= 180 &&
        location.gpsTime instanceof Date &&
        !Number.isNaN(location.gpsTime.getTime())
      );
    });

    if (!validLocations.length) {
      return {
        received: locations.length,
        saved: 0,
      };
    }

    const integrationObjectId =
      new Types.ObjectId(integrationId);

    const providerObjectId =
      new Types.ObjectId(providerId);

    // 1. Save historical positions
    const historyOperations = validLocations.map((location) => ({
      updateOne: {
        filter: {
          integrationId: integrationObjectId,
          externalVehicleId: location.externalVehicleId,
          gpsTime: location.gpsTime,
        },
        update: {
          $setOnInsert: {
            integrationId: integrationObjectId,
            providerId: providerObjectId,
            ...location,
          },
        },
        upsert: true,
      },
    }));

    const historyResult = await this.positionModel.bulkWrite(
      historyOperations,
      { ordered: false },
    );

    // 2. Update latest vehicle positions, using only the newest point per
    // vehicle (history batches hold many points per vehicle).
    const newestByVehicle = new Map<string, TrackerLocation>();
    for (const location of validLocations) {
      const current = newestByVehicle.get(location.externalVehicleId);
      if (!current || location.gpsTime > current.gpsTime) {
        newestByVehicle.set(location.externalVehicleId, location);
      }
    }

    const latestOperations = [...newestByVehicle.values()].map((location) => ({
      updateOne: {
        filter: {
          integrationId: integrationObjectId,
          externalVehicleId: location.externalVehicleId,

          $or: [
            { gpsTime: { $lt: location.gpsTime } },
            { gpsTime: { $exists: false } },
          ],
        },
        update: {
          $set: {
            integrationId: integrationObjectId,
            providerId: providerObjectId,
            externalVehicleId: location.externalVehicleId,
            latitude: location.latitude,
            longitude: location.longitude,
            speed: location.speed,
            heading: location.heading,
            ignition: location.ignition,
            gpsTime: location.gpsTime,
            receivedAt: location.receivedAt,
          },
        },
        upsert: true,
      },
    }));

    try {
      await this.latestPositionModel.bulkWrite(latestOperations, {
        ordered: false,
      });
    } catch (error) {
      // E11000: the stored latest position is already newer, so the filter
      // did not match and the upsert hit the unique index. Expected; ignore.
      const writeErrors =
        (error as { writeErrors?: { code?: number }[] }).writeErrors ?? [];
      const onlyDuplicates =
        writeErrors.length > 0 && writeErrors.every((e) => e.code === 11000);
      if (!onlyDuplicates && (error as { code?: number }).code !== 11000) {
        throw error;
      }
    }

    return {
      received: locations.length,
      valid: validLocations.length,
      saved: validLocations.length,
      // New history points (duplicates of already-stored points are not counted).
      inserted: historyResult.upsertedCount,
    };
  }
}