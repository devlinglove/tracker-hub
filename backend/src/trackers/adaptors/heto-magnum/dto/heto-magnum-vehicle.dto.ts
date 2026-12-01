/** One item of Heto Magnum's vehicles response (`data[]`). */
export interface HetoMagnumVehicleDto {
  vehicleId: number;
  licenseNum: string;
  licenseColor?: number;
  motorcadeName?: string;
  companyName?: string;
  /** Tracker device number. */
  deviceNum?: string;
  simNum?: string;
  driverName?: string;
  /** 1 = active. */
  status?: number;
  /** 1 = online. */
  onlineStatus?: number;
  installDate?: string;
}
