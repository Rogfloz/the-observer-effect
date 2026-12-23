import { motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { sfx } from '@/audio/sfx';
import { BETS, REALITIES, REALITY_INFO, useGame } from '@/game';
import { SymbolArt } from './symbols/SymbolArt';
import { ResetCredits } from './ResetCredits';

interface Props {
  reduced: boolean;
  onSpin: () => void;
  canSkipToSpin: boolean;
}

export function ControlDeck({ reduced, onSpin, canSkipToSpin }: Props) {
  const { state, actions, canSpin, isRoundActive } = useGame();
  const { phase, settings, preview } = state;
  const league = state.mode === 'league';
  const spinning = phase === 'spinning' || state.spinPending;
  const enabled = canSpin || canSkipToSpin;
  const lowCredits = phase === 'idle' && !preview && !state.spinPending && !state.connecting && state.balance < settings.totalBet;
  const locked = isRoundActive || !!preview || state.spinPending;
  const spring = reduced ? { duration: 0 } : { type: 'spring' as const, stiffness: 500, damping: 36 };
  const label = spinning ? 'Observing' : canSkipToSpin ? 'Next' : 'Spin';

  return (
    <div className="relative z-10 w-full">
      <div className="mx-auto grid max-w-[880px] grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[1fr_auto_1fr]">
        {/* Reality */}
        <div className="col-span-2 md:col-span-1 md:col-start-3 md:row-start-1 md:justify-self-end">
          <div className="eyebrow mb-1 hidden md:block md:text-right">Reality</div>
          <div role="radiogroup" aria-label="Reality" className="glass flex rounded-2xl p-1">
            {REALITIES.map((r) => {
              const on = settings.reality === r;
              return (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  title={REALITY_INFO[r].description}
                  disabled={locked}
                  onClick={() => {
                    if (on) return;
                    sfx.play('transition', { intensity: 0.6 });
                    actions.setReality(r);
                  }}
                  className="relative flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:flex-none"
                  style={{ color: on ? 'var(--starlight)' : 'var(--dust)' }}
                  data-testid={`button-reality-${r}`}
                >
                  {on && (
                    <motion.span layoutId="reality-pill" transition={spring} className="absolute inset-0 rounded-xl" style={{ background: 'color-mix(in srgb, var(--r-primary) 18%, transparent)', border: '1px solid color-mix(in srgb, var(--r-primary) 45%, transparent)' }} />
                  )}
                  <SymbolArt symbol="filament" reality={r} size={20} decorative className="relative" />
                  <span className="relative">{REALITY_INFO[r].name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bets */}
        <div className="md:col-start-1 md:row-start-1">
          <div className="eyebrow mb-1">Total bet · line bet</div>
          <div role="radiogroup" aria-label="Total bet per spin" className="flex gap-1.5">
            {BETS.map((b) => {
              const on = settings.totalBet === b;
              return (
                <button
                  key={b}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={`Bet ${b} credits, ${b / 10} per line`}
                  disabled={locked}
                  className="chip flex-1 md:flex-none"
                  onClick={() => {
                    sfx.play('click');
                    actions.setBet(b);
                  }}
                  data-testid={`button-bet-${b}`}
                >
                  {on && <motion.span layoutId="bet-fill" transition={spring} className="chip-fill" />}
                  <span className="font-num text-base font-semibold leading-none">{b}</span>
                  <span className="font-num text-[10px] leading-tight opacity-75">{b / 10}/line</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Spin */}
        <div className="row-start-2 flex flex-col items-center md:col-start-2 md:row-start-1">
          <button
            type="button"
            className="spin-orb"
            onClick={onSpin}
            disabled={!enabled}
            data-busy={spinning}
            aria-label={lowCredits ? 'Spin unavailable: not enough demo credits' : `${label} (Space)`}
            data-testid="button-spin"
          >
            <span className="halo" aria-hidden />
            <span className="font-display text-xl font-semibold italic leading-none sm:text-2xl" style={{ color: 'var(--starlight)' }}>{label}</span>
          </button>
          <span className="mt-1.5 hidden font-num text-[10px] uppercase tracking-[0.2em] md:block" style={{ color: 'var(--dust)' }}>
            Space
          </span>
        </div>
      </div>

      {lowCredits && league && (
        <div className="mx-auto mt-2 max-w-md text-center text-xs" style={{ color: 'var(--mist)' }} role="status" data-testid="text-low-credits-league">
          Not enough credits for this bet. Lower the bet, or wait for the Master Admin to start a new season.
        </div>
      )}
      {lowCredits && !league && (
        <div className="mx-auto mt-2 flex max-w-md flex-wrap items-center justify-center gap-2 text-center text-xs" style={{ color: 'var(--mist)' }} role="status">
          Not enough demo credits for this bet. Lower the bet or
          <ResetCredits className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold" testId="button-reset-low">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            <span style={{ color: 'var(--teal)' }}>reset free credits</span>
          </ResetCredits>
        </div>
      )}
    </div>
  );
}
