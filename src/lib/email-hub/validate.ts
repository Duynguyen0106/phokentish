import type { EmailAudienceKind } from "./types";
import { isEmailTemplateId } from "./templates";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface ParsedCampaignDraft {
  templateId: string;
  subject: string;
  body: string;
  audience: EmailAudienceKind;
  closureDate?: string;
  reason?: string;
  reopenDate?: string;
  offer?: string;
}

export function parseAudience(value: unknown): EmailAudienceKind | null {
  if (value === "marketing" || value === "closure") return value;
  return null;
}

export function isIsoDate(value: string | undefined | null): boolean {
  if (!value || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function requireCampaignCopy(
  subject: string,
  body: string,
): string | null {
  if (!subject.trim() || !body.trim()) {
    return "Subject and body are required";
  }
  return null;
}

export function parseCampaignDraft(
  body: Record<string, unknown>,
  options?: { requireCopy?: boolean; requireClosureDate?: boolean },
): ParsedCampaignDraft {
  const audience = parseAudience(body.audience ?? "marketing");
  if (!audience) {
    throw new Error("Choose a marketing or closure audience");
  }

  const templateId = String(body.templateId ?? "blank");
  if (!isEmailTemplateId(templateId)) {
    throw new Error("Unknown template");
  }

  const closureDate = body.closureDate
    ? String(body.closureDate)
    : undefined;
  const reopenDate = body.reopenDate ? String(body.reopenDate) : undefined;
  if (closureDate && !isIsoDate(closureDate)) {
    throw new Error("Closure date must be YYYY-MM-DD");
  }
  if (reopenDate && !isIsoDate(reopenDate)) {
    throw new Error("Reopening date must be YYYY-MM-DD");
  }
  if (
    options?.requireClosureDate !== false &&
    audience === "closure" &&
    !closureDate
  ) {
    throw new Error("Choose a closure date");
  }

  const draft: ParsedCampaignDraft = {
    templateId,
    subject: String(body.subject ?? ""),
    body: String(body.body ?? ""),
    audience,
    closureDate,
    reason: body.reason ? String(body.reason) : undefined,
    reopenDate,
    offer: body.offer ? String(body.offer) : undefined,
  };

  if (options?.requireCopy) {
    const copyError = requireCampaignCopy(draft.subject, draft.body);
    if (copyError) throw new Error(copyError);
  }

  return draft;
}

export function isValidEmailAddress(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
