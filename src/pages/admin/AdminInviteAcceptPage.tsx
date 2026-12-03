import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ComicButton } from '@/components/comic/ComicButton';
import { ErrorPanel, LoadingPanel } from '@/components/comic/StatePanels';
import { comicInputClass } from '@/components/comic/field-styles';
import { Input } from '@/components/ui/input';
import { useAsync } from '@/hooks/use-async';
import { acceptOrganizerInvitation, ApiError, fetchOrganizerInvitation } from '@/lib/api';

export default function AdminInviteAcceptPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') ?? '';
  const invitation = useAsync(
    () => token
      ? fetchOrganizerInvitation(token)
      : Promise.reject(new Error('This invitation link is missing its token.')),
    [token],
  );
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password.length < 12) {
      setError('Use at least 12 characters for your password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await acceptOrganizerInvitation({ token, password });
      navigate('/admin', { replace: true });
    } catch (acceptError) {
      setError(acceptError instanceof ApiError ? acceptError.message : 'Could not activate this account.');
    } finally {
      setSaving(false);
    }
  }

  if (invitation.status === 'loading') {
    return <div className="mx-auto max-w-xl px-4 py-12"><LoadingPanel label="Checking your invitation" rows={2} /></div>;
  }
  if (invitation.status === 'error') {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <ErrorPanel
          title="Invitation unavailable"
          message={invitation.error}
          onRetry={invitation.reload}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 md:px-6 md:py-16">
      <section className="glass-panel border-[3px] border-ink p-6 shadow-ink md:p-9">
        <p className="inline-block border-2 border-ink bg-accent px-2 py-0.5 font-comic text-xs uppercase tracking-[0.18em] text-accent-foreground">
          Organizer invitation
        </p>
        <h1 className="mt-3 text-3xl text-balance">Set up your account</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Welcome, {invitation.data.invitation.name}. You’ll join as {invitation.data.invitation.role}.
        </p>
        <p className="mt-1 break-all text-sm">{invitation.data.invitation.email}</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block space-y-2">
            <span className="font-display text-xs uppercase">Create password</span>
            <Input
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={comicInputClass}
              disabled={saving}
            />
            <span className="block text-xs text-muted-foreground">Use at least 12 characters.</span>
          </label>
          <label className="block space-y-2">
            <span className="font-display text-xs uppercase">Confirm password</span>
            <Input
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className={comicInputClass}
              disabled={saving}
            />
          </label>
          {error ? (
            <p role="alert" className="border-2 border-ink bg-primary px-3 py-2 text-sm text-primary-foreground">
              {error}
            </p>
          ) : null}
          <ComicButton type="submit" tone="primary" size="lg" className="w-full" disabled={saving}>
            {saving ? 'Activating account…' : 'Accept invitation'}
          </ComicButton>
        </form>
        <Link to="/" className="mt-5 inline-block text-sm underline underline-offset-4">
          Back to conventions
        </Link>
      </section>
    </div>
  );
}
