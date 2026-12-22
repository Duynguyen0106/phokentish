export type EmailTemplateId =
  | "closure-day"
  | "reopening"
  | "holiday-hours"
  | "private-event"
  | "last-minute-closure"
  | "seasonal-menu"
  | "special-offer"
  | "thank-you"
  | "blank";

export type EmailAudienceKind = "marketing" | "closure";

export type EmailCampaignStatus =
  | "sending"
  | "sent"
  | "partial"
  | "failed";

export type EmailSendStatus =
  | "pending"
  | "sending"
  | "sent"
  | "failed"
  | "skipped";

export interface EmailTemplateSample {
  id: EmailTemplateId;
  name: string;
  description: string;
  category: "service" | "marketing";
  defaultAudience: EmailAudienceKind;
  subject: string;
  body: string;
}

export interface EmailTemplateFields {
  customerName?: string;
  closureDate?: string;
  reason?: string;
  reopenDate?: string;
  offer?: string;
}

export interface EmailRecipient {
  email: string;
  name: string;
}

export interface EmailCampaign {
  id: string;
  templateId: EmailTemplateId;
  subject: string;
  body: string;
  audience: EmailAudienceKind;
  closureDate?: string;
  reason?: string;
  reopenDate?: string;
  offer?: string;
  status: EmailCampaignStatus;
  totalCount: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmailCampaignSend {
  id: string;
  campaignId: string;
  recipient: string;
  customerName?: string;
  status: EmailSendStatus;
  error?: string;
  createdAt: string;
  sentAt?: string;
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}
