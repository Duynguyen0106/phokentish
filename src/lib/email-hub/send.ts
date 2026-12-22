import {
  isEmailConfigured,
  shouldSkipGuestEmail,
} from "../notifications/config";
import { sendTransactionalEmail } from "../notifications/mailer";
import { logNotification } from "../db/notification-log-store";
import {
  claimSend,
  countAudience,
  countCampaignSends,
  createCampaign,
  getCampaign,
  isMarketingUnsubscribed,
  listClosureRecipients,
  listMarketingRecipients,
  listPendingSends,
  refreshCampaignCounts,
  retryFailedSends,
  updateSendResult,
} from "../db/email-hub-store";
import { renderCampaignEmail } from "./render";
import { getEmailTemplate, isEmailTemplateId } from "./templates";
import type {
  EmailAudienceKind,
  EmailCampaign,
  EmailTemplateFields,
  EmailTemplateId,
} from "./types";
import { unsubscribeApiUrl } from "./unsubscribe";
import { isIsoDate, requireCampaignCopy } from "./validate";

export const EMAIL_HUB_BATCH_SIZE = 8;

export interface CampaignDraft {
  templateId: string;
  subject: string;
  body: string;
  audience: EmailAudienceKind;
  closureDate?: string;
  reason?: string;
  reopenDate?: string;
  offer?: string;
}

function fieldsFromDraft(
  draft: CampaignDraft,
  customerName?: string,
): EmailTemplateFields {
  return {
    customerName,
    closureDate: draft.closureDate,
    reason: draft.reason,
    reopenDate: draft.reopenDate,
    offer: draft.offer,
  };
}

export function previewCampaignEmail(
  draft: CampaignDraft,
  recipientEmail = "guest@example.com",
  customerName = "Alex",
) {
  return renderCampaignEmail({
    subject: draft.subject,
    body: draft.body,
    audience: draft.audience,
    recipientEmail,
    fields: fieldsFromDraft(draft, customerName),
  });
}

export async function resolveAudience(draft: CampaignDraft) {
  if (draft.audience === "closure") {
    if (!draft.closureDate || !isIsoDate(draft.closureDate)) {
      return { count: 0, sample: [], recipients: [] };
    }
    const recipients = await listClosureRecipients(draft.closureDate);
    return {
      count: recipients.length,
      sample: recipients.slice(0, 8),
      recipients,
    };
  }
  const recipients = await listMarketingRecipients();
  return {
    count: recipients.length,
    sample: recipients.slice(0, 8),
    recipients,
  };
}

function marketingHeaders(email: string): Record<string, string> {
  const url = unsubscribeApiUrl(email);
  return {
    "List-Unsubscribe": `<${url}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

export async function sendTestCampaignEmail(
  draft: CampaignDraft,
  to: string,
): Promise<{ ok: boolean; error?: string }> {
  const copyError = requireCampaignCopy(draft.subject, draft.body);
  if (copyError) return { ok: false, error: copyError };
  if (draft.templateId === "holiday-hours" && !draft.reason?.trim()) {
    return { ok: false, error: "Add the holiday hours before sending" };
  }
  if (
    (draft.templateId === "special-offer" ||
      draft.templateId === "seasonal-menu") &&
    !draft.offer?.trim()
  ) {
    return { ok: false, error: "Add the offer or seasonal note before sending" };
  }
  if (!isEmailConfigured()) {
    return {
      ok: false,
      error: "No email provider configured (Resend or SMTP).",
    };
  }

  const rendered = previewCampaignEmail(draft, to, "Alex");
  const result = await sendTransactionalEmail({
    to,
    subject: `[Test] ${rendered.subject}`,
    html: rendered.html,
    text: rendered.text,
    headers:
      draft.audience === "marketing" ? marketingHeaders(to) : undefined,
  });

  await logNotification({
    channel: "email",
    type: draft.audience === "closure" ? "closure" : "marketing",
    recipient: to,
    status: result.ok ? "sent" : "failed",
    error: result.ok ? undefined : result.error,
  });

  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export async function startCampaign(
  draft: CampaignDraft,
): Promise<{ campaign: EmailCampaign; remaining: number }> {
  if (!isEmailTemplateId(draft.templateId)) {
    throw new Error("Unknown template");
  }
  const copyError = requireCampaignCopy(draft.subject, draft.body);
  if (copyError) throw new Error(copyError);
  if (draft.templateId === "holiday-hours" && !draft.reason?.trim()) {
    throw new Error("Add the holiday hours before sending");
  }
  if (
    (draft.templateId === "special-offer" ||
      draft.templateId === "seasonal-menu") &&
    !draft.offer?.trim()
  ) {
    throw new Error("Add the offer or seasonal note before sending");
  }
  if (draft.audience === "closure") {
    if (!draft.closureDate || !isIsoDate(draft.closureDate)) {
      throw new Error("Choose a closure date");
    }
  }
  if (draft.reopenDate && !isIsoDate(draft.reopenDate)) {
    throw new Error("Reopening date must be YYYY-MM-DD");
  }
  if (!isEmailConfigured()) {
    throw new Error("No email provider configured (Resend or SMTP).");
  }
  if (shouldSkipGuestEmail()) {
    throw new Error(
      "Guest emails are blocked until a verified sending domain is set.",
    );
  }

  const { recipients } = await resolveAudience(draft);
  if (recipients.length === 0) {
    throw new Error("No recipients match this audience");
  }

  const campaign = await createCampaign({
    templateId: draft.templateId as EmailTemplateId,
    subject: draft.subject,
    body: draft.body,
    audience: draft.audience,
    closureDate: draft.closureDate,
    reason: draft.reason,
    reopenDate: draft.reopenDate,
    offer: draft.offer,
    recipients,
  });

  return continueCampaign(campaign.id);
}

async function deliverClaimedSend(
  campaign: EmailCampaign,
  send: { id: string; recipient: string; customerName?: string },
): Promise<void> {
  const skipGuests = shouldSkipGuestEmail();

  if (skipGuests) {
    await updateSendResult(
      send.id,
      "skipped",
      "Guest emails are blocked on the Resend test domain.",
    );
    await logNotification({
      channel: "email",
      type: campaign.audience === "closure" ? "closure" : "marketing",
      recipient: send.recipient,
      status: "skipped",
      error: "Guest emails are blocked on the Resend test domain.",
    });
    return;
  }

  if (
    campaign.audience === "marketing" &&
    (await isMarketingUnsubscribed(send.recipient))
  ) {
    await updateSendResult(send.id, "skipped", "Unsubscribed from marketing.");
    await logNotification({
      channel: "email",
      type: "marketing",
      recipient: send.recipient,
      status: "skipped",
      error: "Unsubscribed from marketing.",
    });
    return;
  }

  const rendered = renderCampaignEmail({
    subject: campaign.subject,
    body: campaign.body,
    audience: campaign.audience,
    recipientEmail: send.recipient,
    fields: {
      customerName: send.customerName,
      closureDate: campaign.closureDate,
      reason: campaign.reason,
      reopenDate: campaign.reopenDate,
      offer: campaign.offer,
    },
  });

  const result = await sendTransactionalEmail({
    to: send.recipient,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    headers:
      campaign.audience === "marketing"
        ? marketingHeaders(send.recipient)
        : undefined,
  });

  await updateSendResult(
    send.id,
    result.ok ? "sent" : "failed",
    result.ok ? undefined : result.error,
  );
  await logNotification({
    channel: "email",
    type: campaign.audience === "closure" ? "closure" : "marketing",
    recipient: send.recipient,
    status: result.ok ? "sent" : "failed",
    error: result.ok ? undefined : result.error,
  });
}

export async function continueCampaign(
  campaignId: string,
): Promise<{ campaign: EmailCampaign; remaining: number }> {
  const campaign = await getCampaign(campaignId);
  if (!campaign) throw new Error("Campaign not found");
  if (!isEmailConfigured()) {
    throw new Error("No email provider configured (Resend or SMTP).");
  }
  if (shouldSkipGuestEmail()) {
    throw new Error(
      "Guest emails are blocked until a verified sending domain is set.",
    );
  }

  const pending = await listPendingSends(campaignId, EMAIL_HUB_BATCH_SIZE);
  if (pending.length === 0) {
    const updatedEmpty = (await refreshCampaignCounts(campaignId)) ?? campaign;
    const remainingEmpty = Math.max(
      0,
      updatedEmpty.totalCount -
        updatedEmpty.sentCount -
        updatedEmpty.failedCount -
        updatedEmpty.skippedCount,
    );
    const saved = await countCampaignSends(campaignId);
    if (saved < updatedEmpty.totalCount) {
      throw new Error(
        "Campaign is incomplete. Some recipients were not saved.",
      );
    }
    return { campaign: updatedEmpty, remaining: remainingEmpty };
  }

  for (const send of pending) {
    const claimed = await claimSend(send.id);
    if (!claimed) continue;
    try {
      await deliverClaimedSend(campaign, send);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Send failed";
      await updateSendResult(send.id, "failed", message);
    }
  }

  const updated = (await refreshCampaignCounts(campaignId)) ?? campaign;
  const remaining = Math.max(
    0,
    updated.totalCount -
      updated.sentCount -
      updated.failedCount -
      updated.skippedCount,
  );
  return { campaign: updated, remaining };
}

export async function retryCampaign(
  campaignId: string,
): Promise<{ campaign: EmailCampaign; remaining: number }> {
  const campaign = await getCampaign(campaignId);
  if (!campaign) throw new Error("Campaign not found");
  if (!isEmailConfigured()) {
    throw new Error("No email provider configured (Resend or SMTP).");
  }
  if (shouldSkipGuestEmail()) {
    throw new Error(
      "Guest emails are blocked until a verified sending domain is set.",
    );
  }
  await retryFailedSends(campaignId);
  return continueCampaign(campaignId);
}

export { countAudience, getEmailTemplate };
