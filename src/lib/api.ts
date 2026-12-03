import type {
  Accent,
  AdminEvent,
  AdminEventInput,
  AdminProductInput,
  AdminTierInput,
  ConventionEvent,
  EventStatus,
  OrderReceipt,
  Product,
  ProductCategory,
  ProductStatus,
  TicketEmailPreview,
  TicketEmailResult,
  TicketTier,
  TierKind,
} from '@/types';

export class ApiError extends Error {
  code: string;
  fieldErrors?: Record<string, string>;
  status?: number;

  constructor(message: string, code = 'UNKNOWN', fieldErrors?: Record<string, string>, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.status = status;
  }
}

export interface AdminOrderItem {
  eventTitle: string;
  tierName: string;
  quantity: number;
}

export type OrganizerRole = 'admin' | 'staff';
export type OrganizerStatus = 'invited' | 'active' | 'deactivated';

export interface OrganizerUser {
  id: string;
  name: string;
  email: string;
  role: OrganizerRole;
  status: OrganizerStatus;
  createdAt: string;
}

export type OrganizerIdentity = Pick<OrganizerUser, 'id' | 'name' | 'email' | 'role'>;

export interface AdminOrder {
  orderNumber: string;
  buyerName: string;
  buyerEmail: string;
  status: 'paid' | 'refunded' | 'unverified';
  paymentMethod: 'mpesa_mock' | 'card_mock';
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  createdAt: string;
  ticketCount: number;
  items: AdminOrderItem[];
  refundRequest: AdminRefundRequest | null;
}

export type RefundRequestStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface AdminRefundRequest {
  id: string;
  status: RefundRequestStatus;
  reason: string;
  adminNote: string | null;
  requestedAt: string;
  updatedAt: string;
}

export interface CustomerAccount {
  id: string;
  name: string;
  email: string;
}

export interface AccountOrder {
  orderNumber: string;
  status: 'paid' | 'refunded' | 'unverified';
  paymentMethod: 'mpesa_mock' | 'card_mock';
  subtotalCents: number;
  feeCents: number;
  totalCents: number;
  createdAt: string;
  ticketCount: number;
  items: AdminOrderItem[];
  refundRequest: Omit<AdminRefundRequest, 'id'> | null;
}

interface TierRow {
  id: string;
  event_id: string;
  name: string;
  description: string;
  price_cents: number;
  capacity: number;
  sold: number;
  kind: TierKind;
  sort_order: number;
}

interface EventRow {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  venue: string;
  city: string;
  timezone: string;
  starts_at: string;
  ends_at: string;
  hero_image_url: string;
  image_urls: string[];
  accent: Accent;
  status: EventStatus;
  ticket_tiers: TierRow[] | null;
}

interface ProductRow {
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

export type AdminProductImageInput =
  | { type: 'url'; url: string }
  | { type: 'upload'; file: File };

export type AdminProductSaveInput = Omit<AdminProductInput, 'imageUrls'> & {
  images: AdminProductImageInput[];
};

function mapTier(row: TierRow): TicketTier {
  return {
    id: row.id,
    eventId: row.event_id,
    name: row.name,
    description: row.description,
    priceCents: row.price_cents,
    capacity: row.capacity,
    sold: row.sold,
    kind: row.kind,
    sortOrder: row.sort_order,
  };
}

function mapEvent(row: EventRow): ConventionEvent {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    tagline: row.tagline,
    description: row.description,
    venue: row.venue,
    city: row.city,
    timezone: row.timezone,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    heroImageUrl: row.hero_image_url,
    imageUrls: row.image_urls ?? (row.hero_image_url ? [row.hero_image_url] : []),
    accent: row.accent,
    status: row.status,
    tiers: (row.ticket_tiers ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map(mapTier),
  };
}

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    description: row.description,
    priceCents: row.priceCents,
    stockQuantity: row.stockQuantity,
    imageUrls: row.imageUrls ?? [],
    status: row.status,
  };
}

export async function fetchEvents(): Promise<ConventionEvent[]> {
  const rows = await request<EventRow[]>('/api/events', 'We could not load the convention list.', 'EVENTS_UNAVAILABLE');
  return rows.map(mapEvent);
}

export async function fetchProducts(): Promise<Product[]> {
  const rows = await request<Product[]>(
    '/api/products',
    'We could not load the shop catalogue.',
    'PRODUCTS_UNAVAILABLE',
  );
  return rows.map(mapProduct);
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  const row = await request<ProductRow | null>(
    `/api/products/${encodeURIComponent(slug)}`,
    'We could not load that product.',
    'PRODUCT_UNAVAILABLE',
  );
  return row ? mapProduct(row) : null;
}

export function fetchCountdownTarget(): Promise<{ targetAt: string | null }> {
  return request('/api/countdown', 'We could not load the countdown setting.', 'COUNTDOWN_UNAVAILABLE');
}

export function adminSaveCountdownTarget(targetAt: string | null): Promise<{ targetAt: string | null }> {
  return request(
    '/api/admin/countdown',
    'Could not save the countdown setting.',
    'COUNTDOWN_SAVE_FAILED',
    { targetAt },
  );
}

export async function fetchEventBySlug(slug: string): Promise<ConventionEvent | null> {
  const row = await request<EventRow | null>(
    `/api/events/${encodeURIComponent(slug)}`,
    'We could not load that convention.',
    'EVENT_UNAVAILABLE',
  );
  return row ? mapEvent(row) : null;
}

export async function fetchOrder(orderNumber: string): Promise<OrderReceipt | null> {
  return request<OrderReceipt | null>(
    `/api/orders/${encodeURIComponent(orderNumber)}`,
    'We could not look up that order.',
    'ORDER_UNAVAILABLE',
  );
}

async function request<T>(
  url: string,
  fallbackMessage: string,
  fallbackCode: string,
  body?: object | FormData,
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE',
): Promise<T> {
  let response: Response;
  try {
    const isFormData = body instanceof FormData;
    response = await fetch(url, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: body && !isFormData ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError('We could not reach the server. Check your connection.', 'NETWORK_ERROR');
  }

  let payload: {
    message?: string;
    error?: string;
    fieldErrors?: Record<string, string>;
  } & Record<string, unknown>;
  try {
    payload = await response.json() as typeof payload;
  } catch {
    throw new ApiError(fallbackMessage, fallbackCode, undefined, response.status);
  }
  if (!response.ok) {
    throw new ApiError(
      payload.message ?? fallbackMessage,
      payload.error ?? fallbackCode,
      payload.fieldErrors,
      response.status,
    );
  }
  return payload as T;
}

export function fetchAdminSession(): Promise<{ authenticated: boolean; user: OrganizerIdentity | null }> {
  return request('/api/admin/session', 'Could not check organizer access.', 'ADMIN_SESSION_UNAVAILABLE');
}

export function adminLogin(input: { email: string; password: string }): Promise<{
  authenticated: boolean;
  user: OrganizerIdentity;
}> {
  return request(
    '/api/admin/session',
    'Could not unlock the organizer console.',
    'ADMIN_LOGIN_FAILED',
    input,
  );
}

export function adminLogout(): Promise<{ authenticated: boolean }> {
  return request(
    '/api/admin/session',
    'Could not lock the organizer console.',
    'ADMIN_LOGOUT_FAILED',
    undefined,
    'DELETE',
  );
}

export function adminListOrders(): Promise<{ orders: AdminOrder[] }> {
  return request('/api/admin/orders', 'Could not load orders.', 'ORDERS_UNAVAILABLE');
}

export async function adminListProducts(): Promise<{ products: Product[] }> {
  const result = await request<{ products: ProductRow[] }>(
    '/api/admin/products',
    'Could not load products.',
    'PRODUCTS_UNAVAILABLE',
  );
  return { products: result.products.map(mapProduct) };
}

export function adminSaveProduct(input: AdminProductSaveInput) {
  const { id, images, ...product } = input;
  const formData = new FormData();
  const imageManifest = images.map((image) => {
    if (image.type === 'url') return { type: image.type, url: image.url };
    formData.append('images', image.file);
    return { type: image.type };
  });
  formData.append('product', JSON.stringify(product));
  formData.append('imageManifest', JSON.stringify(imageManifest));
  return request<{ product: ProductRow }>(
    id ? `/api/admin/products/${encodeURIComponent(id)}` : '/api/admin/products',
    'Could not save that product.',
    'PRODUCT_SAVE_FAILED',
    formData,
    id ? 'PATCH' : 'POST',
  ).then(({ product: row }) => ({ product: mapProduct(row) }));
}

export function adminListUsers(): Promise<{ users: OrganizerUser[]; currentUserId: string }> {
  return request('/api/admin/users', 'Could not load organizer users.', 'ORGANIZER_USERS_UNAVAILABLE');
}

export function adminInviteUser(input: { name: string; email: string; role: OrganizerRole }) {
  return request<{ user: OrganizerUser }>(
    '/api/admin/users/invitations',
    'Could not send the organizer invitation.',
    'ORGANIZER_INVITE_FAILED',
    input,
  );
}

export function adminUpdateUser(
  id: string,
  input: { role?: OrganizerRole; status?: 'active' | 'deactivated' },
) {
  return request<{ user: OrganizerUser }>(
    `/api/admin/users/${encodeURIComponent(id)}`,
    'Could not update the organizer account.',
    'ORGANIZER_UPDATE_FAILED',
    input,
    'PATCH',
  );
}

export function fetchOrganizerInvitation(token: string) {
  return request<{ invitation: { name: string; email: string; role: OrganizerRole } }>(
    `/api/admin/invitations/${encodeURIComponent(token)}`,
    'Could not load that organizer invitation.',
    'ORGANIZER_INVITATION_INVALID',
  );
}

export function acceptOrganizerInvitation(input: { token: string; password: string }) {
  return request<{ authenticated: boolean; user: OrganizerIdentity }>(
    '/api/admin/invitations/accept',
    'Could not activate the organizer account.',
    'ORGANIZER_INVITATION_FAILED',
    input,
  );
}

export function adminUpdateRefundRequest(
  id: string,
  status: Exclude<RefundRequestStatus, 'pending'>,
  adminNote: string,
) {
  return request<{ refundRequest: AdminRefundRequest }>(
    `/api/admin/refund-requests/${encodeURIComponent(id)}`,
    'Could not update the refund request.',
    'REFUND_UPDATE_FAILED',
    { status, adminNote },
    'PATCH',
  );
}

export function fetchCurrentAccount(): Promise<{ account: CustomerAccount }> {
  return request('/api/auth/me', 'Could not load your account.', 'ACCOUNT_UNAVAILABLE');
}

export function createCustomerAccount(input: {
  name: string;
  email: string;
  password: string;
  returnTo: string;
}) {
  return request<{ message: string }>(
    '/api/auth/signup',
    'Could not create your account.',
    'SIGNUP_FAILED',
    input,
  );
}

export function loginCustomer(input: { email: string; password: string }) {
  return request<{ account: CustomerAccount }>(
    '/api/auth/login',
    'Could not sign in.',
    'LOGIN_FAILED',
    input,
  );
}

export function logoutCustomer() {
  return request<{ authenticated: boolean }>(
    '/api/auth/logout',
    'Could not sign out.',
    'LOGOUT_FAILED',
    {},
  );
}

export function verifyCustomerEmail(token: string) {
  return request<{ authenticated: boolean; account: CustomerAccount }>(
    '/api/auth/verify-email',
    'Could not verify your email.',
    'EMAIL_VERIFICATION_FAILED',
    { token },
  );
}

export function resendCustomerVerification(email: string) {
  return request<{ message: string }>(
    '/api/auth/resend-verification',
    'Could not resend the verification link.',
    'VERIFICATION_RESEND_FAILED',
    { email },
  );
}

export function requestPasswordReset(email: string) {
  return request<{ message: string }>(
    '/api/auth/forgot-password',
    'Could not request a password reset.',
    'PASSWORD_RESET_FAILED',
    { email },
  );
}

export function resetCustomerPassword(token: string, password: string) {
  return request<{ authenticated: boolean }>(
    '/api/auth/reset-password',
    'Could not reset your password.',
    'PASSWORD_RESET_FAILED',
    { token, password },
  );
}

export function fetchAccountOrders(): Promise<{ orders: AccountOrder[] }> {
  return request('/api/account/orders', 'Could not load your orders.', 'ACCOUNT_ORDERS_UNAVAILABLE');
}

export function requestOrderRefund(orderNumber: string, reason: string) {
  return request<{ refundRequest: { status: RefundRequestStatus; requestedAt: string } }>(
    `/api/account/orders/${encodeURIComponent(orderNumber)}/refund`,
    'Could not submit the refund request.',
    'REFUND_REQUEST_FAILED',
    { reason },
  );
}

export function previewTicketEmail(orderNumber: string): Promise<TicketEmailPreview> {
  return request('/api/ticket-email', 'That request could not be completed.', 'REQUEST_FAILED', {
    action: 'preview',
    orderNumber,
  });
}

export function sendTicketEmail(orderNumber: string): Promise<TicketEmailResult> {
  return request('/api/ticket-email', 'That request could not be completed.', 'REQUEST_FAILED', {
    action: 'send',
    orderNumber,
  });
}

export async function adminListEvents(): Promise<AdminEvent[]> {
  const result = await request<{ events: AdminEvent[] }>(
    '/api/admin',
    'Could not load events.',
    'LIST_FAILED',
    { action: 'list' },
  );
  return result.events;
}

export function adminSaveEvent(event: AdminEventInput) {
  return request<{ eventId: string }>('/api/admin', 'Could not save that event.', 'SAVE_FAILED', {
    action: 'save-event',
    event,
  });
}

export function adminDeleteEvent(eventId: string) {
  return request<{ deleted: boolean }>('/api/admin', 'Could not delete that event.', 'DELETE_FAILED', {
    action: 'delete-event',
    eventId,
  });
}

export function adminSaveTier(tier: AdminTierInput) {
  return request<{ tierId: string }>('/api/admin', 'Could not save that tier.', 'SAVE_FAILED', {
    action: 'save-tier',
    tier,
  });
}

export function adminDeleteTier(tierId: string) {
  return request<{ deleted: boolean }>('/api/admin', 'Could not delete that tier.', 'DELETE_FAILED', {
    action: 'delete-tier',
    tierId,
  });
}
