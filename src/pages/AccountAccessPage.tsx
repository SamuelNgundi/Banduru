import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ComicButton } from '@/components/comic/ComicButton';
import { comicInputClass } from '@/components/comic/field-styles';
import { Input } from '@/components/ui/input';
import {
  ApiError,
  createCustomerAccount,
  fetchCurrentAccount,
  loginCustomer,
  requestPasswordReset,
  resendCustomerVerification,
} from '@/lib/api';
import { useAsync } from '@/hooks/use-async';

type FormMode = 'login' | 'signup' | 'forgot';

export default function AccountAccessPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const mode: FormMode = location.pathname === '/signup' ? 'signup' : 'login';
  const currentAccount = useAsync(fetchCurrentAccount, []);
  const [forgotMode, setForgotMode] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const isSignup = mode === 'signup';
  const destinationValue = searchParams.get('returnTo');
  const destination = destinationValue?.startsWith('/') && !destinationValue.startsWith('//')
    ? destinationValue
    : '/account';

  if (currentAccount.status === 'success') {
    return <Navigate to={destination} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (forgotMode) {
        const result = await requestPasswordReset(email);
        setNotice(result.message);
      } else if (isSignup) {
        const name = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
        const result = await createCustomerAccount({ name, email, password, returnTo: destination });
        setNotice(result.message);
        setPassword('');
        setFirstName('');
        setLastName('');
      } else {
        await loginCustomer({ email, password });
        navigate(destination, { replace: true });
      }
    } catch (submitError) {
      if (submitError instanceof ApiError && submitError.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(email);
      }
      setError(submitError instanceof Error ? submitError.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setBusy(true);
    try {
      const result = await resendCustomerVerification(unverifiedEmail);
      setNotice(result.message);
      setError('');
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : 'Could not resend the link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10 md:px-6 md:py-16">
      <section className="glass-panel enter border-[3px] border-ink p-5 shadow-ink md:p-8">
        <p className="inline-block border-2 border-ink bg-accent px-2 py-0.5 font-comic text-xs uppercase tracking-[0.18em] text-accent-foreground">
          Banduru account
        </p>
        <h1 className="mt-3 text-3xl text-balance md:text-4xl">
          {forgotMode ? 'Reset your password' : isSignup ? 'Create your account' : 'Welcome back'}
        </h1>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          {forgotMode
            ? 'We’ll email a one-time reset link if a verified account uses that address.'
            : isSignup
              ? 'Verify your email to sign in, track your orders, and request refunds.'
              : 'Sign in to continue to checkout or view your orders.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {isSignup && !forgotMode ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-2">
                <span className="font-display text-xs uppercase tracking-wide">First name</span>
                <Input
                  autoComplete="given-name"
                  required
                  maxLength={40}
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  className={comicInputClass}
                  disabled={busy}
                />
              </label>
              <label className="block space-y-2">
                <span className="font-display text-xs uppercase tracking-wide">Last name</span>
                <Input
                  autoComplete="family-name"
                  required
                  maxLength={40}
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  className={comicInputClass}
                  disabled={busy}
                />
              </label>
            </div>
          ) : null}
          <label className="block space-y-2">
            <span className="font-display text-xs uppercase tracking-wide">Email address</span>
            <Input
              type="email"
              autoComplete="email"
              required
              maxLength={160}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={comicInputClass}
              disabled={busy}
            />
          </label>
          {!forgotMode ? (
            <label className="block space-y-2">
              <span className="font-display text-xs uppercase tracking-wide">Password</span>
              <Input
                type="password"
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                required
                minLength={isSignup ? 12 : 1}
                maxLength={128}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={comicInputClass}
                disabled={busy}
              />
              {isSignup ? (
                <span className="block text-xs text-muted-foreground">Use at least 12 characters.</span>
              ) : null}
            </label>
          ) : null}

          {error ? (
            <p role="alert" className="border-2 border-ink bg-primary px-3 py-2 text-sm text-primary-foreground">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="border-2 border-ink bg-secondary px-3 py-2 text-sm">
              {notice}
            </p>
          ) : null}

          <ComicButton type="submit" tone="primary" size="lg" className="w-full" disabled={busy}>
            {busy
              ? 'Please wait…'
              : forgotMode
                ? 'Send reset link'
                : isSignup
                  ? 'Create account'
                  : 'Sign in'}
          </ComicButton>
        </form>

        {unverifiedEmail ? (
          <ComicButton
            type="button"
            tone="paper"
            className="mt-3 w-full"
            onClick={resendVerification}
            disabled={busy}
          >
            Resend verification email
          </ComicButton>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm">
          {!isSignup && !forgotMode ? (
            <button type="button" className="underline underline-offset-4" onClick={() => {
              setForgotMode(true);
              setError('');
              setNotice('');
            }}>
              Forgot password?
            </button>
          ) : (
            <button type="button" className="underline underline-offset-4" onClick={() => {
              setForgotMode(false);
              setError('');
              setNotice('');
            }}>
              {forgotMode ? 'Back to sign in' : 'Sign in instead'}
            </button>
          )}
          {!isSignup && !forgotMode ? (
            <Link to={`/signup${searchParams.size ? `?${searchParams.toString()}` : ''}`} className="underline underline-offset-4">
              Create account
            </Link>
          ) : null}
          {isSignup ? (
            <Link to={`/login${searchParams.size ? `?${searchParams.toString()}` : ''}`} className="underline underline-offset-4">
              Already registered? Sign in
            </Link>
          ) : null}
        </div>
      </section>
    </div>
  );
}
