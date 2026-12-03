import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { ComicButton } from '@/components/comic/ComicButton';
import { comicInputClass } from '@/components/comic/field-styles';
import { Input } from '@/components/ui/input';
import { ApiError, adminLogin, type OrganizerIdentity } from '@/lib/api';
import { cn } from '@/lib/utils';

/**
 * Organizer sign-in screen shown before the console renders. Attendees never
 * see this unless they guess the /admin URL.
 */
export function AdminGate({ onUnlock }: { onUnlock: (user: OrganizerIdentity) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Enter your organizer email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const { user } = await adminLogin({ email, password });
      setError('');
      onUnlock(user);
    } catch (loginError) {
      setError(loginError instanceof ApiError
        ? loginError.message
        : 'Could not reach the organizer service. Try again.');
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center bg-background px-4 py-16">
      <div aria-hidden className="page-atmosphere" />
      <div className="glass-panel relative z-10 w-full max-w-md border-[3px] border-ink p-6 shadow-ink md:p-8">
        <span className="inline-flex h-12 w-12 items-center justify-center border-[3px] border-ink bg-accent text-accent-foreground shadow-ink-sm">
          <LockKeyhole className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="mt-4 font-display text-2xl uppercase tracking-[0.04em] text-balance">
          Organizer access
        </h1>
        <p className="mt-2 max-w-prose text-sm text-pretty text-muted-foreground">
          Sign in with your organizer account. Attendees can keep browsing and buying tickets
          without an organizer account.
        </p>

        <form onSubmit={handleSubmit} className="mt-6" noValidate>
          <label htmlFor="admin-email" className="font-comic text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            Organizer email
          </label>
          <Input
            id="admin-email"
            name="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            autoFocus
            value={email}
            disabled={submitting}
            onChange={(event) => {
              setEmail(event.target.value);
              if (error) setError('');
            }}
            className={cn('mt-2', comicInputClass)}
          />
          <label
            htmlFor="admin-password"
            className="mt-4 block font-comic text-[11px] uppercase tracking-[0.16em] text-muted-foreground"
          >
            Password
          </label>
          <Input
            id="admin-password"
            name="password"
            type="password"
            autoComplete="current-password"
            spellCheck={false}
            value={password}
            disabled={submitting}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError('');
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'admin-password-error' : undefined}
            className={cn('mt-2', comicInputClass)}
          />
          {error ? (
            <p
              id="admin-password-error"
              role="alert"
              className="mt-2 border-2 border-ink bg-destructive px-2 py-1 text-xs font-medium text-destructive-foreground"
            >
              {error}
            </p>
          ) : null}
          <ComicButton type="submit" tone="accent" size="md" className="mt-4 w-full" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </ComicButton>
        </form>

        <Link
          to="/"
          className="mt-4 inline-flex min-h-11 items-center gap-1.5 font-comic text-[11px] uppercase tracking-[0.14em] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Back to conventions
        </Link>
      </div>
    </div>
  );
}
