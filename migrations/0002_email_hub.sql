-- Restaurant email hub: campaigns, per-recipient sends, unsubscribe, notification log

ALTER TABLE customers ADD COLUMN marketing_unsubscribed_at TEXT;

CREATE TABLE IF NOT EXISTS email_campaigns (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  audience TEXT NOT NULL,
  closure_date TEXT,
  reason TEXT,
  reopen_date TEXT,
  offer TEXT,
  status TEXT NOT NULL DEFAULT 'sending',
  total_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_campaign_sends (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  recipient TEXT NOT NULL,
  customer_name TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT,
  created_at TEXT NOT NULL,
  sent_at TEXT
);

CREATE INDEX IF NOT EXISTS email_campaign_sends_campaign_idx
  ON email_campaign_sends (campaign_id, status);
CREATE INDEX IF NOT EXISTS email_campaigns_created_idx
  ON email_campaigns (created_at DESC);
CREATE INDEX IF NOT EXISTS customers_unsubscribed_idx
  ON customers (marketing_unsubscribed_at);

CREATE TABLE IF NOT EXISTS notification_log (
  id TEXT PRIMARY KEY,
  booking_id TEXT,
  reference_code TEXT,
  channel TEXT NOT NULL,
  type TEXT NOT NULL,
  recipient TEXT NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS notification_log_created_idx
  ON notification_log (created_at DESC);
