import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingForm } from "@/components/booking/BookingForm";
import { SectionHeading } from "@/components/SectionHeading";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Reservations",
  description:
    "Book a table at Pho Kentish in Kentish Town. Choose your date, time, and party size.",
};

export default function BookPage() {
  return (
    <section className="section-pad relative z-10 mx-auto max-w-7xl py-20 pb-28 md:py-28 md:pb-32">
      <div className="grid gap-12 lg:grid-cols-[minmax(240px,0.85fr)_minmax(0,1.35fr)] lg:gap-12 xl:gap-16">
        <div className="min-w-0">
          <SectionHeading
            eyebrow="Reservations"
            title="Book a table"
            subtitle="Choose your date, time, and seating. Online bookings need at least 3 hours' notice. We confirm by email."
          />
          <div className="mt-10 space-y-6 border-t border-gold/20 pt-8">
            <div>
              <p className="text-xs tracking-[0.25em] text-gold uppercase">
                Venue
              </p>
              <h3 className="mt-2 font-display text-2xl">Pho Kentish</h3>
              <p className="mt-2 font-serif text-lg text-muted">
                {site.address.full}
              </p>
            </div>
            <div>
              <p className="text-xs tracking-[0.25em] text-gold uppercase">
                Hours
              </p>
              <p className="mt-2 text-muted">{site.hours.weekdays}</p>
              <p className="text-muted">{site.hours.weekend}</p>
            </div>
            <div>
              <p className="text-xs tracking-[0.25em] text-gold uppercase">
                Call
              </p>
              <a
                href={site.phoneHref}
                className="mt-2 inline-block text-xl text-gold-light"
              >
                {site.phone}
              </a>
            </div>
          </div>
        </div>

        <div className="relative z-10 min-w-0 border-t border-gold/20 pt-8 sm:border sm:border-border sm:bg-surface-alt sm:p-6 sm:pt-6 md:p-10">
          <Suspense
            fallback={
              <p className="font-serif text-lg text-muted">Loading booking form…</p>
            }
          >
            <BookingForm />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
