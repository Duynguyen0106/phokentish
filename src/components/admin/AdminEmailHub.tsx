"use client";

import { format, parseISO } from "date-fns";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import type {
  EmailAudienceKind,
  EmailCampaign,
  EmailRecipient,
  EmailTemplateSample,
} from "@/lib/email-hub/types";
import { cn } from "@/lib/utils";

interface AdminEmailHubProps {
  initialTemplateId?: string;
  initialDate?: string;
  initialReason?: string;
}

export function AdminEmailHub({
  initialTemplateId,
  initialDate,
  initialReason,
}: AdminEmailHubProps) {
  const [templates, setTemplates] = useState<EmailTemplateSample[]>([]);
  const [campaigns, setCampaigns] = useState<EmailCampaign[]>([]);
  const [emailConfigured, setEmailConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [templateId, setTemplateId] = useState(initialTemplateId || "closure-day");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<EmailAudienceKind>("closure");
  const [closureDate, setClosureDate] = useState(initialDate || "");
  const [reason, setReason] = useState(initialReason || "");
  const [reopenDate, setReopenDate] = useState("");
  const [offer, setOffer] = useState("");
  const [previewHtml, setPreviewHtml] = useState("");
  const [previewSubject, setPreviewSubject] = useState("");
  const [recipientCount, setRecipientCount] = useState(0);
  const [sample, setSample] = useState<EmailRecipient[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const selected = useMemo(
    () => templates.find((template) => template.id === templateId),
    [templates, templateId],
  );

  const applyTemplate = useCallback((template: EmailTemplateSample) => {
    setTemplateId(template.id);
    setSubject(template.subject);
    setBody(template.body);
    setAudience(template.defaultAudience);
    setMessage("");
    setError("");
  }, []);

  const loadHub = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/email-hub");
    const data = await res.json();
    if (res.ok) {
      setTemplates(data.templates);
      setCampaigns(data.campaigns);
      setEmailConfigured(Boolean(data.emailConfigured));
      const preferred =
        data.templates.find(
          (template: EmailTemplateSample) => template.id === initialTemplateId,
        ) || data.templates[0];
      if (preferred) {
        setTemplateId(preferred.id);
        setSubject(preferred.subject);
        setBody(preferred.body);
        setAudience(
          initialDate ? "closure" : preferred.defaultAudience,
        );
      }
    } else {
      setError(data.error ?? "Could not load email hub");
    }
    setLoading(false);
  }, [initialDate, initialTemplateId]);

  useEffect(() => {
    loadHub();
  }, [loadHub]);

  const draft = useMemo(
    () => ({
      templateId,
      subject,
      body,
      audience,
      closureDate: closureDate || undefined,
      reason: reason || undefined,
      reopenDate: reopenDate || undefined,
      offer: offer || undefined,
    }),
    [
      templateId,
      subject,
      body,
      audience,
      closureDate,
      reason,
      reopenDate,
      offer,
    ],
  );

  useEffect(() => {
    if (!subject && !body) return;
    const timer = window.setTimeout(async () => {
      const res = await fetch("/api/admin/email-hub/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          recipientEmail: sample[0]?.email,
          customerName: sample[0]?.name,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setPreviewHtml(data.preview.html);
        setPreviewSubject(data.preview.subject);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draft, subject, body, sample]);

  useEffect(() => {
    const params = new URLSearchParams({ audience });
    if (closureDate) params.set("date", closureDate);
    fetch(`/api/admin/email-hub/audience?${params}`)
      .then((res) => res.json())
      .then((data) => {
        setRecipientCount(data.count ?? 0);
        setSample(data.sample ?? []);
      })
      .catch(() => {
        setRecipientCount(0);
        setSample([]);
      });
  }, [audience, closureDate]);

  async function sendTest() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/email-hub/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Test send failed");
      setMessage(data.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Test send failed");
    } finally {
      setBusy(false);
    }
  }

  async function sendCampaign() {
    if (
      !confirm(
        `Send this email to ${recipientCount} recipient${recipientCount === 1 ? "" : "s"}?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    setMessage("Sending…");
    try {
      let res = await fetch("/api/admin/email-hub/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      let data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Send failed");

      while (data.remaining > 0) {
        setMessage(
          `Sending… ${data.campaign.sentCount + data.campaign.failedCount + data.campaign.skippedCount} of ${data.campaign.totalCount}`,
        );
        res = await fetch("/api/admin/email-hub/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ campaignId: data.campaign.id }),
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Send failed");
      }

      setMessage(
        `Finished: ${data.campaign.sentCount} sent, ${data.campaign.failedCount} failed, ${data.campaign.skippedCount} skipped.`,
      );
      const hub = await fetch("/api/admin/email-hub");
      const hubData = await hub.json();
      if (hub.ok) setCampaigns(hubData.campaigns);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="text-xl text-muted">Loading email hub…</p>;
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-4xl font-normal text-foreground">
          Email hub
        </h2>
        <p className="mt-2 text-xl text-muted">
          Send restaurant news to past diners, or tell booked guests about a
          closure. Preview a template, send a test, then confirm the campaign.
        </p>
      </div>

      {!emailConfigured && (
        <div
          role="alert"
          className="border border-red-800/50 bg-red-950/40 px-5 py-4 text-base text-red-100"
        >
          Email is not configured. You can still preview templates, but sending
          needs SMTP or Resend secrets on the Worker.
        </div>
      )}

      {error && (
        <p className="border border-red-800/40 bg-red-950/25 px-5 py-3 text-lg text-red-200">
          {error}
        </p>
      )}
      {message && (
        <p className="border border-gold/25 bg-surface-alt/80 px-5 py-3 text-lg text-foreground">
          {message}
        </p>
      )}

      <div>
        <p className="label-caps">Template samples</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              onClick={() => applyTemplate(template)}
              className={cn(
                "luxury-card p-5 text-left transition",
                template.id === templateId
                  ? "border-gold"
                  : "hover:border-gold/40",
              )}
            >
              <p className="font-display text-2xl text-foreground">
                {template.name}
              </p>
              <p className="mt-2 text-base text-muted">{template.description}</p>
              <p className="mt-3 text-sm uppercase tracking-[0.12em] text-gold">
                {template.category === "service" ? "Service" : "Marketing"}
              </p>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-8 xl:grid-cols-2">
        <div className="luxury-card space-y-6 p-6 sm:p-8">
          <p className="label-caps">Compose</p>
          {selected && (
            <p className="text-base text-muted">{selected.description}</p>
          )}

          <label className="block">
            <span className="label-caps">Audience</span>
            <select
              value={audience}
              onChange={(e) =>
                setAudience(e.target.value as EmailAudienceKind)
              }
              className="luxury-input mt-3"
            >
              <option value="marketing">Past diners (marketing)</option>
              <option value="closure">Guests booked on a date</option>
            </select>
          </label>

          {audience === "closure" && (
            <label className="block">
              <span className="label-caps">Closure date</span>
              <input
                type="date"
                value={closureDate}
                onChange={(e) => setClosureDate(e.target.value)}
                className="luxury-input mt-3"
                required
              />
            </label>
          )}

          <label className="block">
            <span className="label-caps">Reason or holiday hours</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Bank holiday, private event, 12–8pm…"
              className="luxury-input mt-3"
            />
          </label>

          <label className="block">
            <span className="label-caps">Reopening date</span>
            <input
              type="date"
              value={reopenDate}
              onChange={(e) => setReopenDate(e.target.value)}
              className="luxury-input mt-3"
            />
          </label>

          <label className="block">
            <span className="label-caps">Offer or seasonal note</span>
            <input
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
              placeholder="Weekday lunch set, new broth…"
              className="luxury-input mt-3"
            />
          </label>

          <label className="block">
            <span className="label-caps">Subject</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="luxury-input mt-3"
            />
          </label>

          <label className="block">
            <span className="label-caps">Body</span>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={12}
              className="luxury-input mt-3 resize-y"
            />
          </label>

          <p className="text-base text-muted">
            {recipientCount} recipient{recipientCount === 1 ? "" : "s"}
            {sample.length > 0
              ? ` · e.g. ${sample.map((item) => item.email).join(", ")}`
              : ""}
          </p>

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={sendTest}
            >
              Send test to staff
            </Button>
            <Button
              type="button"
              disabled={busy || recipientCount === 0}
              onClick={sendCampaign}
            >
              {busy ? "Working…" : "Send campaign"}
            </Button>
          </div>
          {error && (
            <p className="border border-red-800/40 bg-red-950/25 px-5 py-3 text-lg text-red-200">
              {error}
            </p>
          )}
          {message && (
            <p className="border border-gold/25 bg-surface-alt/80 px-5 py-3 text-lg text-foreground">
              {message}
            </p>
          )}
        </div>

        <div className="luxury-card overflow-hidden p-0">
          <div className="border-b border-gold/15 px-6 py-4">
            <p className="label-caps">Preview</p>
            <p className="mt-2 text-lg text-foreground">
              {previewSubject || "Subject preview"}
            </p>
          </div>
          {previewHtml ? (
            <iframe
              title="Email preview"
              srcDoc={previewHtml}
              className="h-[720px] w-full bg-[#0f0d0b]"
            />
          ) : (
            <p className="px-6 py-12 text-lg text-muted">
              Choose a template to preview
            </p>
          )}
        </div>
      </div>

      <div>
        <p className="label-caps">Recent campaigns</p>
        {campaigns.length === 0 ? (
          <div className="mt-4 luxury-card px-8 py-12 text-center text-xl text-muted">
            No campaigns sent yet
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {campaigns.map((campaign) => (
              <li
                key={campaign.id}
                className="luxury-card flex flex-wrap items-center justify-between gap-4 p-6"
              >
                <div>
                  <p className="font-display text-2xl text-foreground">
                    {campaign.subject}
                  </p>
                  <p className="mt-2 text-base text-muted">
                    {format(parseISO(campaign.createdAt), "d MMM yyyy HH:mm")} ·{" "}
                    {campaign.audience === "closure"
                      ? `Booked guests${campaign.closureDate ? ` · ${campaign.closureDate}` : ""}`
                      : "Past diners"}
                  </p>
                </div>
                <p className="text-base text-muted">
                  {campaign.sentCount}/{campaign.totalCount} sent ·{" "}
                  <span className="capitalize text-foreground">
                    {campaign.status}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
