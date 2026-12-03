import { ArrowLeft, ShoppingBag } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { QuantityStepper } from '@/components/comic/QuantityStepper';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { MagneticProductImage } from '@/components/shop/MagneticProductImage';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useCart } from '@/contexts/CartContext';
import { useAsync } from '@/hooks/use-async';
import { fetchProductBySlug } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { maxPurchasable, remaining } from '@/lib/inventory';

export default function ProductDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { status, data: product, error, reload } = useAsync(() => fetchProductBySlug(slug), [slug]);
  const { lines, addLine } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState<{ productId: string; index: number } | null>(null);
  const [imageViewerOpen, setImageViewerOpen] = useState(false);

  if (status === 'loading') {
    return <div className="mx-auto w-full max-w-7xl px-4 py-10 md:px-6"><LoadingPanel label="Pulling the product card" rows={4} /></div>;
  }
  if (status === 'error') {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 md:px-6">
        <ErrorPanel title="That product did not load" message={error ?? 'Something went wrong.'} onRetry={reload} />
      </div>
    );
  }
  if (!product) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-10 md:px-6">
        <EmptyPanel
          title="No such product"
          message="That product may have been unpublished or removed from the shop."
          action={<ComicButton asChild tone="primary"><Link to="/shop">Browse the shop</Link></ComicButton>}
        />
      </div>
    );
  }

  const selectedProduct = product;
  const inCart = lines.reduce(
    (sum, line) => sum + (line.kind === 'product' && line.productId === selectedProduct.id ? line.quantity : 0),
    0,
  );
  const available = remaining({ stockQuantity: selectedProduct.stockQuantity });
  const max = maxPurchasable({ stockQuantity: selectedProduct.stockQuantity }, inCart);
  const selectedImageIndex = selectedImage?.productId === selectedProduct.id ? selectedImage.index : 0;
  const selectedImageUrl = selectedProduct.imageUrls[selectedImageIndex] ?? selectedProduct.imageUrls[0];

  function handleAdd() {
    const result = addLine({
      kind: 'product',
      productId: selectedProduct.id,
      productSlug: selectedProduct.slug,
      productName: selectedProduct.name,
      category: selectedProduct.category,
      unitPriceCents: selectedProduct.priceCents,
      stockQuantity: selectedProduct.stockQuantity,
    }, quantity);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(`${result.added} × ${selectedProduct.name} added to your cart.`);
    setQuantity(1);
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-12">
      <Link to="/shop" className="inline-flex items-center gap-2 text-sm underline-offset-4 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Back to the shop
      </Link>
      <div className="mt-6 grid gap-8 md:grid-cols-2 md:items-start xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.95fr)_minmax(15rem,0.75fr)]">
        <div className="space-y-3">
          <div className="ink-panel overflow-hidden bg-secondary">
            {selectedImageUrl ? (
              <button
                type="button"
                aria-label={`View ${selectedProduct.name} image full size`}
                onClick={() => setImageViewerOpen(true)}
                className="block w-full cursor-zoom-in text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
              >
                <MagneticProductImage
                  src={selectedImageUrl}
                  alt={selectedProduct.name}
                  className="aspect-square w-full"
                />
              </button>
            ) : (
              <div className="flex aspect-square items-center justify-center bg-panel-yellow p-8 text-center">
                <span className="font-display text-4xl uppercase leading-none md:text-6xl">{selectedProduct.name}</span>
              </div>
            )}
          </div>
          {selectedProduct.imageUrls.length > 1 ? (
            <div className="flex flex-wrap gap-3" role="group" aria-label="Product images">
              {selectedProduct.imageUrls.map((imageUrl, index) => (
                <button
                  key={`${imageUrl}-${index}`}
                  type="button"
                  aria-label={`Show product image ${index + 1}`}
                  aria-pressed={index === selectedImageIndex}
                  onClick={() => setSelectedImage({ productId: selectedProduct.id, index })}
                  className={`h-20 w-20 overflow-hidden border-[3px] border-ink ${
                    index === selectedImageIndex ? 'ring-4 ring-ring/50' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={imageUrl} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-8 md:col-start-2 xl:contents">
          <div className="glass-panel p-6 md:p-8">
            <StickerBadge tone="blue">{selectedProduct.category}</StickerBadge>
            <h1 className="mt-4 text-4xl leading-none md:text-5xl">{selectedProduct.name}</h1>
            <p className="mt-4 font-display text-2xl">{formatMoney(selectedProduct.priceCents)}</p>
            <p className="mt-4 whitespace-pre-wrap text-pretty text-muted-foreground">
              {selectedProduct.description || 'A new addition to the Banduru collection.'}
            </p>
          </div>
          <div className="glass-panel p-6 md:p-8">
            <h2 className="font-display text-2xl uppercase">Add to cart</h2>
            <p className={`mt-3 text-sm ${available ? 'text-muted-foreground' : 'font-semibold text-primary'}`}>
              {available ? `${available} in stock` : 'Currently sold out'}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <QuantityStepper
                value={quantity}
                max={Math.max(1, max)}
                min={1}
                label={selectedProduct.name}
                disabled={max === 0}
                onChange={setQuantity}
              />
              <ComicButton size="lg" tone="primary" disabled={max === 0} onClick={handleAdd}>
                <ShoppingBag className="h-4 w-4" aria-hidden />
                Add to cart
              </ComicButton>
            </div>
            <p className="mt-4 text-xs text-pretty text-muted-foreground">
              Checkout is not yet available while secure payment processing is being configured.
            </p>
          </div>
        </div>
      </div>
      <Dialog open={imageViewerOpen} onOpenChange={setImageViewerOpen}>
        <DialogContent className="flex h-[90dvh] w-[calc(100%-1rem)] max-w-6xl flex-col items-center justify-center overflow-hidden border-[3px] border-ink bg-black/95 p-3 text-white sm:p-6">
          <DialogTitle className="sr-only">{selectedProduct.name} full-size image</DialogTitle>
          {selectedImageUrl ? (
            <img
              src={selectedImageUrl}
              alt={`${selectedProduct.name} full-size`}
              className="max-h-[85dvh] max-w-full object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
