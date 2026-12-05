import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { PageHeader, Spinner, EmptyState, ErrorBanner } from '@/components/ui';
import { StatusBadge, formatDate } from '@/components/badges';
import type { Conference } from '@/types/db';
import { Building2, CalendarDays } from 'lucide-react';

export default function Dashboard() {
  const { profile } = useAuth();
  const [conferences, setConferences] = useState<Conference[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error: err } = await supabase
        .from('conferences')
        .select('*')
        .order('start_date', { ascending: true });
      if (err) setError(err.message);
      else setConferences(data ?? []);
      setLoading(false);
    })();
  }, []);

  if (loading) return <Spinner label="Loading conferences…" />;

  return (
    <div>
      <PageHeader
        title={`Welcome${profile?.display_name ? ', ' + profile.display_name : ''}`}
        subtitle="Your conferences and workspaces"
        actions={
          <>
            <Link to="/conferences/new" className="btn-primary">New conference</Link>
            <Link to="/organisations" className="btn-secondary">Organisations</Link>
          </>
        }
      />
      <ErrorBanner message={error} />
      {conferences.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-10 w-10" />}
          title="No conferences yet"
          description="Create a conference as an independent organiser, or set up an organisation for your school or MUN club first."
          action={<Link to="/conferences/new" className="btn-primary">Create a conference</Link>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {conferences.map((c) => (
            <Link
              key={c.id}
              to={`/conferences/${c.id}`}
              className="card p-5 transition-shadow hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-serif text-lg font-semibold text-navy-900">{c.name}</h2>
                <StatusBadge status={c.status} />
              </div>
              <p className="mt-1 line-clamp-2 text-sm text-navy-500">
                {c.description || 'No description'}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-navy-400">
                {c.start_date && <span>{formatDate(c.start_date)}</span>}
                {c.location && <span>{c.location}</span>}
                {c.organisation_id ? (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3 w-3" aria-hidden /> Organised
                  </span>
                ) : (
                  <span>Independent</span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
