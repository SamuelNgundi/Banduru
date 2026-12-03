import { CalendarClock, RotateCcw, Save } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { comicInputClass } from '@/components/comic/field-styles';
import { SectionHeading } from '@/components/comic/SectionHeading';
import { ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { Input } from '@/components/ui/input';
import { useAsync } from '@/hooks/use-async';
import { ApiError, adminSaveCountdownTarget, fetchCountdownTarget } from '@/lib/api';
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/format';

const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function toLocalInput(iso: string | null) {
  return iso ? toDateTimeLocal(iso, localTimeZone) : '';
}

export default function AdminCountdownPage() {
  const { status, data, error, reload } = useAsync(fetchCountdownTarget, []);
  const [targetValue, setTargetValue] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (status === 'success') setTargetValue(toLocalInput(data.targetAt));
  }, [data, status]);

  async function saveTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetAt = fromDateTimeLocal(targetValue);
    if (!targetAt) {
      toast.error('Choose a valid countdown date and time.');
      return;
    }
    if (new Date(targetAt).getTime() <= Date.now()) {
      toast.error('Choose a future date and time.');
      return;
    }

    setSaving(true);
    try {
      await adminSaveCountdownTarget(targetAt);
      toast.success('Homepage countdown updated.');
      reload();
    } catch (saveError) {
      toast.error(saveError instanceof ApiError ? saveError.message : 'Could not save the countdown.');
    } finally {
      setSaving(false);
    }
  }

  async function resetTarget() {
    setSaving(true);
    try {
      await adminSaveCountdownTarget(null);
      toast.success('Countdown now follows the next upcoming event.');
      setTargetValue('');
      reload();
    } catch (saveError) {
      toast.error(saveError instanceof ApiError ? saveError.message : 'Could not reset the countdown.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeading
        eyebrow="Homepage"
        title="Countdown"
        description="Set a custom countdown target, or return to automatically counting down to the next upcoming event."
      />

      {status === 'loading' ? <LoadingPanel label="Loading countdown setting" rows={1} /> : null}
      {status === 'error' ? (
        <ErrorPanel
          title="Could not load countdown settings"
          message={error ?? 'The organizer API did not respond.'}
          onRetry={reload}
        />
      ) : null}

      {status === 'success' ? (
        <section className="glass-panel-sm max-w-2xl p-5 md:p-7">
          <div className="flex items-start gap-3">
            <CalendarClock className="mt-1 h-5 w-5 shrink-0" aria-hidden />
            <div>
              <h3 className="font-display text-lg uppercase">Custom target date and time</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                The homepage countdown will use this time instead of the next event’s start. The
                time is interpreted in your local timezone ({localTimeZone}).
              </p>
            </div>
          </div>

          <form onSubmit={saveTarget} className="mt-6 space-y-4">
            <label htmlFor="countdown-target" className="block font-display text-xs uppercase tracking-wide">
              Countdown target
            </label>
            <Input
              id="countdown-target"
              type="datetime-local"
              required
              value={targetValue}
              onChange={(event) => setTargetValue(event.target.value)}
              className={comicInputClass}
              disabled={saving}
            />
            <p className="text-xs text-muted-foreground">
              {data.targetAt
                ? `A custom target is active: ${new Intl.DateTimeFormat('en-KE', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: localTimeZone,
                  }).format(new Date(data.targetAt))}.`
                : 'No custom target is active; the homepage follows the next upcoming published event.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <ComicButton type="submit" tone="primary" disabled={saving || status !== 'success'}>
                <Save className="h-4 w-4" aria-hidden />
                Save countdown
              </ComicButton>
              <ComicButton
                type="button"
                tone="paper"
                onClick={resetTarget}
                disabled={saving || !data.targetAt}
              >
                <RotateCcw className="h-4 w-4" aria-hidden />
                Use next event
              </ComicButton>
            </div>
          </form>
        </section>
      ) : null}
    </div>
  );
}
