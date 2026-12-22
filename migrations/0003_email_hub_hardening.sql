CREATE UNIQUE INDEX IF NOT EXISTS email_campaign_sends_recipient_uidx
  ON email_campaign_sends (campaign_id, recipient);
