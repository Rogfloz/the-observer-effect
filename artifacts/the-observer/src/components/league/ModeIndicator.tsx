import { useGame } from '@/game';
import { useMembership } from '@/league/hooks';

export function useModeText(): { text: string; tone: string } {
  const { state } = useGame();
  const m = useMembership();
  if (state.connecting) return { text: 'Connecting…', tone: 'var(--dust)' };
  if (state.mode === 'league') return { text: `League · S${m.me?.league.seasonNumber ?? '–'}`, tone: 'var(--teal)' };
  return { text: 'Solo practice', tone: 'var(--gold)' };
}

export function ModeIndicator({ testId = 'text-mode', className = '' }: { testId?: string; className?: string }) {
  const { text, tone } = useModeText();
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`} data-testid={testId} aria-live="polite">
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone }} aria-hidden />
      <span style={{ color: tone }}>{text}</span>
    </span>
  );
}
