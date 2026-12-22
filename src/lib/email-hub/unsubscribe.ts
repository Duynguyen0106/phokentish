import { createHmac, timingSafeEqual } from "crypto";

function unsubscribeSecret(): string {
  return (
    process.env.BOOKING_RECEIPT_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    "pho-kentish-email-unsubscribe"
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function signUnsubscribeToken(email: string): string {
  return createHmac("sha256", unsubscribeSecret())
    .update(`unsubscribe:${normalizeEmail(email)}`)
    .digest("base64url");
}

export function verifyUnsubscribeToken(
  email: string,
  token: string | undefined | null,
): boolean {
  if (!email || !token) return false;
  const expected = signUnsubscribeToken(email);
  const a = Buffer.from(expected);
  const b = Buffer.from(token);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function siteBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "https://phokentishtown.com"
  );
}

export function unsubscribeUrl(email: string): string {
  const params = new URLSearchParams({
    email: normalizeEmail(email),
    token: signUnsubscribeToken(email),
  });
  return `${siteBaseUrl()}/unsubscribe?${params.toString()}`;
}

export function unsubscribeApiUrl(email: string): string {
  const params = new URLSearchParams({
    email: normalizeEmail(email),
    token: signUnsubscribeToken(email),
  });
  return `${siteBaseUrl()}/api/unsubscribe?${params.toString()}`;
}

export function isPlaceholderEmail(email: string): boolean {
  const value = normalizeEmail(email);
  return (
    !value.includes("@") ||
    value.startsWith("walkin@")
  );
}
