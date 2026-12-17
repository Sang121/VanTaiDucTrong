CREATE TABLE IF NOT EXISTS company_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  short_name TEXT NOT NULL DEFAULT '',
  slogan TEXT NOT NULL DEFAULT '',
  service_area TEXT NOT NULL DEFAULT '',
  hotline TEXT NOT NULL,
  phone_secondary TEXT NOT NULL DEFAULT '',
  zalo TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  working_hours TEXT NOT NULL DEFAULT '',
  tax_code TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
