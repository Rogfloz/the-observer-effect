import { ArrowRight } from 'lucide-react';
import { classifyOutcome, FEATURES, formatCredits, type RoundResult } from '@/game';
import { useCountUp } from '@/hooks/useCountUp';

/** Net-win banner over the board — only for genuine wins (payout > bet). */
export function WinBanner({ round, reduced }: { round: RoundResult; reduced: boolean }) {
  const o = classifyOutcome(round.base.payout, round.totalBet);
  const shown = useCountUp(o.payout, reduced, o.kind === 'epic' ? 2400 : o.kind === 'big' ? 1600 : 800);
  if (!o.celebrate) return null;
  const label = o.kind === 'epic' ? 'Epic win' : o.kind === 'big' ? 'Big win' : 'Win';
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 flex -translate-y-1/2 justify-center">
      <div className="overlay-pop rounded-2xl px-6 py-3 text-center" style={{ background: 'radial-gradient(closest-side, rgba(5,6,11,0.85), rgba(5,6,11,0.4) 70%, transparent)' }}>
        <div className="eyebrow" style={{ color: 'var(--gold)' }}>{label} · demo credits</div>
        <div className="font-num text-4xl font-semibold sm:text-5xl" style={{ color: '#FFE3A6', textShadow: '0 0 30px rgba(242,181,68,0.45)' }} data-testid="text-win-amount">
          {formatCredits(shown)}
        </div>
        <div className="font-num text-xs" style={{ color: 'var(--mist)' }}>
          {o.multiple.toFixed(1)}× your bet of {formatCredits(round.totalBet)}
        </div>
      </div>
    </div>
  );
}

export function TriggerCard({ round, onBegin }: { round: RoundResult; onBegin: () => void }) {
  if (!round.feature) return null;
  const f = FEATURES[round.feature];
  return (
    <div className="absolute inset-0 z-20 grid place-items-center rounded-[22px] p-3" style={{ background: 'radial-gradient(closest-side, rgba(5,6,11,0.88), rgba(5,6,11,0.55))' }}>
      <div className="overlay-pop max-w-sm text-center">
        <div className="eyebrow" style={{ color: 'var(--teal)' }}>{round.base.scatterPositions.length} Observers · bonus triggered</div>
        <h2 className="font-display mt-1 text-3xl font-semibold italic sm:text-5xl" style={{ color: 'var(--starlight)' }} data-testid="text-feature-name">
          {f.name}
        </h2>
        <p className="font-display mt-1 text-lg italic" style={{ color: 'var(--gold)' }}>{f.tagline}</p>
        {round.base.payout > 0 && (
          <p className="font-num mt-2 text-xs" style={{ color: 'var(--mist)' }}>Base lines paid {formatCredits(round.base.payout)}</p>
        )}
        <button type="button" onClick={onBegin} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold" style={{ background: 'var(--teal)', color: 'var(--obsidian)' }} data-testid="button-begin-bonus">
          Enter the bonus <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}

export function SettlementCard({ round, reduced, onContinue }: { round: RoundResult; reduced: boolean; onContinue: () => void }) {
  const o = classifyOutcome(round.totalPayout, round.totalBet);
  const total = useCountUp(round.totalPayout, reduced, 1200);
  const headline = o.kind === 'epic' ? 'Epic win' : o.kind === 'big' ? 'Big win' : o.kind === 'win' ? 'Win' : o.kind === 'even' ? 'Your bet back' : o.kind === 'returned' ? 'Partly returned' : 'No win';
  return (
    <div className="absolute inset-0 z-20 grid place-items-center rounded-[22px] p-3" style={{ background: 'radial-gradient(closest-side, rgba(5,6,11,0.9), rgba(5,6,11,0.6))' }}>
      <div className="overlay-pop w-full max-w-sm text-center">
        <div className="eyebrow">{round.feature ? FEATURES[round.feature].name : 'Round'} · summary</div>
        <div className="font-display mt-1 text-2xl italic" style={{ color: o.celebrate ? 'var(--gold)' : 'var(--mist)' }}>{headline}</div>
        <div className="font-num mt-3 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-end gap-2 text-center">
          <Cell label="Base" value={formatCredits(round.basePayout)} />
          <span className="pb-1" style={{ color: 'var(--dust)' }}>+</span>
          <Cell label="Bonus" value={formatCredits(round.bonusPayout)} />
          <span className="pb-1" style={{ color: 'var(--dust)' }}>=</span>
          <Cell label="Total" value={formatCredits(total)} strong={o.celebrate} />
        </div>
        <p className="font-num mt-2 text-xs" style={{ color: 'var(--dust)' }}>
          Bet {formatCredits(round.totalBet)} · {o.kind === 'returned' ? `returned ${formatCredits(round.totalPayout)} of ${formatCredits(round.totalBet)}` : `net ${o.net >= 0 ? '+' : ''}${formatCredits(o.net)}`}
        </p>
        <button type="button" onClick={onContinue} className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border px-5 text-sm font-semibold" style={{ borderColor: 'rgba(46,242,224,0.5)', color: 'var(--starlight)' }} data-testid="button-continue">
          Continue
        </button>
      </div>
    </div>
  );
}

function Cell({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <div className="eyebrow">{label}</div>
      <div className={strong ? 'text-2xl font-semibold' : 'text-lg'} style={{ color: strong ? '#FFE3A6' : 'var(--starlight)' }}>{value}</div>
    </div>
  );
}
