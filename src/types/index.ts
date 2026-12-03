export type Accent = 'red' | 'blue' | 'yellow' | 'green' | 'purple';
export type EventStatus = 'draft' | 'published';
export type TierKind = 'admission' | 'addon';
export type ProductCategory = 'comics' | 'merch' | 'accessories';
export type ProductStatus = 'draft' | 'published';

export interface TicketTier {
  id: string;
  eventId: string;
  name: string;
  description: string;
  priceCents: number;
  capacity: number;
  sold: number;
  kind: TierKind;
  sortOrder: number;
}

export interface ConventionEvent {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  venue: string;
  city: string;
  timezone: string;
  startsAt: string;
  endsAt: string;
  heroImageUrl: string;
  imageUrls: string[];
  accent: Accent;
  status: EventStatus;
  tiers: TicketTier[];
}

export interface AdminEvent extends ConventionEvent {
  capacity: number;
  sold: number;
  grossCents: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: ProductCategory;
  description: string;
  priceCents: number;
  stockQuantity: number;
  imageUrls: string[];
  status: ProductStatus;
}

export type AdminProduct = Product;

export interface AdminProductInput extends Omit<Product, 'id'> {
  id?: string;
}

export interface TicketCartLine {
  kind: 'ticket';
  tierId: string;
  eventId: string;
  eventSlug: string;
  eventTitle: string;
  tierName: string;
  unitPriceCents: number;
  quantity: number;
  capacity: number;
  sold: number;
}

export interface ProductCartLine {
  kind: 'product';
  productId: string;
  productSlug: string;
  productName: string;
  category: ProductCategory;
  unitPriceCents: number;
  quantity: number;
  stockQuantity: number;
}

export type CartLine = TicketCartLine | ProductCartLine;
export type CartLineDraft =
  | Omit<TicketCartLine, 'quantity'>
  | Omit<ProductCartLine, 'quantity'>;

export interface IssuedTicket {
  code: string;
  tierName: string;
  eventTitle: string;
  attendeeName: string;
  eventSlug?: string;
  eventStartsAt?: string;
  eventEndsAt?: string;
  venue?: string;
  city?: string;
}

export interface OrderLine {
  tierName: string;
  eventTitle: string;
  eventSlug: string;
  unitPriceCents: number;
  quantity: number;
}

export interface OrderReceipt {
  orderNumber: string;
  status: 'paid' | 'refunded' | 'unverified';
  buyerName: string;
  buyerEmail: string;
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  paymentMethod: 'mpesa_mock' | 'card_mock';
  paymentPhone: string | null;
  cardLast4: string | null;
  createdAt: string;
  items: OrderLine[];
  tickets: IssuedTicket[];
}

export interface TicketEmailPreview {
  to: string;
  subject: string;
  body: string;
}

export interface TicketEmailResult {
  sent: boolean;
  to: string;
}

export interface AdminEventInput {
  id?: string;
  title: string;
  slug: string;
  tagline: string;
  description: string;
  venue: string;
  city: string;
  timezone: string;
  startsAt: string;
  endsAt: string;
  heroImageUrl: string;
  imageUrls: string[];
  accent: Accent;
  status: EventStatus;
}

export interface AdminTierInput {
  id?: string;
  eventId: string;
  name: string;
  description: string;
  priceCents: number;
  capacity: number;
  kind: TierKind;
  sortOrder: number;
}

export type AdminRequest =
  | { action: 'list' }
  | { action: 'save-event'; event: AdminEventInput }
  | { action: 'delete-event'; eventId: string }
  | { action: 'save-tier'; tier: AdminTierInput }
  | { action: 'delete-tier'; tierId: string };

export interface Option {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
  withCount?: boolean;
}
