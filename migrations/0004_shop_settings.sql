CREATE TABLE IF NOT EXISTS shop_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT OR IGNORE INTO shop_settings (key, value, updated_at) VALUES
  ('price_semi', '200', CURRENT_TIMESTAMP),
  ('price_full', '320', CURRENT_TIMESTAMP),
  ('price_extra_fender', '19', CURRENT_TIMESTAMP),
  ('price_extra_swing', '22', CURRENT_TIMESTAMP),
  ('price_extra_shroud', '35', CURRENT_TIMESTAMP),
  ('price_extra_headlights', '20', CURRENT_TIMESTAMP),
  ('price_express', '15', CURRENT_TIMESTAMP),
  ('price_luxury', '75', CURRENT_TIMESTAMP);
