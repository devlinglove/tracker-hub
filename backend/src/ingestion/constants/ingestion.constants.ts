export const INGESTION_QUEUE = 'tracker-ingestion';

export const INGESTION_JOB = {
  SYNC_INTEGRATION: 'sync-integration',
  SYNC_VEHICLES: 'sync-vehicles',
};

export const INGESTION_DEFAULTS = {
  INTERVAL_SECONDS: 300,
  SCHEDULER_INTERVAL_SECONDS: 180,
  CONCURRENCY: 5,
  LOCK_DURATION_MS: 120000,
  MAX_ATTEMPTS: 3,
  BACKOFF_DELAY_MS: 5000,
};