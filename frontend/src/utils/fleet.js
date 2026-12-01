// Shared labels and formatters for the Live Map, Devices and Sync Logs pages.

/** Vehicle states computed by the backend (FleetService.stateOf). */
export const VEHICLE_STATES = {
  moving: { label: 'Moving', color: '#1FA463', chip: 'success' },
  idle: { label: 'Idle', color: '#D97706', chip: 'warning' },
  stopped: { label: 'Stopped', color: '#2563EB', chip: 'info' },
  offline: { label: 'Offline', color: '#6B7280', chip: 'default' },
  'no-data': { label: 'No data', color: '#9CA3AF', chip: 'default' },
};

export const stateOf = (key) => VEHICLE_STATES[key] || VEHICLE_STATES.offline;

/** integration_logs.status values. */
export const LOG_STATUSES = {
  success: { label: 'Success', chip: 'success' },
  partial: { label: 'Partial', chip: 'warning' },
  failed: { label: 'Failed', chip: 'error' },
  skipped: { label: 'Skipped', chip: 'default' },
};

export const JOB_TYPES = {
  locations: 'Locations',
  vehicles: 'Vehicles',
};

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
export const formatDateTime = (v) => (v ? dateTime.format(new Date(v)) : '—');

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
export function timeAgo(v) {
  if (!v) return '—';
  const secs = Math.round((new Date(v).getTime() - Date.now()) / 1000);
  const abs = Math.abs(secs);
  if (abs < 60) return rtf.format(secs, 'second');
  if (abs < 3600) return rtf.format(Math.round(secs / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(secs / 3600), 'hour');
  return rtf.format(Math.round(secs / 86400), 'day');
}

export function formatDuration(ms) {
  if (ms == null) return '—';
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
}

export const vehicleLabel = (v) => v.licenseNum || v.externalVehicleId;

export const coords = (lat, lng) =>
  lat == null || lng == null ? '—' : `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
