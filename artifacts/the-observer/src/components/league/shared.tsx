import type { ReactNode } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Loader2 } from 'lucide-react';

export const LINE = 'rgba(169,139,255,0.1)';

export function relTime(iso: string | null): string {
  if (!iso) return 'never';
  const t = new Date(iso).getTime();
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-baseline justify-between gap-3 first:mt-2">
      <h3 className="font-display text-xl italic" style={{ color: 'var(--starlight)' }}>{children}</h3>
      {aside && <span className="eyebrow">{aside}</span>}
    </div>
  );
}

export function SkeletonRows({ n = 4 }: { n?: number }) {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="glass h-14 animate-pulse rounded-2xl" style={{ opacity: 1 - i * 0.18 }} />
      ))}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="glass rounded-2xl p-6 text-center">
      <div className="font-display text-lg italic" style={{ color: 'var(--starlight)' }}>{title}</div>
      {children && <p className="mt-1 text-xs leading-relaxed">{children}</p>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border p-4 text-xs" style={{ borderColor: 'rgba(240,96,122,0.45)', background: 'rgba(42,18,32,0.5)' }}>
      <p style={{ color: 'var(--starlight)' }}>{message}</p>
      <button type="button" onClick={onRetry} className="mt-2 min-h-11 rounded-full border px-4 font-semibold" style={{ borderColor: 'rgba(46,242,224,0.45)', color: 'var(--teal)' }}>
        Try again
      </button>
    </div>
  );
}

export function Pill({ children, tone = 'violet' }: { children: ReactNode; tone?: 'violet' | 'gold' | 'teal' | 'dust' }) {
  const s = {
    violet: { background: 'rgba(124,77,255,0.25)', color: 'var(--starlight)' },
    gold: { background: 'rgba(242,181,68,0.18)', color: 'var(--gold)' },
    teal: { background: 'rgba(46,242,224,0.15)', color: 'var(--teal)' },
    dust: { background: 'rgba(125,132,160,0.18)', color: 'var(--mist)' },
  }[tone];
  return <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={s}>{children}</span>;
}

export function Spinner() {
  return <Loader2 className="h-4 w-4 animate-spin" aria-hidden />;
}

/** Controlled confirm step. Stays open while the action runs, shows the API error inline. */
export function ConfirmDialog({
  open, onOpenChange, title, children, confirmLabel, onConfirm, pending, error, confirmTestId, danger,
}: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; children: ReactNode; confirmLabel: string;
  onConfirm: () => void; pending: boolean; error: string | null; confirmTestId: string; danger?: boolean;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="drawer-overlay fixed inset-0 z-[70]" />
        <AlertDialog.Content className="modal drawer fixed left-1/2 top-1/2 z-[71] w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6">
          <AlertDialog.Title className="font-display text-2xl italic" style={{ color: 'var(--starlight)' }}>{title}</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--mist)' }}>{children}</div>
          </AlertDialog.Description>
          <div aria-live="polite" className="min-h-0">
            {error && <p role="alert" className="mt-3 rounded-xl border px-3 py-2 text-xs" style={{ borderColor: 'rgba(240,96,122,0.45)', color: 'var(--starlight)' }}>{error}</p>}
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel disabled={pending} className="min-h-11 rounded-full border px-4 text-sm disabled:opacity-40" style={{ color: 'var(--mist)' }}>Cancel</AlertDialog.Cancel>
            <button
              type="button"
              disabled={pending}
              onClick={onConfirm}
              className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold disabled:opacity-60"
              style={{ background: danger ? 'var(--gold)' : 'var(--teal)', color: 'var(--obsidian)' }}
              data-testid={confirmTestId}
            >
              {pending && <Spinner />} {pending ? 'Working…' : confirmLabel}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function statusExplain(status: string): string {
  switch (status) {
    case 'approved': return 'You are in the league. Your rounds are settled on the server and count towards the shared standings.';
    case 'pending': return 'Waiting for the Master Admin to approve you. Meanwhile you play solo practice in this browser.';
    case 'removed': return 'The Master Admin removed you from the league. Solo practice is still available.';
    default: return '';
  }
}

export function statusLabel(status: string, isAdmin: boolean): string {
  if (isAdmin) return 'Master Admin';
  return status === 'approved' ? 'League player' : status === 'pending' ? 'Awaiting approval' : status === 'removed' ? 'Removed' : status;
}
