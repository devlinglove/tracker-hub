export interface EDriveLocationDto {

  vehicle_id: string;

  lat: number;
  lng: number;

  speed?: number;

  heading?: number;

  ignition?: boolean;

  time: string;
}