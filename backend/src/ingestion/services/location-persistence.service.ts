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

    await this.positionModel.bulkWrite(
      historyOperations,
      { ordered: false },
    );

    // 2. Update latest vehicle positions
    const latestOperations = validLocations.map((location) => ({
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

    await this.latestPositionModel.bulkWrite(
      latestOperations,
      { ordered: false },
    );

    return {
      received: locations.length,
      valid: validLocations.length,
      saved: validLocations.length,
    };
  }
}