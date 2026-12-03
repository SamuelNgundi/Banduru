/** Business constants shared by the client and mirrored in the checkout function. */

export const BOOKING_FEE_CENTS = 30_000;
export const MAX_PER_TIER = 10;
export const MAX_TICKETS_PER_ORDER = 20;
export const LOW_STOCK_THRESHOLD = 25;

export const TIMEZONE_OPTIONS = [
  { value: 'America/New_York', label: 'Eastern — New York' },
  { value: 'America/Chicago', label: 'Central — Chicago' },
  { value: 'America/Denver', label: 'Mountain — Denver' },
  { value: 'America/Los_Angeles', label: 'Pacific — Los Angeles' },
  { value: 'America/Toronto', label: 'Eastern — Toronto' },
  { value: 'America/Vancouver', label: 'Pacific — Vancouver' },
  { value: 'Europe/London', label: 'GMT — London' },
  { value: 'Asia/Tokyo', label: 'JST — Tokyo' },
] as const;
