const STATUS_STYLES: Record<string, string> = {
  DRAFT: 'bg-navy-100 text-navy-700',
  PUBLISHED: 'bg-success-100 text-success-700',
  ONGOING: 'bg-gold-100 text-gold-700',
  COMPLETED: 'bg-navy-100 text-navy-500',
  CANCELLED: 'bg-error-100 text-error-700',
  PENDING: 'bg-warning-100 text-warning-700',
  APPROVED: 'bg-success-100 text-success-700',
  WAITLISTED: 'bg-gold-100 text-gold-700',
  DECLINED: 'bg-error-100 text-error-700',
  SUBMITTED: 'bg-navy-100 text-navy-700',
  RETURNED: 'bg-warning-100 text-warning-700',
  REJECTED: 'bg-error-100 text-error-700',
  SCHEDULED: 'bg-navy-100 text-navy-700',
  IN_PROGRESS: 'bg-gold-100 text-gold-700',
  IN_SESSION: 'bg-gold-100 text-gold-700',
  SUSPENDED: 'bg-warning-100 text-warning-700',
  CLOSED: 'bg-navy-100 text-navy-500',
  OPEN: 'bg-success-100 text-success-700',
  PASSED: 'bg-success-100 text-success-700',
  FAILED: 'bg-error-100 text-error-700',
  WITHDRAWN: 'bg-navy-100 text-navy-500',
  ACTIVE: 'bg-success-100 text-success-700',
  PRESENT: 'bg-success-100 text-success-700',
  PRESENT_VOTING: 'bg-success-100 text-success-700',
  ABSENT: 'bg-error-100 text-error-700',
  EXCUSED: 'bg-warning-100 text-warning-700',
  URGENT: 'bg-error-100 text-error-700',
  NORMAL: 'bg-navy-100 text-navy-700',
  LOW: 'bg-navy-50 text-navy-500',
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? 'bg-navy-100 text-navy-700';
  return (
    <span className={`badge ${style}`}>
      {status.replace(/_/g, ' ').toLowerCase()}
    </span>
  );
}

export function RoleBadge({ role }: { role: string }) {
  const staff = ['SECRETARY_GENERAL', 'DEPUTY_SECRETARY_GENERAL', 'USG', 'CHAIR', 'VICE_CHAIR', 'RAPPORTEUR'].includes(role);
  const style = staff
    ? 'bg-navy-800 text-white'
    : 'bg-accent-100 text-accent-800';
  return (
    <span className={`badge ${style}`}>
      {role.replace(/_/g, ' ').toLowerCase()}
    </span>
  );
}

export function formatDate(date: string | null | undefined): string {
  if (!date) return '—';
  return new Date(date + (date.length === 10 ? 'T00:00:00' : '')).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function roleLabel(role: string): string {
  const labels: Record<string, string> = {
    SECRETARY_GENERAL: 'Secretary-General',
    DEPUTY_SECRETARY_GENERAL: 'Deputy Secretary-General',
    USG: 'USG',
    HEAD_DELEGATE: 'Head Delegate',
  };
  return labels[role] ?? role.charAt(0) + role.slice(1).replace(/_/g, ' ').toLowerCase();
}
