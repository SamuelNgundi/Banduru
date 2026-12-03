import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';
import { ExternalLink, ImagePlus, Plus, Save, Trash2, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { comicInputClass, comicSelectTriggerClass, comicTextareaClass } from '@/components/comic/field-styles';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { Input } from '@/components/ui/input';
import { useAsync } from '@/hooks/use-async';
import { ApiError, adminListProducts, adminSaveProduct, type AdminProductImageInput } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { centsToPriceInput, parsePriceToCents, slugify } from '@/lib/validation';
import type { Product, ProductCategory } from '@/types';

const MAX_PRODUCT_IMAGES = 8;
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

type ProductImageDraft =
  | { id: string; type: 'url'; url: string }
  | { id: string; type: 'upload'; file: File; previewUrl: string };

type ProductFormState = {
  id?: string;
  name: string;
  slug: string;
  category: ProductCategory;
  description: string;
  price: string;
  stockQuantity: number;
  status: 'draft' | 'published';
  images: ProductImageDraft[];
};

const EMPTY_FORM: ProductFormState = {
  name: '',
  slug: '',
  category: 'comics',
  description: '',
  price: '',
  stockQuantity: 0,
  status: 'draft',
  images: [],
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
    status: product.status,
    images: product.imageUrls.map((url) => ({
      id: crypto.randomUUID(),
      type: 'url',
      url,
    })),
  };
}

export default function AdminProductsPage() {
  const { status, data, error, reload } = useAsync(adminListProducts, []);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const products = data?.products ?? [];
  const editing = Boolean(form.id);
  const imageObjectUrls = useRef(new Set<string>());

  useEffect(() => () => {
    for (const url of imageObjectUrls.current) URL.revokeObjectURL(url);
    imageObjectUrls.current.clear();
  }, []);

  function releaseImagePreviews(images: ProductImageDraft[]) {
    for (const image of images) {
      if (image.type !== 'upload') continue;
      URL.revokeObjectURL(image.previewUrl);
      imageObjectUrls.current.delete(image.previewUrl);
    }
  }

  function addImageUrl() {
    if (form.images.length >= MAX_PRODUCT_IMAGES) {
      toast.error(`Products can have up to ${MAX_PRODUCT_IMAGES} images.`);
      return;
    }
    setForm((current) => ({
      ...current,
      images: [...current.images, { id: crypto.randomUUID(), type: 'url', url: '' }],
    }));
  }

  function addImageFiles(fileList: FileList) {
    const files = Array.from(fileList);
    const invalidType = files.find((file) => !ACCEPTED_IMAGE_TYPES.includes(file.type));
    if (invalidType) {
      toast.error('Use JPEG, PNG, WebP or GIF image files.');
      return;
    }
    if (files.some((file) => file.size > MAX_IMAGE_SIZE_BYTES)) {
      toast.error('Each image must be 5 MB or smaller.');
      return;
    }
    if (form.images.length + files.length > MAX_PRODUCT_IMAGES) {
      toast.error(`Products can have up to ${MAX_PRODUCT_IMAGES} images.`);
      return;
    }

    const uploadedImages = files.map((file): ProductImageDraft => {
      const previewUrl = URL.createObjectURL(file);
      imageObjectUrls.current.add(previewUrl);
      return { id: crypto.randomUUID(), type: 'upload', file, previewUrl };
    });
    setForm((current) => ({ ...current, images: [...current.images, ...uploadedImages] }));
  }

  function handleImageFilesChange(event: ChangeEvent<HTMLInputElement>) {
    if (event.currentTarget.files) addImageFiles(event.currentTarget.files);
    event.currentTarget.value = '';
  }

  function removeImage(imageId: string) {
    const image = form.images.find((item) => item.id === imageId);
    if (image) releaseImagePreviews([image]);
    setForm((current) => ({
      ...current,
      images: current.images.filter((item) => item.id !== imageId),
    }));
  }

  function update<K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function beginEdit(product: Product) {
    releaseImagePreviews(form.images);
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
      const { id, price, images, ...details } = form;
      await adminSaveProduct({
        ...details,
        ...(id ? { id } : {}),
        priceCents: parsePriceToCents(price),
        images: images.flatMap<AdminProductImageInput>((image) => {
          if (image.type === 'upload') return [{ type: 'upload' as const, file: image.file }];
          const url = image.url.trim();
          return url ? [{ type: 'url' as const, url }] : [];
        }),
      });
      toast.success(editing ? 'Product updated.' : 'Product created.');
      releaseImagePreviews(form.images);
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
          <section className="space-y-3 md:col-span-2" aria-labelledby="product-images-heading">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 id="product-images-heading" className="font-display text-xs uppercase tracking-wide">
                  Product images ({form.images.length}/{MAX_PRODUCT_IMAGES})
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Add image links, upload image files, or mix both. JPEG, PNG, WebP and GIF; up to 5 MB each.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ComicButton type="button" tone="paper" size="sm" onClick={addImageUrl}
                  disabled={saving || form.images.length >= MAX_PRODUCT_IMAGES}>
                  <ImagePlus className="h-4 w-4" aria-hidden />
                  Add image link
                </ComicButton>
                <label className="stamp inline-flex min-h-9 cursor-pointer items-center justify-center gap-2 border-[3px] border-ink bg-card px-3 font-display text-[11px] uppercase shadow-ink hover:bg-secondary has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50">
                  <Upload className="h-4 w-4" aria-hidden />
                  Upload files
                  <input
                    type="file"
                    accept={ACCEPTED_IMAGE_TYPES.join(',')}
                    multiple
                    disabled={saving || form.images.length >= MAX_PRODUCT_IMAGES}
                    onChange={handleImageFilesChange}
                    className="sr-only"
                    aria-label="Upload product images"
                  />
                </label>
              </div>
            </div>
            {form.images.length > 0 ? (
              <ol className="grid gap-3 sm:grid-cols-2">
                {form.images.map((image, index) => (
                  <li key={image.id} className="flex min-w-0 items-center gap-3 border-2 border-ink/30 bg-card p-2">
                    <div className="h-16 w-16 shrink-0 overflow-hidden border-2 border-ink bg-secondary">
                      {image.type === 'upload' ? (
                        <img src={image.previewUrl} alt="" className="h-full w-full object-cover" />
                      ) : image.url ? (
                        <img src={image.url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-[10px]">Image {index + 1}</span>
                      )}
                    </div>
                    {image.type === 'url' ? (
                      <Input
                        type="url"
                        maxLength={1000}
                        placeholder="https://example.com/image.jpg"
                        value={image.url}
                        disabled={saving}
                        className={comicInputClass}
                        aria-label={`Image ${index + 1} URL`}
                        onChange={(event) => {
                          const url = event.target.value;
                          setForm((current) => ({
                            ...current,
                            images: current.images.map((item) =>
                              item.id === image.id && item.type === 'url' ? { ...item, url } : item,
                            ),
                          }));
                        }}
                      />
                    ) : (
                      <span className="min-w-0 flex-1 truncate text-sm" title={image.file.name}>
                        {image.file.name}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove image ${index + 1}`}
                      disabled={saving}
                      onClick={() => removeImage(image.id)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-ink bg-card hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ol>
            ) : null}
          </section>

          <div className="flex flex-wrap gap-3 pt-2 md:col-span-2">
            <ComicButton type="submit" tone="primary" disabled={saving}>
              <Save className="h-4 w-4" aria-hidden />
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create product'}
            </ComicButton>
            {editing ? (
              <ComicButton type="button" tone="paper" disabled={saving} onClick={() => {
                releaseImagePreviews(form.images);
                setForm(EMPTY_FORM);
              }}>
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
              {product.imageUrls[0] ? (
                <img src={product.imageUrls[0]} alt="" className="h-16 w-16 shrink-0 border-2 border-ink object-cover" />
              ) : null}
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
