import { useEffect, useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ComicButton } from '@/components/comic/ComicButton';
import { ApiError, previewTicketEmail, sendTicketEmail } from '@/lib/api';
import type { TicketEmailPreview } from '@/types';

interface EmailTicketsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string;
}

/**
 * Shows the exact confirmation email before it is sent. The message is built
 * server-side from the order record; this dialog only displays it and asks for
 * one explicit confirmation.
 */
export function EmailTicketsDialog({
  open,
  onOpenChange,
  orderNumber,
}: EmailTicketsDialogProps) {
  const [preview, setPreview] = useState<TicketEmailPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sentTo, setSentTo] = useState('');

  useEffect(() => {
    if (!open) return;
    setSentTo('');
    setError('');
    setPreview(null);
    let cancelled = false;
    setLoading(true);
    previewTicketEmail(orderNumber)
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Could not build the email preview.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, orderNumber]);

  async function handleSend() {
    if (!preview || sending) return;
    setSending(true);
    setError('');
    try {
      const result = await sendTicketEmail(orderNumber);
      setSentTo(result.to);
      toast.success('Confirmation sent', { description: `Tickets emailed to ${result.to}.` });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The email could not be sent.');
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto md:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl uppercase tracking-[0.04em]">
            Email your tickets
          </DialogTitle>
          <DialogDescription className="text-pretty">
            The confirmation is sent from the Banduru mailbox. Check the recipient and message before
            sending — it goes out once.
          </DialogDescription>
        </DialogHeader>

        {loading ? <p className="text-sm text-muted-foreground">Building the preview…</p> : null}

        {preview ? (
          <div className="space-y-3">
            <div>
              <p className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                To
              </p>
              <p className="break-words text-sm font-medium">{preview.to}</p>
            </div>
            <div>
              <p className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                Subject
              </p>
              <p className="break-words text-sm font-medium">{preview.subject}</p>
            </div>
            <div>
              <p className="font-comic text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                Message
              </p>
              <pre className="mt-1 max-h-64 overflow-y-auto whitespace-pre-wrap break-words border-2 border-ink bg-card p-3 font-mono text-xs leading-relaxed">
                {preview.body}
              </pre>
            </div>
          </div>
        ) : null}

        {sentTo ? (
          <p className="flex items-start gap-2 border-2 border-ink bg-secondary px-3 py-2 text-sm">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>Sent to {sentTo}. It may take a minute to arrive.</span>
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="border-2 border-ink bg-destructive px-3 py-2 text-sm text-destructive-foreground"
          >
            {error}
          </p>
        ) : null}

        <DialogFooter className="gap-2">
          <ComicButton tone="paper" onClick={() => onOpenChange(false)}>
            {sentTo ? 'Close' : 'Cancel'}
          </ComicButton>
          {!sentTo ? (
            <ComicButton tone="accent" onClick={handleSend} disabled={!preview || sending}>
              <Send className="h-4 w-4" aria-hidden />
              {sending ? 'Sending…' : 'Send confirmation'}
            </ComicButton>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
