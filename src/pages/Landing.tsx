import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import {
  Globe2, Users, ScrollText, CalendarDays, Megaphone, CheckCircle2, Timer, FileText, ShieldCheck,
} from 'lucide-react';

const FEATURES = [
  { icon: Users, title: 'Delegations & registration', body: 'Manage schools, clubs, and delegate records with country allocations that prevent double-assignment.' },
  { icon: ScrollText, title: 'Committees & agenda', body: 'Set up committees, rooms, agenda topics, and chair assignments in minutes.' },
  { icon: FileText, title: 'Position papers & resolutions', body: 'Delegates submit online; chairs review, request changes, or approve. Every save is versioned.' },
  { icon: Timer, title: 'Committee proceedings', body: 'A speakers list with a built-in timer, motions, attendance, and session state that persists.' },
  { icon: CalendarDays, title: 'Schedule', body: 'A chronological conference schedule delegates can filter by committee.' },
  { icon: Megaphone, title: 'Announcements', body: 'Conference-wide or committee-specific updates reach the right people instantly.' },
  { icon: ShieldCheck, title: 'Proper permissions', body: 'Secretariat, chairs, head delegates, and delegates each see exactly what their role allows — enforced in the database, not just hidden in the interface.' },
];

export default function Landing() {
  const { session } = useAuth();
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-2 text-navy-900">
          <Globe2 className="h-6 w-6" aria-hidden />
          <span className="font-serif text-lg font-bold">MUN Central</span>
        </div>
        <nav className="flex items-center gap-3">
          {session ? (
            <Link to="/dashboard" className="btn-primary">Open dashboard</Link>
          ) : (
            <>
              <Link to="/sign-in" className="btn-ghost">Sign in</Link>
              <Link to="/sign-up" className="btn-primary">Get started</Link>
            </>
          )}
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:pt-24">
        <p className="mb-3 badge bg-accent-100 text-accent-800">Completely free, forever</p>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold leading-tight text-navy-900 sm:text-5xl">
          Run your Model United Nations conference without the spreadsheet chaos.
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-lg text-navy-500">
          MUN Central gives schools, clubs, and independent organisers one place for committees,
          delegations, position papers, resolutions, and live committee proceedings.
          Built for THIMUN-style conferences, configurable for any ruleset.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to={session ? '/dashboard' : '/sign-up'} className="btn-primary px-6 py-3 text-base">
            {session ? 'Go to your conferences' : 'Create your free account'}
          </Link>
          <Link to="/sign-in" className="btn-secondary px-6 py-3 text-base">Sign in</Link>
        </div>
      </section>

      <section className="border-t border-navy-100 bg-navy-50 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-center font-serif text-2xl font-bold text-navy-900">Everything a conference needs</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="card p-6">
                <f.icon className="h-6 w-6 text-navy-500" aria-hidden />
                <h3 className="mt-3 font-semibold text-navy-900">{f.title}</h3>
                <p className="mt-1 text-sm text-navy-500">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-3xl px-4 text-center">
          <h2 className="font-serif text-2xl font-bold text-navy-900">Safe for school use</h2>
          <p className="mt-3 text-navy-500">
            We collect the minimum personal data needed, never expose delegate email addresses to other
            delegates, and keep documents private to authorised conference roles. No ads, no paid tiers,
            no AI gimmicks — just solid conference tooling.
          </p>
          <ul className="mx-auto mt-6 max-w-md space-y-2 text-left text-sm text-navy-700">
            {['Minimal data collection', 'Private documents by default', 'Database-level access control', 'Free for everyone'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-success-600" aria-hidden /> {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <footer className="border-t border-navy-100 py-8 text-center text-xs text-navy-400">
        MUN Central — a free conference management platform for Model United Nations.
      </footer>
    </div>
  );
}
