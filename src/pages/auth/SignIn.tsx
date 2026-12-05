import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Field, SubmitButton, ErrorBanner, SuccessBanner } from '@/components/ui';
import { Globe2 } from 'lucide-react';

export default function SignIn() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) {
      setError(
        err.message === 'Invalid login credentials'
          ? 'That email or password is not correct.'
          : err.message,
      );
      setLoading(false);
      return;
    }
    navigate('/dashboard');
  };

  const onReset = async () => {
    if (!email) {
      setError('Enter your email first, then click "Forgot password".');
      return;
    }
    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email);
    setLoading(false);
    if (err) {
      setError(err.message);
    } else {
      setNotice('If that email has an account, a reset link has been sent.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-2">
          <div className="flex items-center gap-2 text-navy-800">
            <Globe2 className="h-7 w-7" aria-hidden />
            <span className="font-serif text-2xl font-bold">MUN Central</span>
          </div>
          <p className="text-sm text-navy-500">Sign in to your account</p>
        </div>
        <form onSubmit={onSubmit} className="card space-y-4 p-6">
          <ErrorBanner message={error} />
          <SuccessBanner message={notice} />
          <Field label="Email" required>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </Field>
          <Field label="Password" required>
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <SubmitButton loading={loading}>Sign in</SubmitButton>
          <div className="flex justify-between text-sm">
            <button type="button" onClick={onReset} className="text-navy-600 hover:underline" disabled={loading}>
              Forgot password?
            </button>
            <Link to="/sign-up" className="font-medium text-navy-800 hover:underline">
              Create an account
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
