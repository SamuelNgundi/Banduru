/**
 * Order-confirmation email template.
 *
 * Shared by the ticket-email API route and the unit tests. Everything in
 * the message is derived from the server-side order record: the browser only
 * ever supplies an order number, never a recipient or body text.
 */

export interface EmailOrderItem {
  tierName: string;
  eventTitle: string;
  quantity: number;
  unitPriceCents: number;
}

export interface EmailTicket {
  code: string;
  tierName: string;
  eventTitle: string;
  attendeeName: string;
  eventStartsAt?: string | null;
  venue?: string | null;
  city?: string | null;
  timezone?: string | null;
}

export interface EmailOrder {
  orderNumber: string;
  buyerName: string;
  buyerEmail: string;
  totalCents: number;
  createdAt: string;
  items: EmailOrderItem[];
  tickets: EmailTicket[];
}

export function formatKes(cents: number): string {
  const amount = new Intl.NumberFormat('en-KE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);
  return `KSh ${amount}`;
}

export function formatEventDate(
  iso: string | null | undefined,
  timeZone: string | null | undefined,
): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timeZone || 'UTC',
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(date);
  }
}

const PLATFORM_ORIGIN = /^https:\/\/([a-z0-9-]+\.)+(appmedo\.com|appmiaoda\.com|miaoda\.online)$/i;
const LOCAL_ORIGIN = /^http:\/\/localhost(:\d{2,5})?$/i;

/**
 * Picks the base URL used in the "print your tickets" link. A configured
 * SITE_URL wins; otherwise only a platform origin or localhost is accepted, so
 * a spoofed Origin header cannot plant an arbitrary link in the email.
 */
export function resolveSiteUrl(
  origin: string | null | undefined,
  configured?: string | null,
): string | null {
  const clean = (value?: string | null) => value?.trim().replace(/\/+$/, '') || null;
  const fromEnv = clean(configured);
  if (fromEnv) return fromEnv;
  const candidate = clean(origin);
  if (!candidate) return null;
  if (PLATFORM_ORIGIN.test(candidate) || LOCAL_ORIGIN.test(candidate)) return candidate;
  return null;
}

export function buildTicketEmail(
  order: EmailOrder,
  siteUrl: string | null,
): { to: string; subject: string; body: string } {
  const lines: string[] = [];

  lines.push(`Hi ${order.buyerName},`);
  lines.push('');
  lines.push('Thanks for your order at Banduru. Your tickets are confirmed.');
  lines.push('');
  lines.push(`ORDER ${order.orderNumber}`);
  lines.push(`Placed: ${formatEventDate(order.createdAt, 'UTC')}`);
  lines.push(`Total paid: ${formatKes(order.totalCents)}`);
  lines.push('');
  lines.push('YOUR TICKETS');

  order.tickets.forEach((ticket, index) => {
    lines.push(`${index + 1}. ${ticket.eventTitle} — ${ticket.tierName}`);
    lines.push(`   Attendee: ${ticket.attendeeName}`);
    lines.push(`   Code: ${ticket.code}`);
    const when = formatEventDate(ticket.eventStartsAt, ticket.timezone);
    if (when) lines.push(`   When: ${when}`);
    const where = [ticket.venue, ticket.city].filter(Boolean).join(', ');
    if (where) lines.push(`   Where: ${where}`);
    lines.push('');
  });

  if (siteUrl) {
    lines.push('View, print or download your tickets:');
    lines.push(`${siteUrl}/order/${order.orderNumber}`);
  } else {
    lines.push(
      `Open your order page with order number ${order.orderNumber} to print or download your tickets.`,
    );
  }
  lines.push('');
  lines.push('Show the QR code or ticket code at the door. One code per seat, non-transferable.');
  lines.push('');
  lines.push('— Banduru, tickets for comic and anime conventions');

  return {
    to: order.buyerEmail,
    subject: `Your Banduru tickets — ${order.orderNumber}`,
    body: lines.join('\n'),
  };
}
