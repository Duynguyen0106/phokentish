import type { EmailTemplateId, EmailTemplateSample } from "./types";

export const EMAIL_TEMPLATES: EmailTemplateSample[] = [
  {
    id: "closure-day",
    name: "Closure day",
    description: "Tell booked guests the restaurant is closed on a date and invite them to rebook.",
    category: "service",
    defaultAudience: "closure",
    subject: "Pho Kentish is closed on {{closureDate}}",
    body: `Dear {{customerName}},

We are sorry to let you know that Pho Kentish will be closed on {{closureDate}}.

{{reason}}

If you have a table booked that day, we will not be able to honour it. Please book another evening that suits you, or call us and we will help rearrange.

We look forward to welcoming you soon.

Pho Kentish
85 Willes Road, Kentish Town
020 7428 9898`,
  },
  {
    id: "reopening",
    name: "Reopening",
    description: "Let past diners know the restaurant is open again.",
    category: "marketing",
    defaultAudience: "marketing",
    subject: "Pho Kentish is open again",
    body: `Dear {{customerName}},

Good news — Pho Kentish is open again{{reopenDate}}.

We would love to see you back for pho, summer rolls, and a warm welcome at 85 Willes Road.

Book a table online whenever it suits you.

Pho Kentish
020 7428 9898`,
  },
  {
    id: "holiday-hours",
    name: "Holiday hours",
    description: "Share Christmas, New Year, or bank holiday opening times.",
    category: "marketing",
    defaultAudience: "marketing",
    subject: "Pho Kentish holiday hours",
    body: `Dear {{customerName}},

Here are our holiday opening hours:

{{reason}}

If you would like a table over the holiday, please book early — we would be glad to look after you.

Pho Kentish
85 Willes Road, Kentish Town
020 7428 9898`,
  },
  {
    id: "private-event",
    name: "Private event",
    description: "Tell booked guests the restaurant is closed for a private booking.",
    category: "service",
    defaultAudience: "closure",
    subject: "Pho Kentish closed for a private event on {{closureDate}}",
    body: `Dear {{customerName}},

Pho Kentish will be closed to the public on {{closureDate}} for a private event.

{{reason}}

If you had hoped to dine with us that day, we are sorry for the inconvenience. Please book another date online, or call us and we will find a table.

Pho Kentish
020 7428 9898`,
  },
  {
    id: "last-minute-closure",
    name: "Last-minute closure",
    description: "Apologise for an unexpected close and help guests rebook.",
    category: "service",
    defaultAudience: "closure",
    subject: "Important: Pho Kentish is closed today, {{closureDate}}",
    body: `Dear {{customerName}},

We are very sorry — Pho Kentish has to close unexpectedly on {{closureDate}}.

{{reason}}

If you have a booking, we cannot seat you today. Please accept our apologies. Call 020 7428 9898 or book another evening online and we will do our best to look after you.

Pho Kentish`,
  },
  {
    id: "seasonal-menu",
    name: "Seasonal menu",
    description: "Announce new dishes to past diners.",
    category: "marketing",
    defaultAudience: "marketing",
    subject: "New seasonal dishes at Pho Kentish",
    body: `Dear {{customerName}},

We have added a few seasonal dishes to the Pho Kentish menu.

{{offer}}

Come and try them while they last — book a table online, or walk in if we have space.

Pho Kentish
85 Willes Road, Kentish Town
020 7428 9898`,
  },
  {
    id: "special-offer",
    name: "Special offer",
    description: "Share a weekday or lunch offer and invite guests to book.",
    category: "marketing",
    defaultAudience: "marketing",
    subject: "A little offer from Pho Kentish",
    body: `Dear {{customerName}},

We have a special offer for you:

{{offer}}

Book a table online and we will look forward to seeing you.

Pho Kentish
85 Willes Road, Kentish Town
020 7428 9898`,
  },
  {
    id: "thank-you",
    name: "Thank you",
    description: "Thank past diners and invite them back.",
    category: "marketing",
    defaultAudience: "marketing",
    subject: "Thank you from Pho Kentish",
    body: `Dear {{customerName}},

Thank you for dining with us at Pho Kentish. We hope you enjoyed your visit.

If you would like to come back, book a table online whenever it suits you. It would be a pleasure to welcome you again.

Pho Kentish
020 7428 9898`,
  },
  {
    id: "blank",
    name: "Blank campaign",
    description: "Start from an empty subject and body for a one-off message.",
    category: "marketing",
    defaultAudience: "marketing",
    subject: "",
    body: `Dear {{customerName}},

`,
  },
];

export function getEmailTemplate(
  id: string,
): EmailTemplateSample | undefined {
  return EMAIL_TEMPLATES.find((template) => template.id === id);
}

export function isEmailTemplateId(id: string): id is EmailTemplateId {
  return EMAIL_TEMPLATES.some((template) => template.id === id);
}
