export interface TrackerLocation {
  externalVehicleId: string;

  latitude: number;
  longitude: number;

  speed: number | null;
  heading: number | null;

  ignition: boolean | null;

  gpsTime: Date;
  receivedAt: Date;

}