import { type FormEvent, useState } from 'react';
import { ExternalLink, Plus, Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { comicInputClass, comicSelectTriggerClass, comicTextareaClass } from '@/components/comic/field-styles';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { Input } from '@/components/ui/input';
import { useAsync } from '@/hooks/use-async';
import { ApiError, adminListProducts, adminSaveProduct } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { centsToPriceInput, parsePriceToCents, slugify } from '@/lib/validation';
import type { AdminProductInput, Product, ProductCategory } from '@/types';

type ProductFormState = Omit<AdminProductInput, 'id' | 'priceCents'> & {
  id?: string;
  price: string;
};

const EMPTY_FORM: ProductFormState = {
  name: '',
  slug: '',
  category: 'comics',
  description: '',
  price: '',
  stockQuantity: 0,
  imageUrl: '',
  status: 'draft',
};

const CATEGORIES: { value: ProductCategory; label: string }[] = [
  { value: 'comics', label: 'Comic books' },
  { value: 'merch', label: 'Merch' },
  { value: 'accessories', label: 'Accessories' },
];

function formFromProduct(product: Product): ProductFormState {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    category: product.category,
    description: product.description,
    price: centsToPriceInput(product.priceCents),
    stockQuantity: product.stockQuantity,
    imageUrl: product.imageUrl,
    status: product.status,
  };
}

export default function AdminProductsPage() {
  const { status, data, error, reload } = useAsync(adminListProducts, []);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const products = data?.products ?? [];
  const editing = Boolean(form.id);

  function update<K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function beginEdit(product: Product) {
    setForm(formFromProduct(product));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d+(?:\.\d{1,2})?$/.test(form.price)) {
      toast.error('Enter a valid price with no more than two decimal places.');
      return;
    }

    setSaving(true);
    try {
      const { id, price, ...details } = form;
      const input: AdminProductInput = {
        ...details,
        ...(id ? { id } : {}),
        priceCents: parsePriceToCents(price),
      };
      await adminSaveProduct(input);
      toast.success(editing ? 'Product updated.' : 'Product created.');
      setForm(EMPTY_FORM);
      reload();
    } catch (saveError) {
      toast.error(saveError instanceof ApiError ? saveError.message : 'Could not save that product.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Shop catalogue"
        title="Products"
        description="Manage comic books, merch and accessories. Draft items stay private; published items appear in the shop."
      />

      <section className="glass-panel-sm max-w-4xl p-5 md:p-7">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center border-[3px] border-ink bg-accent shadow-ink-sm">
            {editing ? <Save className="h-5 w-5" aria-hidden /> : <Plus className="h-5 w-5" aria-hidden />}
          </span>
          <div>
            <h2 className="font-display text-xl uppercase">{editing ? 'Edit product' : 'Add a product'}</h2>
            <p className="text-xs text-muted-foreground">No products are preloaded. Add only items you intend to list.</p>
          </div>
        </div>

        <form onSubmit={saveProduct} className="mt-6 grid gap-4 md:grid-cols-2">
          <label className="space-y-1.5">
            <span className="font-display text-xs uppercase tracking-wide">Product name</span>
            <Input required minLength={2} maxLength={120} value={form.name} className={comicInputClass}
              onChange={(event) => {
                const name = event.target.value;
                setForm((current) => ({
                  ...current,
                  name,
                  slug: current.id ? current.slug : slugify(name),
                }));
              }} />
          </label>
          <label className="space-y-1.5">
            <span className="font-display text-xs uppercase tracking-wide">URL slug</span>
            <Input required minLength={2} maxLength={100} pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
              value={form.slug} className={comicInputClass} onChange={(event) => update('slug', event.target.value)} />
          </label>
          <label className="space-y-1.5">
            <span className="font-display text-xs uppercase tracking-wide">Category</span>
            <select value={form.category} className={comicSelectTriggerClass}
              onChange={(event) => update('category', event.target.value as ProductCategory)}>
              {CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="font-display text-xs uppercase tracking-wide">Price (KSh)</span>
            <Input required inputMode="decimal" placeholder="0.00" value={form.price} className={comicInputClass}
              onChange={(event) => update('price', event.target.value)} />
          </label>
          <label className="space-y-1.5">
            <span className="font-display text-xs uppercase tracking-wide">Stock quantity</span>
            <Input required type="number" min={0} max={100000} step={1} value={form.stockQuantity}
              className={comicInputClass}
              onChange={(event) => update('stockQuantity', Number(event.target.value))} />
          </label>
          <label className="space-y-1.5">
            <span className="font-display text-xs uppercase tracking-wide">Visibility</span>
            <select value={form.status} className={comicSelectTriggerClass}
              onChange={(event) => update('status', event.target.value as 'draft' | 'published')}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </label>
          <label className="space-y-1.5 md:col-span-2">
            <span className="font-display text-xs uppercase tracking-wide">Description</span>
            <textarea maxLength={4000} rows={4} value={form.description} className={comicTextareaClass}
              onChange={(event) => update('description', event.target.value)} />
          </label>
          <label className="space-y-1.5 md:col-span-2">
            <span className="font-display text-xs uppercase tracking-wide">Image URL (optional)</span>
            <Input type="url" maxLength={1000} placeholder="https://…" value={form.imageUrl} className={comicInputClass}
              onChange={(event) => update('imageUrl', event.target.value)} />
          </label>

          <div className="flex flex-wrap gap-3 pt-2 md:col-span-2">
            <ComicButton type="submit" tone="primary" disabled={saving}>
              <Save className="h-4 w-4" aria-hidden />
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create product'}
            </ComicButton>
            {editing ? (
              <ComicButton type="button" tone="paper" disabled={saving} onClick={() => setForm(EMPTY_FORM)}>
                Cancel edit
              </ComicButton>
            ) : null}
          </div>
        </form>
      </section>

      {status === 'loading' ? <LoadingPanel label="Loading product catalogue" rows={3} /> : null}
      {status === 'error' ? (
        <ErrorPanel title="Could not load products" message={error ?? 'The organizer API did not respond.'} onRetry={reload} />
      ) : null}
      {status === 'success' && products.length === 0 ? (
        <EmptyPanel title="No products yet" message="Create a product above. Published products will appear in the public shop." />
      ) : null}
      {status === 'success' && products.length > 0 ? (
        <section className="space-y-3" aria-label="All products">
          <h2 className="font-display text-xl uppercase">All products ({products.length})</h2>
          {products.map((product) => (
            <article key={product.id} className="glass-panel-sm flex flex-col gap-4 p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg">{product.name}</h3>
                  <StickerBadge tone={product.status === 'published' ? 'green' : 'ink'} flat>{product.status}</StickerBadge>
                  <StickerBadge tone="blue" flat>{product.category}</StickerBadge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatMoney(product.priceCents)} · {product.stockQuantity} in stock · /products/{product.slug}
                </p>
              </div>
              {product.status === 'published' ? (
                <ComicButton asChild tone="paper" size="sm">
                  <Link to={`/products/${encodeURIComponent(product.slug)}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" aria-hidden />
                    View
                  </Link>
                </ComicButton>
              ) : null}
              <ComicButton tone="paper" size="sm" onClick={() => beginEdit(product)}>Edit</ComicButton>
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}
