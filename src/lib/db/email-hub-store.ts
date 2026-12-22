import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { D1Database } from "@cloudflare/workers-types";
import { getDataDir } from "./data-dir";
import { getD1 } from "./d1";
import { listBookings, listCustomers } from "./store";
import type {
  EmailAudienceKind,
  EmailCampaign,
  EmailCampaignSend,
  EmailCampaignStatus,
  EmailRecipient,
  EmailSendStatus,
  EmailTemplateId,
} from "../email-hub/types";
import {
  isPlaceholderEmail,
  normalizeEmail,
} from "../email-hub/unsubscribe";

interface LocalEmailHubStore {
  unsubscribed: Record<string, string>;
  campaigns: EmailCampaign[];
  sends: EmailCampaignSend[];
}

function localFile(): string {
  return path.join(getDataDir(), "email-hub.json");
}

let localCache: LocalEmailHubStore | null = null;

async function readLocal(): Promise<LocalEmailHubStore> {
  if (localCache) return localCache;
  try {
    const raw = await fs.readFile(localFile(), "utf-8");
    localCache = JSON.parse(raw) as LocalEmailHubStore;
  } catch {
    localCache = { unsubscribed: {}, campaigns: [], sends: [] };
  }
  localCache.unsubscribed ??= {};
  localCache.campaigns ??= [];
  localCache.sends ??= [];
  return localCache;
}

async function writeLocal(store: LocalEmailHubStore): Promise<void> {
  localCache = store;
  const dataDir = getDataDir();
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(localFile(), JSON.stringify(store, null, 2));
}

let schemaReady = false;

export async function ensureEmailHubSchema(db: D1Database): Promise<void> {
  if (schemaReady) return;
  try {
    await db
      .prepare(`SELECT marketing_unsubscribed_at FROM customers LIMIT 1`)
      .first();
  } catch {
    try {
      await db
        .prepare(
          `ALTER TABLE customers ADD COLUMN marketing_unsubscribed_at TEXT`,
        )
        .run();
    } catch {
      // Table may not exist yet, or the column was added concurrently.
    }
  }

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS email_campaigns (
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
      )`,
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS email_campaign_sends (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL,
        recipient TEXT NOT NULL,
        customer_name TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        error TEXT,
        created_at TEXT NOT NULL,
        sent_at TEXT
      )`,
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS notification_log (
        id TEXT PRIMARY KEY,
        booking_id TEXT,
        reference_code TEXT,
        channel TEXT NOT NULL,
        type TEXT NOT NULL,
        recipient TEXT NOT NULL,
        status TEXT NOT NULL,
        error_message TEXT,
        created_at TEXT NOT NULL
      )`,
    )
    .run();

  await db
    .prepare(
      `CREATE UNIQUE INDEX IF NOT EXISTS email_campaign_sends_recipient_uidx
       ON email_campaign_sends (campaign_id, recipient)`,
    )
    .run();

  schemaReady = true;
}

function mapCampaign(row: Record<string, unknown>): EmailCampaign {
  return {
    id: row.id as string,
    templateId: row.template_id as EmailTemplateId,
    subject: row.subject as string,
    body: row.body as string,
    audience: row.audience as EmailAudienceKind,
    closureDate: (row.closure_date as string) || undefined,
    reason: (row.reason as string) || undefined,
    reopenDate: (row.reopen_date as string) || undefined,
    offer: (row.offer as string) || undefined,
    status: row.status as EmailCampaignStatus,
    totalCount: Number(row.total_count ?? 0),
    sentCount: Number(row.sent_count ?? 0),
    failedCount: Number(row.failed_count ?? 0),
    skippedCount: Number(row.skipped_count ?? 0),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapSend(row: Record<string, unknown>): EmailCampaignSend {
  return {
    id: row.id as string,
    campaignId: row.campaign_id as string,
    recipient: row.recipient as string,
    customerName: (row.customer_name as string) || undefined,
    status: row.status as EmailSendStatus,
    error: (row.error as string) || undefined,
    createdAt: row.created_at as string,
    sentAt: (row.sent_at as string) || undefined,
  };
}

function uniqueRecipients(rows: EmailRecipient[]): EmailRecipient[] {
  const seen = new Set<string>();
  const out: EmailRecipient[] = [];
  for (const row of rows) {
    const email = normalizeEmail(row.email);
    if (!email || isPlaceholderEmail(email) || seen.has(email)) continue;
    seen.add(email);
    out.push({ email, name: row.name.trim() || "Guest" });
  }
  return out;
}

export async function listMarketingRecipients(): Promise<EmailRecipient[]> {
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const { results } = await db
      .prepare(
        `SELECT name, email FROM customers
         WHERE marketing_unsubscribed_at IS NULL
         ORDER BY created_at DESC`,
      )
      .all<{ name: string; email: string }>();
    return uniqueRecipients(
      (results ?? []).map((row) => ({ name: row.name, email: row.email })),
    );
  }

  const local = await readLocal();
  const customers = await listCustomers();
  return uniqueRecipients(
    customers
      .filter((customer) => !local.unsubscribed[normalizeEmail(customer.email)])
      .map((customer) => ({ name: customer.name, email: customer.email })),
  );
}

export async function listClosureRecipients(
  date: string,
): Promise<EmailRecipient[]> {
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const { results } = await db
      .prepare(
        `SELECT customer_name as name, customer_email as email
         FROM bookings
         WHERE booking_date = ?
           AND status IN ('confirmed', 'seated')
         ORDER BY booking_time ASC`,
      )
      .bind(date)
      .all<{ name: string; email: string }>();
    return uniqueRecipients(
      (results ?? []).map((row) => ({ name: row.name, email: row.email })),
    );
  }

  const bookings = await listBookings({ date });
  return uniqueRecipients(
    bookings
      .filter(
        (booking) =>
          booking.status === "confirmed" || booking.status === "seated",
      )
      .map((booking) => ({
        name: booking.customerName,
        email: booking.customerEmail,
      })),
  );
}

export async function unsubscribeMarketingEmail(email: string): Promise<void> {
  const normalized = normalizeEmail(email);
  const now = new Date().toISOString();
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    await db
      .prepare(
        `UPDATE customers
         SET marketing_unsubscribed_at = ?
         WHERE lower(email) = ?`,
      )
      .bind(now, normalized)
      .run();
    return;
  }

  const local = await readLocal();
  local.unsubscribed[normalized] = now;
  await writeLocal(local);
}

export async function isMarketingUnsubscribed(email: string): Promise<boolean> {
  const normalized = normalizeEmail(email);
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const row = await db
      .prepare(
        `SELECT marketing_unsubscribed_at FROM customers
         WHERE lower(email) = ? LIMIT 1`,
      )
      .bind(normalized)
      .first<{ marketing_unsubscribed_at: string | null }>();
    return Boolean(row?.marketing_unsubscribed_at);
  }
  const local = await readLocal();
  return Boolean(local.unsubscribed[normalized]);
}

export async function createCampaign(input: {
  templateId: EmailTemplateId;
  subject: string;
  body: string;
  audience: EmailAudienceKind;
  closureDate?: string;
  reason?: string;
  reopenDate?: string;
  offer?: string;
  recipients: EmailRecipient[];
}): Promise<EmailCampaign> {
  const now = new Date().toISOString();
  const campaign: EmailCampaign = {
    id: randomUUID(),
    templateId: input.templateId,
    subject: input.subject,
    body: input.body,
    audience: input.audience,
    closureDate: input.closureDate,
    reason: input.reason,
    reopenDate: input.reopenDate,
    offer: input.offer,
    status: "sending",
    totalCount: input.recipients.length,
    sentCount: 0,
    failedCount: 0,
    skippedCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  const sends: EmailCampaignSend[] = input.recipients.map((recipient) => ({
    id: randomUUID(),
    campaignId: campaign.id,
    recipient: recipient.email,
    customerName: recipient.name,
    status: "pending",
    createdAt: now,
  }));

  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    await db
      .prepare(
        `INSERT INTO email_campaigns (
          id, template_id, subject, body, audience, closure_date, reason,
          reopen_date, offer, status, total_count, sent_count, failed_count,
          skipped_count, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?)`,
      )
      .bind(
        campaign.id,
        campaign.templateId,
        campaign.subject,
        campaign.body,
        campaign.audience,
        campaign.closureDate ?? null,
        campaign.reason ?? null,
        campaign.reopenDate ?? null,
        campaign.offer ?? null,
        campaign.status,
        campaign.totalCount,
        campaign.createdAt,
        campaign.updatedAt,
      )
      .run();

    const statements = sends.map((send) =>
      db
        .prepare(
          `INSERT INTO email_campaign_sends (
            id, campaign_id, recipient, customer_name, status, created_at
          ) VALUES (?, ?, ?, ?, 'pending', ?)`,
        )
        .bind(
          send.id,
          send.campaignId,
          send.recipient,
          send.customerName ?? null,
          send.createdAt,
        ),
    );
    try {
      for (let index = 0; index < statements.length; index += 40) {
        await db.batch(statements.slice(index, index + 40));
      }
      const inserted = await db
        .prepare(
          `SELECT COUNT(*) as n FROM email_campaign_sends WHERE campaign_id = ?`,
        )
        .bind(campaign.id)
        .first<{ n: number }>();
      if (Number(inserted?.n ?? 0) !== input.recipients.length) {
        throw new Error("Campaign recipients were not fully saved");
      }
    } catch (error) {
      await db
        .prepare(
          `UPDATE email_campaigns
           SET status = 'failed', updated_at = ?
           WHERE id = ?`,
        )
        .bind(new Date().toISOString(), campaign.id)
        .run();
      throw error;
    }
    return campaign;
  }

  const local = await readLocal();
  local.campaigns.unshift(campaign);
  local.sends.push(...sends);
  await writeLocal(local);
  return campaign;
}

export async function getCampaign(
  id: string,
): Promise<EmailCampaign | null> {
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const row = await db
      .prepare(`SELECT * FROM email_campaigns WHERE id = ? LIMIT 1`)
      .bind(id)
      .first<Record<string, unknown>>();
    return row ? mapCampaign(row) : null;
  }
  const local = await readLocal();
  return local.campaigns.find((campaign) => campaign.id === id) ?? null;
}

export async function listCampaigns(limit = 20): Promise<EmailCampaign[]> {
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const { results } = await db
      .prepare(
        `SELECT * FROM email_campaigns ORDER BY created_at DESC LIMIT ?`,
      )
      .bind(limit)
      .all<Record<string, unknown>>();
    return (results ?? []).map(mapCampaign);
  }
  const local = await readLocal();
  return local.campaigns.slice(0, limit);
}

export async function countCampaignSends(campaignId: string): Promise<number> {
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const row = await db
      .prepare(
        `SELECT COUNT(*) as n FROM email_campaign_sends WHERE campaign_id = ?`,
      )
      .bind(campaignId)
      .first<{ n: number }>();
    return Number(row?.n ?? 0);
  }
  const local = await readLocal();
  return local.sends.filter((send) => send.campaignId === campaignId).length;
}

export async function listPendingSends(
  campaignId: string,
  limit: number,
): Promise<EmailCampaignSend[]> {
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const { results } = await db
      .prepare(
        `SELECT * FROM email_campaign_sends
         WHERE campaign_id = ?
           AND (
             status = 'pending'
             OR (status = 'sending' AND (sent_at IS NULL OR sent_at < ?))
           )
         ORDER BY created_at ASC
         LIMIT ?`,
      )
      .bind(campaignId, staleBeforeIso(), limit)
      .all<Record<string, unknown>>();
    return (results ?? []).map(mapSend);
  }
  const local = await readLocal();
  const staleBefore = staleBeforeIso();
  return local.sends
    .filter(
      (send) =>
        send.campaignId === campaignId &&
        (send.status === "pending" ||
          (send.status === "sending" &&
            (!send.sentAt || send.sentAt < staleBefore))),
    )
    .slice(0, limit);
}

function staleBeforeIso(): string {
  return new Date(Date.now() - 5 * 60 * 1000).toISOString();
}

export async function claimSend(sendId: string): Promise<boolean> {
  const now = new Date().toISOString();
  const staleBefore = staleBeforeIso();
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const result = await db
      .prepare(
        `UPDATE email_campaign_sends
         SET status = 'sending', sent_at = ?
         WHERE id = ?
           AND (
             status = 'pending'
             OR (status = 'sending' AND (sent_at IS NULL OR sent_at < ?))
           )`,
      )
      .bind(now, sendId, staleBefore)
      .run();
    return (result.meta?.changes ?? 0) > 0;
  }

  const local = await readLocal();
  const send = local.sends.find((item) => item.id === sendId);
  if (!send) return false;
  const stale =
    send.status === "sending" && (!send.sentAt || send.sentAt < staleBefore);
  if (send.status !== "pending" && !stale) return false;
  send.status = "sending";
  send.sentAt = now;
  await writeLocal(local);
  return true;
}

export async function retryFailedSends(campaignId: string): Promise<number> {
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const result = await db
      .prepare(
        `UPDATE email_campaign_sends
         SET status = 'pending', error = NULL, sent_at = NULL
         WHERE campaign_id = ? AND status = 'failed'`,
      )
      .bind(campaignId)
      .run();
    await db
      .prepare(
        `UPDATE email_campaigns
         SET status = 'sending', updated_at = ?
         WHERE id = ?`,
      )
      .bind(new Date().toISOString(), campaignId)
      .run();
    return result.meta?.changes ?? 0;
  }

  const local = await readLocal();
  let changed = 0;
  for (const send of local.sends) {
    if (send.campaignId === campaignId && send.status === "failed") {
      send.status = "pending";
      send.error = undefined;
      send.sentAt = undefined;
      changed += 1;
    }
  }
  const campaign = local.campaigns.find((item) => item.id === campaignId);
  if (campaign && changed > 0) {
    campaign.status = "sending";
    campaign.updatedAt = new Date().toISOString();
  }
  await writeLocal(local);
  return changed;
}

export async function updateSendResult(
  sendId: string,
  status: EmailSendStatus,
  error?: string,
): Promise<void> {
  const now = new Date().toISOString();
  const db = await getD1();
  if (db) {
    await db
      .prepare(
        `UPDATE email_campaign_sends
         SET status = ?, error = ?, sent_at = ?
         WHERE id = ?`,
      )
      .bind(status, error ?? null, now, sendId)
      .run();
    return;
  }
  const local = await readLocal();
  const send = local.sends.find((item) => item.id === sendId);
  if (!send) return;
  send.status = status;
  send.error = error;
  send.sentAt = now;
  await writeLocal(local);
}

export async function refreshCampaignCounts(
  campaignId: string,
): Promise<EmailCampaign | null> {
  const db = await getD1();
  if (db) {
    await ensureEmailHubSchema(db);
    const counts = await db
      .prepare(
        `SELECT
           SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent_count,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_count,
           SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) as skipped_count,
           SUM(CASE WHEN status IN ('pending', 'sending') THEN 1 ELSE 0 END) as pending_count
         FROM email_campaign_sends
         WHERE campaign_id = ?`,
      )
      .bind(campaignId)
      .first<{
        sent_count: number;
        failed_count: number;
        skipped_count: number;
        pending_count: number;
      }>();

    const pending = Number(counts?.pending_count ?? 0);
    const sent = Number(counts?.sent_count ?? 0);
    const failed = Number(counts?.failed_count ?? 0);
    const skipped = Number(counts?.skipped_count ?? 0);
    let status: EmailCampaignStatus = "sending";
    if (pending === 0) {
      const campaign = await getCampaign(campaignId);
      const expected = campaign?.totalCount ?? sent + failed + skipped;
      const accounted = sent + failed + skipped;
      if (accounted < expected) status = "failed";
      else if (failed > 0 && sent === 0) status = "failed";
      else if (failed > 0) status = "partial";
      else status = "sent";
    }

    await db
      .prepare(
        `UPDATE email_campaigns
         SET sent_count = ?, failed_count = ?, skipped_count = ?,
             status = ?, updated_at = ?
         WHERE id = ?`,
      )
      .bind(sent, failed, skipped, status, new Date().toISOString(), campaignId)
      .run();
    return getCampaign(campaignId);
  }

  const local = await readLocal();
  const campaign = local.campaigns.find((item) => item.id === campaignId);
  if (!campaign) return null;
  const sends = local.sends.filter((send) => send.campaignId === campaignId);
  campaign.sentCount = sends.filter((send) => send.status === "sent").length;
  campaign.failedCount = sends.filter((send) => send.status === "failed").length;
  campaign.skippedCount = sends.filter((send) => send.status === "skipped").length;
  const pending = sends.filter(
    (send) => send.status === "pending" || send.status === "sending",
  ).length;
  if (pending === 0) {
    const accounted =
      campaign.sentCount + campaign.failedCount + campaign.skippedCount;
    if (accounted < campaign.totalCount) {
      campaign.status = "failed";
    } else if (campaign.failedCount > 0 && campaign.sentCount === 0) {
      campaign.status = "failed";
    } else if (campaign.failedCount > 0) {
      campaign.status = "partial";
    } else {
      campaign.status = "sent";
    }
  } else {
    campaign.status = "sending";
  }
  campaign.updatedAt = new Date().toISOString();
  await writeLocal(local);
  return campaign;
}

export async function countAudience(input: {
  audience: EmailAudienceKind;
  closureDate?: string;
}): Promise<{ count: number; sample: EmailRecipient[] }> {
  const recipients =
    input.audience === "closure"
      ? input.closureDate
        ? await listClosureRecipients(input.closureDate)
        : []
      : await listMarketingRecipients();
  return { count: recipients.length, sample: recipients.slice(0, 8) };
}
