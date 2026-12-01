import { Logger } from '@nestjs/common';
import { TrackerLocation } from 'src/common/interfaces/tracker-location.interface';
import { TrackerVehicle } from 'src/common/interfaces/tracker-vehicle.interface';
import { HetoMagnumLocationDto } from './dto/heto-magnum-location.dto';
import { HetoMagnumVehicleDto } from './dto/heto-magnum-vehicle.dto';

const logger = new Logger('HetoMagnumMapper');

const TIME_FORMAT = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/;

export class HetoMagnumMapper {
  /**
   * Maps one item, or returns null (and logs why) when it has no usable
   * position, so one bad vehicle doesn't fail the whole run.
   */
  static toTrackerLocation(
    item: HetoMagnumLocationDto,
    timezone = 'UTC',
  ): TrackerLocation | null {
    const id = item.vehicleId ?? item.licenseNum;
    const latitude = Number(item.latitude);
    const longitude = Number(item.longitude);
    const gpsTime = parseLocalTime(item.positioningTime, timezone);

    const problem =
      id === undefined || id === null || String(id) === ''
        ? 'missing vehicleId'
        : !Number.isFinite(latitude) || latitude < -90 || latitude > 90
          ? `invalid latitude ${item.latitude}`
          : !Number.isFinite(longitude) || longitude < -180 || longitude > 180
            ? `invalid longitude ${item.longitude}`
            : latitude === 0 && longitude === 0
              ? 'no GPS fix (0,0)'
              : !gpsTime
                ? `invalid positioningTime "${item.positioningTime}"`
                : null;

    if (problem) {
      logger.warn(
        `Skipping vehicle ${id ?? '?'} (${item.licenseNum ?? '-'}): ${problem}`,
      );
      return null;
    }

    return {
      externalVehicleId: String(id),
      latitude,
      longitude,
      speed: toNumber(item.speed),
      heading: toNumber(item.direction),
      ignition:
        item.accStatus === undefined || item.accStatus === null
          ? null
          : Number(item.accStatus) === 1,
      gpsTime: gpsTime!,
      receivedAt: new Date(),
    };
  }

  static toTrackerLocations(
    items: HetoMagnumLocationDto[],
    timezone?: string,
  ): TrackerLocation[] {
    return items
      .map((item) => this.toTrackerLocation(item, timezone))
      .filter((l): l is TrackerLocation => l !== null);
  }
}

export class HetoMagnumVehicleMapper {
  static toTrackerVehicle(item: HetoMagnumVehicleDto): TrackerVehicle {
    return {
      externalVehicleId: String(item.vehicleId),
      licenseNum: item.licenseNum ?? null,
      imei: item.deviceNum ?? null,
      name: item.licenseNum ?? null,
      isActive: item.status === undefined ? null : item.status === 1,
      rawPayload: item,
    };
  }

  static toTrackerVehicles(items: HetoMagnumVehicleDto[]): TrackerVehicle[] {
    return items
      .filter((item) => item?.vehicleId !== undefined && item?.vehicleId !== null)
      .map((item) => this.toTrackerVehicle(item));
  }
}

function toNumber(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * "2025-12-31 00:00:13" carries no zone; it is read in the integration's
 * timezone (IANA name, e.g. "Asia/Shanghai").
 */
function parseLocalTime(value: string, timezone: string): Date | null {
  const m = TIME_FORMAT.exec(String(value ?? '').trim());
  if (!m) {
    const fallback = new Date(value);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
  const [, y, mo, d, h, mi, s] = m.map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi, s);

  try {
    // Offset of `timezone` at that moment; second pass settles DST edges.
    let ts = asUtc - offsetMs(asUtc, timezone);
    ts = asUtc - offsetMs(ts, timezone);
    return new Date(ts);
  } catch {
    logger.warn(`Unknown timezone "${timezone}", reading time as UTC`);
    return new Date(asUtc);
  }
}

/** Date -> "YYYY-MM-DD HH:mm:ss" in the integration's timezone (Heto Magnum's format). */
export function formatLocalTime(date: Date, timezone = 'UTC'): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(date);
  } catch {
    return formatLocalTime(date, 'UTC');
  }
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

function offsetMs(ts: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ts));
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return local - Math.floor(ts / 1000) * 1000;
}
