import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  ApiError,
  adminDeleteTier,
  adminListEvents,
  adminSaveEvent,
  adminSaveTier,
} from '@/lib/api';
import { useAsync } from '@/hooks/use-async';
import { formatMoney, toDateTimeLocal } from '@/lib/format';
import { remaining } from '@/lib/inventory';
import {
  centsToPriceInput,
  eventFormSchema,
  parsePriceToCents,
  slugify,
  tierFormSchema,
  type EventFormValues,
  type TierFormValues,
} from '@/lib/validation';
import type { AdminEvent, AdminEventInput, AdminTierInput, TicketTier } from '@/types';
import { ComicButton } from '@/components/comic/ComicButton';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { StickerBadge } from '@/components/comic/StickerBadge';
import { EmptyPanel, ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { comicInputClass, comicSelectTriggerClass, comicTextareaClass } from '@/components/comic/field-styles';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Australia/Sydney',
  'UTC',
];

const ACCENTS: Array<{ value: AdminEventInput['accent']; label: string }> = [
  { value: 'red', label: 'Ink red' },
  { value: 'blue', label: 'Cobalt' },
  { value: 'yellow', label: 'Highlighter' },
  { value: 'green', label: 'Acid green' },
  { value: 'purple', label: 'Grape' },
];

function eventDefaults(event?: AdminEvent): EventFormValues {
  if (!event) {
    return {
      title: '',
      slug: '',
      tagline: '',
      description: '',
      venue: '',
      city: '',
      timezone: 'America/New_York',
      startsAt: '',
      endsAt: '',
      imageUrls: [],
      accent: 'red',
      status: 'draft',
    };
  }
  return {
    title: event.title,
    slug: event.slug,
    tagline: event.tagline,
    description: event.description,
    venue: event.venue,
    city: event.city,
    timezone: event.timezone,
    startsAt: toDateTimeLocal(event.startsAt, event.timezone),
    endsAt: toDateTimeLocal(event.endsAt, event.timezone),
    imageUrls: event.imageUrls?.length
      ? event.imageUrls.map((url) => ({ url }))
      : event.heroImageUrl
        ? [{ url: event.heroImageUrl }]
        : [],
    accent: event.accent,
    status: event.status,
  };
}

interface TierDialogProps {
  eventId: string;
  tier: TicketTier | null;
  nextSortOrder: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

function TierDialog({ eventId, tier, nextSortOrder, open, onOpenChange, onSaved }: TierDialogProps) {
  const [saving, setSaving] = useState(false);
  const form = useForm<TierFormValues>({
    resolver: zodResolver(tierFormSchema),
    defaultValues: {
      name: tier?.name ?? '',
      description: tier?.description ?? '',
      price: tier ? centsToPriceInput(tier.priceCents) : '',
      capacity: tier ? String(tier.capacity) : '',
      kind: tier?.kind ?? 'admission',
    },
  });

  async function onSubmit(values: TierFormValues) {
    const capacity = Number(values.capacity);
    if (tier && capacity < tier.sold) {
      form.setError('capacity', {
        message: `${tier.sold} already sold. Capacity cannot drop below that.`,
      });
      return;
    }

    setSaving(true);
    try {
      const payload: AdminTierInput = {
        id: tier?.id,
        eventId,
        name: values.name,
        description: values.description,
        priceCents: parsePriceToCents(values.price),
        capacity,
        kind: values.kind,
        sortOrder: tier?.sortOrder ?? nextSortOrder,
      };
      await adminSaveTier(payload);
      toast.success(tier ? 'Tier updated.' : 'Tier added.');
      onOpenChange(false);
      onSaved();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Could not save that tier.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto border-[3px] border-ink bg-card/90 backdrop-blur-xl md:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{tier ? 'Edit tier' : 'New tier'}</DialogTitle>
          <DialogDescription className="text-pretty">
            Capacity is total seats for this tier. It can never go below the number already sold.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tier name</FormLabel>
                  <FormControl>
                    <Input placeholder="Weekend pass" className={comicInputClass} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Both days, priority panel seating."
                      className={comicTextareaClass}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Price (KES)</FormLabel>
                    <FormControl>
                      <Input inputMode="decimal" placeholder="45.00" className={comicInputClass} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="capacity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Capacity</FormLabel>
                    <FormControl>
                      <Input inputMode="numeric" placeholder="120" className={comicInputClass} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="kind"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className={comicSelectTriggerClass}>
                        <SelectValue placeholder="Pick a type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="rounded-none border-2 border-ink">
                      <SelectItem value="admission">Admission</SelectItem>
                      <SelectItem value="addon">Add-on</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="gap-2 pt-2">
              <ComicButton type="button" tone="paper" onClick={() => onOpenChange(false)}>
                Cancel
              </ComicButton>
              <ComicButton type="submit" tone="primary" disabled={saving}>
                {saving ? 'Saving…' : tier ? 'Save tier' : 'Add tier'}
              </ComicButton>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function EventEditor({ event, onSaved }: { event?: AdminEvent; onSaved: () => void }) {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [tiers, setTiers] = useState<TicketTier[]>(event?.tiers ?? []);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<TicketTier | null>(null);

  useEffect(() => {
    setTiers(event?.tiers ?? []);
  }, [event]);

  const form = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: eventDefaults(event),
  });
  const imageFields = useFieldArray({ control: form.control, name: 'imageUrls' });

  async function onSubmit(values: EventFormValues) {
    setSaving(true);
    try {
      const imageUrls = [...new Set(values.imageUrls.map(({ url }) => url.trim()).filter(Boolean))];
      const payload: AdminEventInput = {
        id: event?.id,
        title: values.title,
        slug: values.slug,
        tagline: values.tagline,
        description: values.description,
        venue: values.venue,
        city: values.city,
        timezone: values.timezone,
        startsAt: new Date(values.startsAt).toISOString(),
        endsAt: new Date(values.endsAt).toISOString(),
        heroImageUrl: imageUrls[0] ?? '',
        imageUrls,
        accent: values.accent,
        status: values.status,
      };
      const result = await adminSaveEvent(payload);
      toast.success(event ? 'Event updated.' : 'Event created. Add a tier next.');
      if (event) {
        onSaved();
      } else {
        navigate(`/admin/events/${result.eventId}`, { replace: true });
      }
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Could not save that event.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteTier(tier: TicketTier) {
    try {
      await adminDeleteTier(tier.id);
      toast.success(`${tier.name} removed.`);
      onSaved();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Could not delete that tier.');
    }
  }

  const totalCapacity = tiers.reduce((sum, tier) => sum + tier.capacity, 0);
  const totalSold = tiers.reduce((sum, tier) => sum + tier.sold, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 text-sm underline-offset-4 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          All events
        </Link>
        {event ? (
          <ComicButton asChild tone="paper" size="sm">
            <Link to={`/events/${event.slug}`} target="_blank" rel="noreferrer">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              View public page
            </Link>
          </ComicButton>
        ) : null}
      </div>

      <SectionHeading
        eyebrow={event ? 'Editing' : 'New event'}
        title={event ? event.title : 'Create a convention'}
        description={
          event
            ? 'Update the listing, then manage tiers below. Public pages refresh immediately.'
            : 'Save the basics first. You can add ticket tiers right after.'
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6" noValidate>
          <section className="glass-panel p-5">
            <h2 className="text-lg text-balance">Listing</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Title</FormLabel>
                    <FormControl>
                      <Input placeholder="Neo Tokyo Comic Con" className={comicInputClass} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="slug"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>URL slug</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input placeholder="neo-tokyo-comic-con" className={comicInputClass} {...field} />
                      </FormControl>
                      <ComicButton
                        type="button"
                        tone="paper"
                        size="sm"
                        className="shrink-0"
                        onClick={() =>
                          form.setValue('slug', slugify(form.getValues('title')), {
                            shouldValidate: true,
                          })
                        }
                      >
                        Auto
                      </ComicButton>
                    </div>
                    <FormDescription className="text-xs">/events/{field.value || 'your-slug'}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="tagline"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tagline</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Three days of ink, mecha and midnight ramen."
                        className={comicInputClass}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="What happens at this convention?"
                        className={`${comicTextareaClass} min-h-32`}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="space-y-3 md:col-span-2">
                <div>
                  <h3 className="font-display text-sm uppercase">Convention images</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    The first image is the cover. Add up to seven more images for the convention gallery.
                  </p>
                </div>
                {imageFields.fields.map((image, index) => (
                  <div key={image.id} className="flex items-start gap-2">
                    <FormField
                      control={form.control}
                      name={`imageUrls.${index}.url`}
                      render={({ field }) => (
                        <FormItem className="min-w-0 flex-1">
                          <FormLabel>{index === 0 ? 'Cover image URL' : `Gallery image ${index + 1} URL`}</FormLabel>
                          <FormControl>
                            <Input
                              type="url"
                              placeholder="https://images.example.com/convention.jpg"
                              className={comicInputClass}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <button
                      type="button"
                      aria-label={`Remove convention image ${index + 1}`}
                      onClick={() => imageFields.remove(index)}
                      className="mt-8 inline-flex h-10 w-10 shrink-0 items-center justify-center border-2 border-ink bg-card hover:bg-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                ))}
                <ComicButton
                  type="button"
                  size="sm"
                  tone="paper"
                  disabled={imageFields.fields.length >= 8}
                  onClick={() => imageFields.append({ url: '' })}
                >
                  <Plus className="h-4 w-4" aria-hidden />
                  Add convention image
                </ComicButton>
              </div>
            </div>
          </section>

          <section className="glass-panel p-5">
            <h2 className="text-lg text-balance">Where and when</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="venue"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Venue</FormLabel>
                    <FormControl>
                      <Input placeholder="Pier 42 Expo Hall" className={comicInputClass} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="city"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>City</FormLabel>
                    <FormControl>
                      <Input placeholder="New York, NY" className={comicInputClass} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="timezone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Timezone</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className={comicSelectTriggerClass}>
                          <SelectValue placeholder="Pick a timezone" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-64 rounded-none border-2 border-ink">
                        {TIMEZONES.map((zone) => (
                          <SelectItem key={zone} value={zone}>
                            {zone}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="hidden md:block" />
              <FormField
                control={form.control}
                name="startsAt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Doors open</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" className={comicInputClass} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="endsAt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Doors close</FormLabel>
                    <FormControl>
                      <Input type="datetime-local" className={comicInputClass} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </section>

          <section className="glass-panel p-5">
            <h2 className="text-lg text-balance">Presentation</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="accent"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Accent</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className={comicSelectTriggerClass}>
                          <SelectValue placeholder="Pick an accent" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="rounded-none border-2 border-ink">
                        {ACCENTS.map((accent) => (
                          <SelectItem key={accent.value} value={accent.value}>
                            {accent.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className={comicSelectTriggerClass}>
                          <SelectValue placeholder="Pick a status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="rounded-none border-2 border-ink">
                        <SelectItem value="draft">Draft — hidden from the board</SelectItem>
                        <SelectItem value="published">Published — on sale</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <ComicButton type="submit" tone="primary" size="lg" disabled={saving}>
              {saving ? 'Saving…' : event ? 'Save changes' : 'Create event'}
            </ComicButton>
            <ComicButton asChild tone="paper" size="lg">
              <Link to="/admin">Cancel</Link>
            </ComicButton>
          </div>
        </form>
      </Form>

      {event ? (
        <section aria-labelledby="tiers-heading" className="glass-panel p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="tiers-heading" className="text-lg text-balance">
                Ticket tiers
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {totalSold} sold of {totalCapacity} seats across {tiers.length}{' '}
                {tiers.length === 1 ? 'tier' : 'tiers'}.
              </p>
            </div>
            <ComicButton
              tone="primary"
              size="sm"
              onClick={() => {
                setEditingTier(null);
                setDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Add tier
            </ComicButton>
          </div>

          {tiers.length === 0 ? (
            <p className="mt-4 border-2 border-dashed border-ink/40 p-4 text-sm text-muted-foreground">
              No tiers yet. Add at least one so the public page can sell tickets.
            </p>
          ) : (
            <div className="mt-4 w-full max-w-full overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="border-b-[3px] border-ink text-left">
                    <th className="whitespace-nowrap px-2 py-2 font-comic text-[10px] uppercase tracking-[0.14em]">
                      Tier
                    </th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                      Price
                    </th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                      Capacity
                    </th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                      Sold
                    </th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                      Left
                    </th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-comic text-[10px] uppercase tracking-[0.14em]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tiers.map((tier) => (
                    <tr key={tier.id} className="border-b-2 border-ink/15">
                      <td className="whitespace-nowrap px-2 py-3">
                        <span className="font-medium">{tier.name}</span>
                        {tier.kind === 'addon' ? (
                          <span className="ml-2 border border-ink px-1 text-[10px] uppercase">Add-on</span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 text-right">
                        {formatMoney(tier.priceCents)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 text-right">{tier.capacity}</td>
                      <td className="whitespace-nowrap px-2 py-3 text-right">{tier.sold}</td>
                      <td className="whitespace-nowrap px-2 py-3 text-right">
                        <span className={remaining(tier) === 0 ? 'font-semibold text-primary' : ''}>
                          {remaining(tier)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTier(tier);
                              setDialogOpen(true);
                            }}
                            aria-label={`Edit ${tier.name}`}
                            className="flex h-9 w-9 items-center justify-center border-2 border-ink bg-card transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                          </button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Delete ${tier.name}`}
                                className="flex h-9 w-9 items-center justify-center border-2 border-ink bg-card transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                              </button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="max-w-[calc(100%-2rem)] border-[3px] border-ink bg-card/90 backdrop-blur-xl md:max-w-lg">
                              <AlertDialogHeader>
                                <AlertDialogTitle className="font-display text-xl">
                                  Delete {tier.name}?
                                </AlertDialogTitle>
                                <AlertDialogDescription className="text-pretty">
                                  {tier.sold > 0
                                    ? `${tier.sold} tickets are already sold on this tier. Deleting it would orphan those tickets.`
                                    : 'This tier has no sales yet, so it is safe to remove.'}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel className="rounded-none border-2 border-ink">
                                  Cancel
                                </AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => handleDeleteTier(tier)}
                                  className="rounded-none border-2 border-ink bg-primary text-primary-foreground hover:bg-primary/90"
                                >
                                  Delete tier
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StickerBadge tone="yellow" flat>
              Rule
            </StickerBadge>
            Capacity can never be set below the number of tickets already sold.
          </p>
        </section>
      ) : null}

      {event ? (
        <TierDialog
          key={editingTier?.id ?? 'new-tier'}
          eventId={event.id}
          tier={editingTier}
          nextSortOrder={tiers.length}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          onSaved={onSaved}
        />
      ) : null}
    </div>
  );
}

export default function AdminEventEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const { status, data, error, reload } = useAsync(adminListEvents, []);
  const event = isNew ? undefined : data?.find((item) => item.id === id);

  if (status === 'loading') {
    return <LoadingPanel label="Loading the editor" rows={5} />;
  }

  if (status === 'error') {
    return (
      <ErrorPanel
        title="Could not open the editor"
        message={error ?? 'The organizer API did not respond.'}
        onRetry={reload}
      />
    );
  }

  if (!isNew && !event) {
    return (
      <EmptyPanel
        title="Event not found"
        message="That event may have been deleted. Head back to the list to pick another."
        action={
          <ComicButton asChild tone="primary">
            <Link to="/admin">Back to events</Link>
          </ComicButton>
        }
      />
    );
  }

  return <EventEditor event={event} onSaved={reload} />;
}
