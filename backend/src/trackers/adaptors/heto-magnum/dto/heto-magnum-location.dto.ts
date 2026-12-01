/** One item of Heto Magnum's locations response (`data[]`). */
export interface HetoMagnumLocationDto {
  licenseNum: string;
  companyId?: number;
  companyName?: string;
  motorcadeId?: number;
  vehicleId: number;

  latitude: number;
  longitude: number;

  /** km/h */
  speed?: number | null;
  /** Degrees, 0–360. */
  direction?: number | null;
  /** 1 = ignition (ACC) on, 0 = off. */
  accStatus?: number | null;

  mileage?: number | null;
  todayMileage?: number | null;
  oilVolume?: number | null;
  temperature?: number | null;
  vehicleSignal?: number | null;
  communicationSignal?: number | null;
  gnssCount?: number | null;
  vehicleStatus?: number | null;

  /** "YYYY-MM-DD HH:mm:ss", no time zone. */
  positioningTime: string;
}

/** Heto Magnum wraps every answer: { code, message, data }. */
export interface HetoMagnumResponse<T> {
  code: number;
  message?: string;
  data: T;
}
