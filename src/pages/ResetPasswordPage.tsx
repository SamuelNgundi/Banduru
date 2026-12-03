import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError, resetCustomerPassword } from '@/lib/api';
import { ComicButton } from '@/components/comic/ComicButton';
import { comicInputClass } from '@/components/comic/field-styles';
import { Input } from '@/components/ui/input';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!token) {
      setError('This password reset link is missing its token.');
      return;
    }
    if (password.length < 12) {
      setError('Use at least 12 characters for your new password.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await resetCustomerPassword(token, password);
      navigate('/account', { replace: true });
    } catch (resetError) {
      setError(resetError instanceof ApiError ? resetError.message : 'Could not reset the password.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 md:px-6 md:py-16">
      <section className="glass-panel border-[3px] border-ink p-6 shadow-ink md:p-9">
        <h1 className="text-3xl text-balance">Choose a new password</h1>
        <p className="mt-2 text-sm text-muted-foreground">Use at least 12 characters. This reset link expires after one hour.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block space-y-2">
            <span className="font-display text-xs uppercase">New password</span>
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
          {error ? <p role="alert" className="border-2 border-ink bg-primary px-3 py-2 text-sm text-primary-foreground">{error}</p> : null}
          <ComicButton type="submit" tone="primary" size="lg" className="w-full" disabled={saving || !token}>
            {saving ? 'Updating password…' : 'Reset password'}
          </ComicButton>
        </form>
        {!token ? <p className="mt-4 text-sm">Request a new link from <Link to="/login" className="underline">sign in</Link>.</p> : null}
      </section>
    </div>
  );
}
