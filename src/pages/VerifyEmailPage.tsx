import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { ApiError, verifyCustomerEmail } from '@/lib/api';
import { ComicButton } from '@/components/comic/ComicButton';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const returnToValue = searchParams.get('returnTo');
  const returnTo = returnToValue?.startsWith('/') && !returnToValue.startsWith('//')
    ? returnToValue
    : '/account';
  const [status, setStatus] = useState<'ready' | 'verifying' | 'success' | 'error'>('ready');
  const [message, setMessage] = useState('');
  const token = searchParams.get('token') ?? '';

  async function verify() {
    if (!token) {
      setStatus('error');
      setMessage('This verification link is missing its token.');
      return;
    }
    setStatus('verifying');
    try {
      await verifyCustomerEmail(token);
      setStatus('success');
      setMessage('Your email is verified. You can now check out and track orders in your account.');
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof ApiError ? error.message : 'Could not verify this email address.');
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-12 md:px-6 md:py-16">
      <section className="glass-panel border-[3px] border-ink p-6 text-center shadow-ink md:p-9">
        {status === 'success' ? (
          <CheckCircle2 className="mx-auto h-12 w-12 text-panel-green" aria-hidden />
        ) : null}
        <h1 className="mt-4 text-3xl text-balance">
          {status === 'success' ? 'Email verified!' : 'Verify your email'}
        </h1>
        <p className="mt-2 text-sm text-pretty text-muted-foreground">
          {message || 'Confirm your email address to activate your Banduru account.'}
        </p>
        {status !== 'success' ? (
          <ComicButton
            type="button"
            tone="primary"
            className="mt-6"
            onClick={verify}
            disabled={!token || status === 'verifying'}
          >
            {status === 'verifying' ? 'Verifying…' : 'Verify email'}
          </ComicButton>
        ) : null}
        {status === 'success' ? (
          <ComicButton type="button" tone="primary" className="mt-6" onClick={() => navigate(returnTo)}>
            {returnTo === '/checkout' ? 'Continue to checkout' : 'Go to my account'}
          </ComicButton>
        ) : null}
        {status === 'error' ? (
          <p className="mt-5 text-sm">
            Need another link? <Link to="/login" className="underline underline-offset-4">Sign in and request one</Link>.
          </p>
        ) : null}
      </section>
    </div>
  );
}
