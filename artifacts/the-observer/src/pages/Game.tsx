import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { BookOpen, History, Sparkles, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { sfx } from '@/audio/sfx';
import {
  classifyOutcome,
  formatCredits,
  outcomeLabel,
  GAME_SUBTITLE,
  GAME_TAGLINE,
  GAME_TITLE,
  INTRO_GRID,
  SYMBOLS,
  useGame,
  useReducedMotion,
} from '@/game';
import { realityPalette } from '@/theme/palette';
import { BonusStage } from '@/scenes/BonusStage';
import { useRoundFlow } from '@/hooks/useRoundFlow';
import { useCountUp } from '@/hooks/useCountUp';
import { CosmosBackground } from '@/components/CosmosBackground';
import { StarFace } from '@/components/StarFace';
import { ReelBoard } from '@/components/ReelBoard';
import { SettlementCard, TriggerCard, WinBanner } from '@/components/BoardOverlays';
import { ControlDeck } from '@/components/ControlDeck';
import { InfoDrawer, type InfoTab } from '@/components/InfoDrawer';
import { Notices } from '@/components/Notices';
import { AccountEntry } from '@/components/league/AccountEntry';
import { LeaguePanel } from '@/components/league/LeaguePanel';
import { ModeIndicator } from '@/components/league/ModeIndicator';

const INTERACTIVE = 'button, input, select, textarea, a[href], [role="slider"], [role="switch"], [role="radio"], [role="tab"], [contenteditable="true"]';

/** The slot machine: solo practice when signed out, the friends league when approved. */
export function GamePage() {
  const { state, actions, canSpin } = useGame();
  const reduced = useReducedMotion();
  const flow = useRoundFlow(state, actions, reduced);
  const [drawer, setDrawer] = useState<{ open: boolean; tab: InfoTab }>({ open: false, tab: 'explore' });

  const [leagueOpen, setLeagueOpen] = useState(false);
  const { phase, round, lastRound, settings, preview } = state;
  const active = phase !== 'idle' && round ? round : null;
  const reality = active ? active.reality : settings.reality;
  const grid = active ? active.base.grid : lastRound?.base.grid ?? INTRO_GRID;
  const boardKey = (round ?? lastRound)?.id ?? 'intro';
  const tone = realityPalette[reality];
  const bonusOpen = (phase === 'bonus' && !!round?.bonus) || !!preview;

  const balance = useCountUp(state.balance, reduced, 900, state.mode);
  const awake = state.stats.spins > 0 || !!lastRound || phase !== 'idle';

  // Highlights: the current payline, or the scatters during a trigger.
  const highlight = flow.triggerShown && round ? round.base.scatterPositions : flow.activeLine ? flow.activeLine.positions : null;
  const scatterGlow = flow.triggerShown && round ? round.base.scatterPositions : null;
  const baseOutcome = phase === 'baseResult' && round ? classifyOutcome(round.base.payout, round.totalBet) : null;
  const celebrate = !!baseOutcome?.celebrate && !round?.bonus;

  // Space to spin.
  const spaceRef = useRef({ canSpin, skip: flow.canSkipToSpin, blocked: drawer.open || leagueOpen || bonusOpen, spin: flow.requestSpin });
  spaceRef.current = { canSpin, skip: flow.canSkipToSpin, blocked: drawer.open || leagueOpen || bonusOpen, spin: flow.requestSpin };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && el !== document.body && el.closest(INTERACTIVE)) return;
      const s = spaceRef.current;
      if (s.blocked || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (!s.canSpin && !s.skip) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      s.spin();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openTab = (tab: InfoTab) => {
    sfx.play('click');
    setDrawer({ open: true, tab });
  };

  const rootStyle = {
    '--r-primary': tone.primary,
    '--r-secondary': tone.secondary,
    '--r-glow': tone.glow,
    '--r-deep': tone.deep,
    '--r-ink': tone.ink,
  } as CSSProperties;

  const lineText = flow.activeLine
    ? `Line ${flow.activeLine.lineIndex + 1} · ${flow.activeLine.count} × ${SYMBOLS[flow.activeLine.symbol].names[reality]} · ${formatCredits(flow.activeLine.payout)}`
    : null;
  const statusText =
    phase === 'idle' && state.spinPending
      ? 'Observing…'
      : phase === 'idle' && state.connecting
        ? 'Connecting to the league…'
        : phase === 'idle'
      ? lastRound
        ? `Last round: ${outcomeLabel(classifyOutcome(lastRound.totalPayout, lastRound.totalBet))}`
        : 'Press Spin or Space to begin observing'
      : phase === 'spinning'
        ? 'Observing…'
        : flow.announce;

  return (
    <div className="grain relative min-h-[100dvh] overflow-x-hidden" style={rootStyle} data-reality={reality} data-reduced={reduced}>
      <CosmosBackground reality={reality} reduced={reduced} />

      <div className="relative z-10 flex min-h-[100dvh] flex-col">
        {/* Header */}
        <header className="flex items-start justify-between gap-2 px-3 pt-3 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            <h1 className="title-mark text-[16px] tracking-[0.12em] sm:text-[22px] sm:tracking-[0.26em] xl:text-[30px] xl:tracking-[0.32em]" data-testid="text-title">{GAME_TITLE}</h1>
            <p className="font-display mt-1 text-sm italic sm:text-lg" style={{ color: 'var(--r-primary)', transition: 'color 1.2s' }}>{GAME_SUBTITLE}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <div className="glass hidden rounded-2xl px-4 py-1.5 text-right sm:block">
              <div className="eyebrow flex items-center justify-end gap-2">Demo credits · <ModeIndicator /></div>
              <div className="font-num text-lg font-semibold" style={{ color: 'var(--starlight)' }} data-testid="text-balance">{formatCredits(balance)}</div>
            </div>
            <AccountEntry onOpen={() => { sfx.play('click'); setLeagueOpen(true); }} />
            <button type="button" onClick={() => openTab('explore')} className="hidden min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold lg:inline-flex" style={{ borderColor: 'rgba(242,181,68,0.45)', color: 'var(--gold)' }} data-testid="button-explore">
              <Sparkles className="h-4 w-4" aria-hidden /> Explore Features
            </button>
            <button type="button" className="icon-btn lg:hidden" aria-label="Explore features" onClick={() => openTab('explore')} data-testid="button-explore-mobile">
              <Sparkles className="h-4 w-4" style={{ color: 'var(--gold)' }} />
            </button>
            <button type="button" className="icon-btn" aria-label="Paytable and rules" onClick={() => openTab('paytable')} data-testid="button-paytable">
              <BookOpen className="h-4 w-4" />
            </button>
            <button type="button" className="icon-btn hidden sm:inline-grid" aria-label="Spin history" onClick={() => openTab('history')} data-testid="button-history">
              <History className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="icon-btn hidden sm:inline-grid"
              aria-label={settings.sound ? 'Mute sound' : 'Turn sound on'}
              aria-pressed={!settings.sound}
              onClick={() => actions.updateSettings({ sound: !settings.sound })}
              data-testid="button-sound"
            >
              {settings.sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            <button type="button" className="icon-btn" aria-label="Settings, session and history" onClick={() => openTab('settings')} data-testid="button-settings">
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </header>

        <Notices />

        {/* Stage */}
        <main className="flex flex-1 flex-col items-center justify-center px-3 pb-2 sm:px-6">
          <div className="relative w-full max-w-[900px]">
            <StarFace mood={flow.mood} kick={flow.kick} reality={reality} reduced={reduced} awake={awake} />
            <p className="font-display -mt-1 mb-2 text-center text-[13px] italic sm:text-base" style={{ color: 'var(--mist)' }} data-testid="text-tagline">
              {GAME_TAGLINE}
            </p>
          </div>

          <div className="board-shell">
            <ReelBoard
              grid={grid}
              reality={reality}
              spinning={phase === 'spinning'}
              stopped={phase === 'spinning' ? flow.stopped : 5}
              boardKey={boardKey}
              highlight={highlight}
              activeLine={flow.activeLine}
              scatterGlow={scatterGlow}
              reduced={reduced}
              celebrate={celebrate}
            >
              {celebrate && round && <WinBanner key={round.id} round={round} reduced={reduced} />}
              {phase === 'baseResult' && flow.triggerShown && round && <TriggerCard round={round} onBegin={actions.beginBonus} />}
              {phase === 'settlement' && round && <SettlementCard round={round} reduced={reduced} onContinue={actions.finishRound} />}
            </ReelBoard>

            {/* Status line */}
            <div className="mt-2 flex min-h-[28px] flex-col gap-0.5 px-1 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:text-sm">
              <div aria-live="polite" role="status" className="min-w-0 truncate" style={{ color: celebrate ? 'var(--gold)' : 'var(--mist)' }} data-testid="text-status">
                {lineText ?? statusText}
              </div>
              <div className="font-num shrink-0 sm:text-right" style={{ color: 'var(--dust)' }}>
                <span className="sm:hidden">
                  <ModeIndicator testId="text-mode-mobile" /> <span style={{ color: 'var(--starlight)' }} data-testid="text-balance-mobile">{formatCredits(balance)}</span> ·{' '}
                </span>
                Last win <span style={{ color: state.lastWin > 0 ? 'var(--starlight)' : undefined }} data-testid="text-last-win">{formatCredits(state.lastWin)}</span>
              </div>
            </div>
          </div>

          <div className="mt-2 w-full">
            <ControlDeck reduced={reduced} onSpin={flow.requestSpin} canSkipToSpin={flow.canSkipToSpin} />
          </div>
        </main>

        <footer className="px-4 pb-3 text-center text-[11px] leading-relaxed" style={{ color: 'var(--dust)' }}>
          <strong style={{ color: 'var(--mist)' }}>Free demo credits only.</strong> No purchases, deposits, withdrawals, crypto or real money.{' '}
          <span className="hidden sm:inline">Every result is generated before the reels move; odds are fixed and never adapt to you. </span>
          <button type="button" className="min-h-11 underline decoration-dotted underline-offset-4 sm:min-h-0" onClick={() => openTab('rules')} data-testid="button-fair-play">
            Fair play &amp; rules
          </button>
        </footer>
      </div>

      <InfoDrawer open={drawer.open} tab={drawer.tab} onOpenChange={(open) => setDrawer((d) => ({ ...d, open }))} onTabChange={(tab) => setDrawer((d) => ({ ...d, tab }))} />

      <LeaguePanel open={leagueOpen} onOpenChange={setLeagueOpen} />

      {phase === 'bonus' && round?.bonus ? (
        <BonusStage key={round.id} round={round} isPreview={false} reducedMotion={reduced} onComplete={() => actions.completeBonus()} />
      ) : preview ? (
        <BonusStage key={preview.round.id} round={preview.round} isPreview reducedMotion={reduced} onComplete={() => actions.endPreview()} />
      ) : null}
    </div>
  );
}
