"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

interface AdminStatus {
  storage: string;
  services: {
    database: string;
    email: string;
    emailProvider?: string;
    sms: string;
    warnings: string[];
  };
}

const LIVE_ADMIN_URL = "https://phokentishtown.com/admin";

export function AdminHelp() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AdminStatus | null>(null);

  useEffect(() => {
    fetch("/api/admin/status")
      .then((r) => r.json())
      .then(setStatus)
      .catch(() => {});
  }, []);

  const storage = status?.storage ?? "";
  const onLiveD1 = /d1/i.test(storage);
  const onLocal = /local/i.test(storage);

  return (
    <div className="mb-8 space-y-4">
      {status && onLocal && (
        <div
          role="alert"
          className="border border-red-800/50 bg-red-950/40 px-5 py-4 text-base text-red-100"
        >
          <p className="font-display text-xl text-red-50">
            Wrong admin site — bookings will look empty
          </p>
          <p className="mt-2 leading-relaxed">
            This page is using a local file store, not the live Cloudflare D1
            database. Guest reservations are saved on the Cloudflare site only.
          </p>
          <p className="mt-3">
            Open the live staff admin:{" "}
            <a
              href={LIVE_ADMIN_URL}
              className="text-gold-light underline underline-offset-2"
            >
              {LIVE_ADMIN_URL}
            </a>
          </p>
        </div>
      )}

      {status && onLiveD1 && (
        <div className="border border-gold/25 bg-surface-alt/80 px-5 py-3 text-sm text-muted">
          Live storage: <span className="text-foreground">{status.storage}</span>
          {" · "}
          Bookings list is filtered by date — use{" "}
          <span className="text-foreground">Week</span> to see more days.
        </div>
      )}

      <div className="luxury-card overflow-hidden">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between px-6 py-5 text-left"
        >
          <span className="font-display text-2xl text-foreground">
            Staff guide & system status
          </span>
          {open ? (
            <ChevronUp size={24} className="text-gold" />
          ) : (
            <ChevronDown size={24} className="text-gold" />
          )}
        </button>

        {open && (
          <div className="border-t border-gold/15 px-6 py-6 text-lg text-muted">
            <div className="grid gap-8 md:grid-cols-2">
              <div>
                <h4 className="font-display text-xl text-foreground">
                  Daily workflow
                </h4>
                <ol className="mt-4 list-decimal space-y-2 pl-6 leading-relaxed">
                  <li>
                    Always use the live site admin (
                    <span className="text-foreground">phokentishtown.com/admin</span>)
                  </li>
                  <li>
                    Open <strong className="text-foreground">Week</strong> or
                    change the date to see reservations
                  </li>
                  <li>
                    When a guest arrives, select their booking and tap{" "}
                    <strong className="text-foreground">Seated</strong>
                  </li>
                  <li>
                    Enter their table number and tap{" "}
                    <strong className="text-foreground">Save</strong>
                  </li>
                  <li>
                    After they leave, mark{" "}
                    <strong className="text-foreground">Completed</strong>
                  </li>
                  <li>
                    For phone bookings, use{" "}
                    <strong className="text-foreground">Add phone booking</strong>
                  </li>
                </ol>
              </div>
              <div>
                <h4 className="font-display text-xl text-foreground">
                  Menu, customers & closures
                </h4>
                <ul className="mt-4 space-y-2 leading-relaxed">
                  <li>
                    <strong className="text-foreground">Menu</strong> — edit
                    dishes, prices, and category order
                  </li>
                  <li>
                    <strong className="text-foreground">Customers</strong> — guest
                    notes and booking history
                  </li>
                  <li>
                    <strong className="text-foreground">Closures</strong> — block
                    dates when the restaurant is closed
                  </li>
                  <li>
                    <strong className="text-foreground">Email hub</strong> — preview
                    templates, send a staff test, then email past diners
                    (with unsubscribe) or guests booked on a closure date
                  </li>
                  <li>
                    <strong className="text-foreground">Staff & Rota</strong> — add
                    employees, generate monthly schedules, and export shifts
                  </li>
                  <li>
                    <strong className="text-foreground">Reports</strong> — weekly
                    booking summary and export CSV from Bookings
                  </li>
                </ul>
              </div>
            </div>

            {status && (
              <div className="mt-6 rounded border border-gold/15 bg-surface-alt/80 p-5">
                <p className="label-caps">System status</p>
                <p className="mt-3 text-lg text-foreground">
                  Storage: {status.storage} · Email: {status.services.email}
                  {status.services.emailProvider
                    ? ` (${status.services.emailProvider})`
                    : ""}
                </p>
                {status.services.warnings.length > 0 && (
                  <ul className="mt-4 space-y-2 text-base text-orange-300">
                    {status.services.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
