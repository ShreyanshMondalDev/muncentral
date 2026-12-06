import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { PageHeader, Spinner, EmptyState, ErrorBanner } from '@/components/ui';
import { StatusBadge, formatDate } from '@/components/badges';
import { useConferenceRoles } from '@/hooks/useConferenceRoles';
import type { Conference, ConferenceSettings } from '@/types/db';
import {
  Users, CalendarDays, ScrollText, Megaphone, Settings, LayoutDashboard,
  UserCircle, FileText, Gavel, ClipboardList, Vote as VoteIcon,
} from 'lucide-react';

export default function ConferenceLayout() {
  const { confId } = useParams<{ confId: string }>();
  const roles = useConferenceRoles(confId);
  const [conf, setConf] = useState<Conference | null>(null);
  const [settings, setSettings] = useState<ConferenceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!confId) return;
      const [confRes, setRes] = await Promise.all([
        supabase.from('conferences').select('*').eq('id', confId).maybeSingle(),
        supabase.from('conference_settings').select('*').eq('conference_id', confId).maybeSingle(),
      ]);
      if (confRes.error) setError(confRes.error.message);
      setConf(confRes.data ?? null);
      setSettings(setRes.data ?? null);
      setLoading(false);
    })();
  }, [confId]);

  if (loading) return <Spinner label="Loading conference…" />;
  if (!conf) return <EmptyState title="Conference not found" description="It may be private or deleted." />;

  const nav = [
    { to: `/conferences/${confId}`, label: 'Overview', icon: LayoutDashboard, end: true, show: true },
    { to: `/conferences/${confId}/committees`, label: 'Committees', icon: ScrollText, show: true },
    { to: `/conferences/${confId}/delegations`, label: 'Delegations', icon: Users, show: roles.loaded },
    { to: `/conferences/${confId}/schedule`, label: 'Schedule', icon: CalendarDays, show: true },
    { to: `/conferences/${confId}/delegate`, label: 'My workspace', icon: UserCircle, show: roles.loaded },
    { to: `/conferences/${confId}/vote`, label: 'Vote', icon: VoteIcon, show: roles.loaded },
    { to: `/conferences/${confId}/resolutions`, label: 'Resolutions', icon: FileText, show: roles.loaded },
    { to: `/conferences/${confId}/proceedings`, label: 'Proceedings', icon: Gavel, show: roles.loaded },
    { to: `/conferences/${confId}/announcements`, label: 'Announcements', icon: Megaphone, show: true },
    { to: `/conferences/${confId}/secretariat`, label: 'Secretariat', icon: ClipboardList, show: roles.isSecretariat },
    { to: `/conferences/${confId}/settings`, label: 'Settings', icon: Settings, show: roles.isSecretariat },
  ].filter((n) => n.show);

  return (
    <div>
      <PageHeader
        title={conf.name}
        subtitle={[conf.start_date && formatDate(conf.start_date), conf.location].filter(Boolean).join(' · ') || undefined}
        actions={<StatusBadge status={conf.status} />}
      />
      <ErrorBanner message={error} />
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-navy-100 pb-px" aria-label="Conference sections">
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex items-center gap-1.5 whitespace-nowrap rounded-t-md px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? 'border-b-2 border-navy-800 text-navy-900'
                  : 'text-navy-500 hover:text-navy-800'
              }`
            }
          >
            <item.icon className="h-4 w-4" aria-hidden />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <Outlet context={{ conf, settings, roles }} />
    </div>
  );
}
