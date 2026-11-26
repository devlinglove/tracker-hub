export interface TrackerVehicle {
  externalVehicleId: string;

  licenseNum: string | null;

  imei: string | null;

  name: string | null;

  isActive: boolean | null;

  rawPayload?: unknown;
}