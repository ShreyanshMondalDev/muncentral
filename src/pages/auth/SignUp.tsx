import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Field, SubmitButton, ErrorBanner } from '@/components/ui';
import { Globe2 } from 'lucide-react';

export default function SignUp() {
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
        emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}sign-in`,
      },
    });
    if (err) {
      setError(
        err.message.includes('already registered')
          ? 'An account with that email already exists. Try signing in.'
          : err.message,
      );
      setLoading(false);
      return;
    }
    if (data.session) {
      navigate('/dashboard');
    } else {
      setError(null);
      setLoading(false);
      alert('Account created. Please sign in.');
      navigate('/sign-in');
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
          <p className="text-sm text-navy-500">Create your free account</p>
        </div>
        <form onSubmit={onSubmit} className="card space-y-4 p-6">
          <ErrorBanner message={error} />
          <Field label="Display name" required hint="Shown to others. Use a name you are comfortable sharing.">
            <input
              type="text"
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              minLength={2}
              maxLength={60}
            />
          </Field>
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
          <Field label="Password" required hint="At least 8 characters.">
            <input
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
            />
          </Field>
          <SubmitButton loading={loading}>Create account</SubmitButton>
          <p className="text-center text-sm text-navy-500">
            Already have an account?{' '}
            <Link to="/sign-in" className="font-medium text-navy-800 hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
