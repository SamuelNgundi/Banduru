import { StickerBadge } from '@/components/comic/StickerBadge';
import { remaining, stockState } from '@/lib/inventory';

export function StockBadge({ tier }: { tier: { capacity: number; sold: number } }) {
  const state = stockState(tier);
  const left = remaining(tier);

  if (state === 'sold-out') {
    return (
      <StickerBadge tone="red" flat>
        Sold out
      </StickerBadge>
    );
  }
  if (state === 'low') {
    return (
      <StickerBadge tone="yellow" flat>
        Only {left} left
      </StickerBadge>
    );
  }
  return (
    <StickerBadge tone="green" flat>
      {left} left
    </StickerBadge>
  );
}
