import { BadGatewayException } from '@nestjs/common';
import { TrackerLocation } from 'src/common/interfaces/tracker-location.interface';
import { EDriveLocationDto } from './dto/e-drive-location.dto';
import { EDriveVehicleGroupDto } from './dto/e-drive-vehicle.dto';
import { TrackerVehicle } from 'src/common/interfaces/tracker-vehicle.interface';


export class EDriveMapper {

  static toTrackerLocation(
    item: EDriveLocationDto,
  ): TrackerLocation {

    const latitude = Number(item.lat);
    const longitude = Number(item.lng);
    const gpsTime = new Date(item.recDateTime);

    if (
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      throw new BadGatewayException(
        'eDrive returned invalid latitude',
      );
    }

    if (
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      throw new BadGatewayException(
        'eDrive returned invalid longitude',
      );
    }

    if (Number.isNaN(gpsTime.getTime())) {
      throw new BadGatewayException(
        'eDrive returned invalid GPS timestamp',
      );
    }

    return {

      externalVehicleId: String(item.vehRegNo),

      latitude,
      longitude,

      speed: item.speed ?? null,

      heading: item.heading ?? null,

      ignition: item.ignition ?? (item.accStatus ? /on|1/i.test(item.accStatus) : null),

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

export class EDriveVehicleMapper {
  /** externalVehicleId = vehRegNo, to match the locations mapper and URL. */
  static toTrackerVehicle(item: EDriveVehicleGroupDto): TrackerVehicle {
    const regNo = String(item.vehRegNo).trim();
    return {
      externalVehicleId: regNo,
      licenseNum: regNo,
      imei: null,
      name: regNo,
      isActive: null,
      rawPayload: item,
    };
  }

  /** Skips group-only rows (no vehRegNo) and duplicates of the same vehicle. */
  static toTrackerVehicles(items: EDriveVehicleGroupDto[]): TrackerVehicle[] {
    const seen = new Set<string>();
    const vehicles: TrackerVehicle[] = [];
    for (const item of items) {
      const regNo = item?.vehRegNo ? String(item.vehRegNo).trim() : '';
      if (!regNo || seen.has(regNo)) continue;
      seen.add(regNo);
      vehicles.push(this.toTrackerVehicle(item));
    }
    return vehicles;
  }
}
