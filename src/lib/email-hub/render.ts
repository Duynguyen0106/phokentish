import { site } from "../site";
import type {
  EmailAudienceKind,
  EmailTemplateFields,
  RenderedEmail,
} from "./types";
import { siteBaseUrl, unsubscribeUrl } from "./unsubscribe";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function displayDate(value?: string): string {
  if (!value?.trim()) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return value.trim();
  const date = new Date(`${value.trim()}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value.trim();
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function interpolateTemplate(
  source: string,
  fields: EmailTemplateFields,
): string {
  const values: Record<string, string> = {
    customerName: fields.customerName?.trim() || "Guest",
    closureDate: displayDate(fields.closureDate) || "the selected date",
    reason: fields.reason?.trim() || "",
    reopenDate: fields.reopenDate?.trim()
      ? ` from ${displayDate(fields.reopenDate)}`
      : "",
    offer: fields.offer?.trim() || "",
  };

  return source
    .replace(/\{\{(\w+)\}\}/g, (_, key: string) => values[key] ?? "")
    .replace(/\n{3,}/g, "\n\n");
}

function textToHtmlParagraphs(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const html = escapeHtml(block).replace(/\n/g, "<br/>");
      return `<p style="margin: 0 0 16px; color: #f5f0e6; font-size: 16px; line-height: 1.6;">${html}</p>`;
    })
    .join("");
}

export function renderCampaignEmail(input: {
  subject: string;
  body: string;
  audience: EmailAudienceKind;
  recipientEmail: string;
  fields: EmailTemplateFields;
}): RenderedEmail {
  const subject = interpolateTemplate(input.subject, input.fields).trim();
  const body = interpolateTemplate(input.body, input.fields).trim();
  const bookUrl = `${siteBaseUrl()}/book`;
  const unsub =
    input.audience === "marketing"
      ? unsubscribeUrl(input.recipientEmail)
      : null;

  const textFooter = unsub
    ? `\n\nBook a table: ${bookUrl}\n\nYou are receiving this because you have dined with or booked at Pho Kentish. Unsubscribe from restaurant news: ${unsub}`
    : `\n\nBook a table: ${bookUrl}\nCall ${site.phone}`;

  const htmlFooter = unsub
    ? `<p style="margin: 24px 0 0; color: #9a9085; font-size: 13px; line-height: 1.6; text-align: center;">
          You are receiving this because you have dined with or booked at Pho Kentish.<br/>
          <a href="${escapeHtml(unsub)}" style="color: #c9a962;">Unsubscribe from restaurant news</a>
        </p>`
    : `<p style="margin: 24px 0 0; color: #9a9085; font-size: 13px; line-height: 1.6; text-align: center;">
          This is a service message about your booking at Pho Kentish.
        </p>`;

  const html = `
<!DOCTYPE html>
<html lang="en">
  <body style="margin: 0; padding: 24px; background: #0f0d0b;">
    <div style="font-family: Georgia, 'Times New Roman', serif; max-width: 560px; margin: 0 auto; background: #0a0908; color: #f5f0e6; border: 1px solid #c9a96230;">
      <div style="padding: 40px 32px; text-align: center; border-bottom: 1px solid #c9a96240;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.35em; text-transform: uppercase; color: #c9a962;">Pho Kentish</p>
        <h1 style="margin: 16px 0 0; font-size: 28px; font-weight: 300; letter-spacing: 0.05em; color: #f5f0e6;">${escapeHtml(subject || "Pho Kentish")}</h1>
        <p style="margin: 12px 0 0; font-size: 14px; color: #9a9085;">Kentish Town</p>
      </div>
      <div style="padding: 40px 32px;">
        ${textToHtmlParagraphs(body)}
        <p style="margin: 28px 0 0; text-align: center;">
          <a href="${escapeHtml(bookUrl)}" style="display: inline-block; border: 1px solid #c9a962; color: #c9a962; padding: 14px 28px; text-decoration: none; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase;">Book a table</a>
        </p>
        ${htmlFooter}
      </div>
      <div style="padding: 20px 32px; border-top: 1px solid #c9a96220; text-align: center;">
        <p style="margin: 0; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #6b645c;">Pho Kentish · ${escapeHtml(site.address.full)}</p>
      </div>
    </div>
  </body>
</html>`;

  return {
    subject: subject || "Pho Kentish",
    html,
    text: `${body}${textFooter}`,
  };
}
