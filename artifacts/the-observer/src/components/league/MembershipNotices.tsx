import { useMembership } from '@/league/hooks';

export function MembershipNotices() {
  const m = useMembership();
  if (m.status === 'pending') {
    return (
      <div role="status" className="glass rounded-2xl px-4 py-3 text-sm" style={{ borderColor: 'rgba(242,181,68,0.4)', color: 'var(--mist)' }} data-testid="banner-pending">
        <strong style={{ color: 'var(--gold)' }}>Waiting for the Master Admin to approve you.</strong> Play solo practice meanwhile; approval shows up here automatically within about 10 seconds.
      </div>
    );
  }
  if (m.status === 'removed') {
    return (
      <div role="status" className="glass rounded-2xl px-4 py-3 text-sm" style={{ color: 'var(--mist)' }} data-testid="banner-removed">
        <strong style={{ color: 'var(--starlight)' }}>The Master Admin removed you from the league.</strong> Solo practice is still available.
      </div>
    );
  }
  if (m.status === 'unavailable') {
    return (
      <div role="alert" className="glass flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm" style={{ borderColor: 'rgba(240,96,122,0.4)', color: 'var(--mist)' }} data-testid="banner-unavailable">
        <div className="min-w-0 flex-1"><strong style={{ color: 'var(--starlight)' }}>The league could not be reached.</strong> You are playing solo practice.</div>
        <button type="button" onClick={m.refetch} className="min-h-11 shrink-0 rounded-full border px-4 text-xs font-semibold" style={{ borderColor: 'rgba(46,242,224,0.45)', color: 'var(--teal)' }} data-testid="button-retry-league">Retry</button>
      </div>
    );
  }
  return null;
}

export function useHasMembershipNotice(): boolean {
  const s = useMembership().status;
  return s === 'pending' || s === 'removed' || s === 'unavailable';
}
