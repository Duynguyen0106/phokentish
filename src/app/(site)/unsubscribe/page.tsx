"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SectionHeading } from "@/components/SectionHeading";

function UnsubscribeForm() {
  const params = useSearchParams();
  const email = params.get("email") ?? "";
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">(
    "idle",
  );
  const [message, setMessage] = useState("");

  async function handleUnsubscribe() {
    setStatus("saving");
    setMessage("");
    try {
      const res = await fetch("/api/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Unsubscribe failed");
      setStatus("done");
      setMessage(data.message);
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof Error ? error.message : "Unsubscribe failed",
      );
    }
  }

  return (
    <section className="section-pad mx-auto max-w-3xl py-20 md:py-28">
      <SectionHeading
        eyebrow="Email"
        title="Unsubscribe"
        subtitle="Stop restaurant news from Pho Kentish. Booking confirmations and reminders are separate."
      />

      <div className="luxury-card mt-12 p-8">
        {!email || !token ? (
          <p className="text-lg text-muted">
            This unsubscribe link is missing details. Use the link in the email,
            or call 020 7428 9898.
          </p>
        ) : status === "done" ? (
          <p className="text-lg text-foreground">{message}</p>
        ) : (
          <>
            <p className="text-lg text-muted">
              Unsubscribe <span className="text-foreground">{email}</span> from
              Pho Kentish marketing emails?
            </p>
            {status === "error" && (
              <p className="mt-4 text-lg text-red-300">{message}</p>
            )}
            <Button
              type="button"
              className="mt-8"
              disabled={status === "saving"}
              onClick={handleUnsubscribe}
            >
              {status === "saving" ? "Saving…" : "Unsubscribe"}
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense
      fallback={
        <section className="section-pad mx-auto max-w-3xl py-20">
          <p className="text-xl text-muted">Loading…</p>
        </section>
      }
    >
      <UnsubscribeForm />
    </Suspense>
  );
}
