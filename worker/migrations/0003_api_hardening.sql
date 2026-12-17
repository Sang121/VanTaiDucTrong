-- Adds only rate-limit state; existing operational records are not changed or removed.
CREATE TABLE IF NOT EXISTS public_rate_limits (
  identity_hash TEXT PRIMARY KEY,
  request_count INTEGER NOT NULL DEFAULT 0,
  window_started_at INTEGER NOT NULL
);
