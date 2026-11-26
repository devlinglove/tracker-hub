import { BadGatewayException } from '@nestjs/common';
import { TrackerLocation } from 'src/common/interfaces/tracker-location.interface';
import { EDriveLocationDto } from './dto/e-drive-location.dto';


export class EDriveMapper {

  static toTrackerLocation(
    item: EDriveLocationDto,
  ): TrackerLocation {

    const latitude = Number(item.lat);
    const longitude = Number(item.lng);
    const gpsTime = new Date(item.time);

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      throw new BadGatewayException(
        'Company A returned invalid latitude',
      );
    }

    if (
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new BadGatewayException(
        'Company A returned invalid longitude',
      );
    }

    if (Number.isNaN(gpsTime.getTime())) {
      throw new BadGatewayException(
        'Company A returned invalid GPS timestamp',
      );
    }

    return {

      externalVehicleId: String(item.vehicle_id),

      latitude,
      longitude,

      speed: item.speed ?? null,

      heading: item.heading ?? null,

      ignition: item.ignition ?? null,

      gpsTime,

      receivedAt: new Date(),

      //rawPayload: item,
    };
  }

  static toTrackerLocations(
    items: EDriveLocationDto[],
  ): TrackerLocation[] {

    return items.map((item) =>
      this.toTrackerLocation(item),
    );
  }
}