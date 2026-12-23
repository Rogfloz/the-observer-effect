import { Link } from 'wouter';
import { LogIn } from 'lucide-react';
import { useAdminPlayers, useMembership } from '@/league/hooks';
import { statusLabel } from './shared';

/** Header entry: sign in / join when signed out, the player chip when signed in. */
export function AccountEntry({ onOpen }: { onOpen: () => void }) {
  const m = useMembership();
  const admin = useAdminPlayers(m.isAdmin);
  const pending = m.isAdmin ? (admin.data ?? []).filter((p) => p.status === 'pending').length : 0;

  if (m.status === 'loading') return <div className="glass h-11 w-11 animate-pulse rounded-full" aria-hidden />;

  if (m.status === 'signedOut') {
    return (
      <div className="flex items-center gap-1">
        <Link href="/sign-in" className="icon-btn sm:!w-auto sm:gap-2 sm:px-4 sm:!flex sm:items-center" aria-label="Sign in" data-testid="button-sign-in">
          <LogIn className="h-4 w-4" aria-hidden />
          <span className="hidden text-sm font-semibold sm:inline">Sign in</span>
        </Link>
        <Link href="/sign-up" className="inline-flex min-h-11 items-center rounded-full px-2.5 text-xs font-semibold sm:px-4 sm:text-sm" style={{ background: 'var(--teal)', color: 'var(--obsidian)' }} data-testid="button-join">
          Join
        </Link>
      </div>
    );
  }

  const name = m.me?.player.displayName ?? (m.status === 'unavailable' ? 'Offline' : 'Connecting…');
  const initials = (m.me?.player.displayName ?? '?').trim().slice(0, 2).toUpperCase();
  const status = m.me ? statusLabel(m.status, m.isAdmin) : m.status === 'unavailable' ? 'League unreachable' : 'Connecting';
  const dot = m.status === 'approved' ? 'var(--teal)' : m.status === 'pending' ? 'var(--gold)' : 'var(--dust)';

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative inline-flex min-h-11 items-center gap-2 rounded-full border p-1 sm:pr-4"
      style={{ borderColor: 'rgba(169,139,255,0.22)', background: 'rgba(12,14,24,0.55)' }}
      aria-label={`League panel. ${name}, ${status}${pending ? `, ${pending} join request${pending === 1 ? '' : 's'} waiting` : ''}`}
      data-testid="button-account"
    >
      <span className="font-num relative grid h-9 w-9 place-items-center rounded-full text-xs font-semibold" style={{ background: 'linear-gradient(160deg, rgba(124,77,255,0.5), rgba(46,242,224,0.25))', color: 'var(--starlight)' }}>
        {initials}
        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-[#05060b]" style={{ background: dot }} />
      </span>
      <span className="hidden min-w-0 text-left sm:block">
        <span className="block max-w-[140px] truncate text-sm font-semibold leading-tight" style={{ color: 'var(--starlight)' }}>{name}</span>
        <span className="eyebrow block leading-tight">{status}</span>
      </span>
      {pending > 0 && (
        <span className="font-num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-bold" style={{ background: 'var(--gold)', color: 'var(--obsidian)' }} data-testid="badge-pending-count">
          {pending}
        </span>
      )}
    </button>
  );
}
