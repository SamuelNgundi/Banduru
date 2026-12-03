import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { MagneticProductImage } from '@/components/shop/MagneticProductImage';
import { useCart } from '@/contexts/CartContext';
import { useAsync } from '@/hooks/use-async';
import { formatMoney } from '@/lib/format';
import { fetchProducts } from '@/lib/api';
import { remaining, stockState } from '@/lib/inventory';
import type { Product, ProductCategory } from '@/types';

type CategoryFilter = ProductCategory | 'all';

const CATEGORIES: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'Everything' },
  { id: 'comics', label: 'Comics' },
  { id: 'merch', label: 'Merch' },
  { id: 'accessories', label: 'Accessories' },
];

const CATEGORY_LABELS: Record<ProductCategory, string> = {
  comics: 'Comic book',
  merch: 'Merch',
  accessories: 'Accessory',
};

function ProductCard({ product, onAdd }: { product: Product; onAdd: () => void }) {
  const left = remaining({ stockQuantity: product.stockQuantity });
  const state = stockState({ stockQuantity: left });

  return (
    <article className="glass-panel-sm lift flex h-full flex-col overflow-hidden">
      <Link
        to={`/products/${encodeURIComponent(product.slug)}`}
        className="group relative block aspect-[4/3] overflow-hidden border-b-[3px] border-ink bg-secondary"
        aria-label={`View ${product.name}`}
      >
        {product.imageUrls[0] ? (
          <MagneticProductImage
            src={product.imageUrls[0]}
            alt=""
            className="absolute inset-0"
            imageClassName="group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-panel-yellow p-6 text-center">
            <span className="font-display text-2xl uppercase leading-none">{product.name}</span>
          </div>
        )}
        <StickerBadge tone={product.category === 'comics' ? 'red' : 'blue'} className="absolute left-3 top-3">
          {CATEGORY_LABELS[product.category]}
        </StickerBadge>
      </Link>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-xl leading-tight">
            <Link className="hover:underline" to={`/products/${encodeURIComponent(product.slug)}`}>
              {product.name}
            </Link>
          </h2>
          <span className="shrink-0 font-display text-lg">{formatMoney(product.priceCents)}</span>
        </div>
        <p className="mt-2 line-clamp-3 flex-1 text-sm text-pretty text-muted-foreground">
          {product.description || 'A new addition to the Banduru collection.'}
        </p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <span className={state === 'sold-out' ? 'text-xs text-primary' : 'text-xs text-muted-foreground'}>
            {state === 'sold-out' ? 'Sold out' : `${left} in stock`}
          </span>
          <ComicButton size="sm" tone="paper" disabled={left === 0} onClick={onAdd}>
            <ShoppingBag className="h-4 w-4" aria-hidden />
            Add
          </ComicButton>
        </div>
      </div>
    </article>
  );
}

export default function ShopPage() {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const { status, data, error, reload } = useAsync(fetchProducts, []);
  const { addLine } = useCart();
  const products = data ?? [];
  const filteredProducts = useMemo(
    () => products.filter((product) => category === 'all' || product.category === category),
    [products, category],
  );

  function addProduct(product: Product) {
    const result = addLine({
      kind: 'product',
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      category: product.category,
      unitPriceCents: product.priceCents,
      stockQuantity: product.stockQuantity,
    }, 1);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(`${product.name} added to your cart.`);
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <div className="enter relative overflow-hidden border-[3px] border-ink bg-panel-yellow p-6 shadow-ink md:p-10">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full border-[3px] border-ink/20" />
        <div className="relative max-w-3xl">
          <StickerBadge tone="red">The Banduru shop</StickerBadge>
          <h1 className="mt-4 text-4xl leading-none md:text-6xl">COMICS, GEAR & GOODIES.</h1>
          <p className="mt-4 max-w-prose text-pretty text-muted-foreground">
            Browse the collection of comic books, convention merch and accessories. Product
            availability is managed by the organizers.
          </p>
          <p className="mt-3 text-xs font-medium uppercase tracking-wide">
            Online checkout is not yet available. Items can be added to your cart for now.
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <nav className="flex flex-wrap gap-2" aria-label="Filter products by category">
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              aria-pressed={category === item.id}
              className={`min-h-10 border-[3px] border-ink px-3 font-display text-xs uppercase tracking-wide transition-colors ${
                category === item.id
                  ? 'bg-ink text-paper shadow-ink-sm'
                  : 'bg-card hover:bg-secondary'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <ComicButton asChild tone="paper" size="sm">
          <Link to="/cart">
            Your cart
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </ComicButton>
      </div>

      {status === 'loading' ? (
        <div className="mt-8"><LoadingPanel label="Opening the long box" rows={4} /></div>
      ) : null}
      {status === 'error' ? (
        <ErrorPanel className="mt-8" title="The shop did not load" message={error ?? 'Something went wrong.'} onRetry={reload} />
      ) : null}
      {status === 'success' && products.length === 0 ? (
        <EmptyPanel
          className="mt-8"
          title="The shelves are empty"
          message="No products have been published yet. Check back after the organizers add items to the catalogue."
        />
      ) : null}
      {status === 'success' && products.length > 0 && filteredProducts.length === 0 ? (
        <EmptyPanel
          className="mt-8"
          title="Nothing in this aisle yet"
          message="There are no published products in this category right now."
          action={
            <ComicButton tone="paper" onClick={() => setCategory('all')}>Show everything</ComicButton>
          }
        />
      ) : null}
      {status === 'success' && filteredProducts.length > 0 ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} onAdd={() => addProduct(product)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
