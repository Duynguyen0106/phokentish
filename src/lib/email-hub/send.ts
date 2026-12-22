import {
  isEmailConfigured,
  shouldSkipGuestEmail,
} from "../notifications/config";
import { sendTransactionalEmail } from "../notifications/mailer";
import { logNotification } from "../db/notification-log-store";
import {
  countAudience,
  createCampaign,
  getCampaign,
  listClosureRecipients,
  listMarketingRecipients,
  listPendingSends,
  refreshCampaignCounts,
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
    if (!draft.closureDate) {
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

export async function sendTestCampaignEmail(
  draft: CampaignDraft,
  to: string,
): Promise<{ ok: boolean; error?: string }> {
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
  if (!draft.subject.trim() || !draft.body.trim()) {
    throw new Error("Subject and body are required");
  }
  if (draft.audience === "closure" && !draft.closureDate) {
    throw new Error("Choose a closure date");
  }
  if (!isEmailConfigured()) {
    throw new Error("No email provider configured (Resend or SMTP).");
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

export async function continueCampaign(
  campaignId: string,
): Promise<{ campaign: EmailCampaign; remaining: number }> {
  const campaign = await getCampaign(campaignId);
  if (!campaign) throw new Error("Campaign not found");

  const pending = await listPendingSends(campaignId, EMAIL_HUB_BATCH_SIZE);
  const skipGuests = shouldSkipGuestEmail();

  for (const send of pending) {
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
      continue;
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

export { countAudience, getEmailTemplate };
