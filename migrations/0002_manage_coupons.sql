CREATE TABLE coupons (
  code TEXT PRIMARY KEY,
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 1 AND 100),
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses >= 1),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO coupons (code, discount_percent, max_uses, used_count, enabled, created_at, updated_at)
VALUES
  ('TONI10', 10, NULL, 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ONETIMEUSE', 67, 1, 0, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
