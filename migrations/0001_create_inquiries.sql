CREATE TABLE inquiries (
  request_number TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  total TEXT NOT NULL,
  discount_code TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_progress', 'waiting_customer', 'design_sent', 'completed', 'cancelled')),
  admin_notes TEXT NOT NULL DEFAULT '',
  email_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (email_status IN ('pending', 'sent', 'failed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX inquiries_created_at_idx ON inquiries (created_at DESC);
CREATE INDEX inquiries_email_idx ON inquiries (email);
