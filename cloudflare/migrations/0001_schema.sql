-- Ruang OSIM: generic, indexed record store + authentication state.
-- Business rows remain JSON documents to preserve the existing frontend schema.
CREATE TABLE IF NOT EXISTS osim_records (
  entity TEXT NOT NULL,
  record_id TEXT NOT NULL,
  data_json TEXT NOT NULL CHECK (json_valid(data_json)),
  search_text TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (entity, record_id)
);

CREATE INDEX IF NOT EXISTS idx_osim_records_entity_updated
  ON osim_records(entity, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_osim_users_username
  ON osim_records(json_extract(data_json, '$.username'))
  WHERE entity = 'Users' AND json_extract(data_json, '$.username') IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_osim_records_user_role
  ON osim_records(json_extract(data_json, '$.role_id'))
  WHERE entity IN ('Users', 'Permissions');

CREATE TABLE IF NOT EXISTS osim_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_osim_sessions_user ON osim_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_osim_sessions_expiry ON osim_sessions(expires_at);

CREATE TABLE IF NOT EXISTS osim_login_attempts (
  attempt_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL,
  lock_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_osim_login_attempts_lock ON osim_login_attempts(lock_until);

CREATE TABLE IF NOT EXISTS osim_system_state (
  state_key TEXT PRIMARY KEY,
  state_value TEXT NOT NULL
);
