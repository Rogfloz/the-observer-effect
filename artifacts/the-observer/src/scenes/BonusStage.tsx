import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, SkipForward, Table2, X } from 'lucide-react';
import {
  FEATURES,
  GAME_SUBTITLE,
  GAME_TAGLINE,
  GAME_TITLE,
  REALITY_INFO,
  formatCredits,
  type BonusResult,
  type Reality,
  type RoundResult,
} from '@/game';
import { sfx } from '@/audio/sfx';
import { realityPalette } from '@/theme/palette';
import { Starfield } from './Starfield';
import { FeaturePaytable } from './Paytables';
import { PerspectiveScene } from './PerspectiveScene';
import { ObserverEffectScene } from './ObserverEffectScene';
import { EntangledScene } from './EntangledScene';
import { GravityWellScene } from './GravityWellScene';
import { EgoDissolutionScene } from './EgoDissolutionScene';
import { CosmicMirrorScene } from './CosmicMirrorScene';
import { HiggsBosonScene } from './HiggsBosonScene';
import type { SceneProps } from './shared';
import './scenes.css';

/**
 * CONTRACT — the bonus presentation layer.
 * Every outcome is already inside `round.bonus`; the stage only presents it.
 */
export interface BonusStageProps {
  round: RoundResult;
  isPreview: boolean;
  reducedMotion: boolean;
  onComplete: () => void;
}

type Phase = 'intro' | 'play' | 'totals';
const INTRO_MS = 12000;

function totalsRows(bonus: BonusResult): { label: string; payout: number }[] {
  switch (bonus.feature) {
    case 'perspective':
    case 'cosmicMirror':
      return bonus.boards.map((b) => ({ label: `${REALITY_INFO[b.reality].name} board`, payout: b.payout }));
    case 'observerEffect':
      return [{ label: 'Observed board', payout: bonus.board.payout }];
    case 'entangled':
      return [{ label: 'Entangled board', payout: bonus.board.payout }];
    case 'gravityWell':
    case 'egoDissolution':
      return bonus.rounds.map((r, i) => ({ label: `Round ${i + 1}`, payout: r.payout }));
    case 'higgsBoson':
      return bonus.collisions.map((c, i) => ({ label: `Collision ${i + 1} · mass ×${c.mass}`, payout: c.payout }));
  }
}

export function BonusStage({ round, isPreview, reducedMotion, onComplete }: BonusStageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  const [phase, setPhase] = useState<Phase>('intro');
  const [banked, setBanked] = useState(0);
  const [nextTick, setNextTick] = useState(0);
  const [paytable, setPaytable] = useState(false);
  const [live, setLive] = useState('');
  const [tint, setTint] = useState<Reality>(round.reality);
  /** Set once the player interacts with the intro: they are reading, so it stops advancing on its own. */
  const [introHeld, setIntroHeld] = useState(false);
  const reduced = reducedMotion;

  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    completeRef.current();
  }, []);
  const begin = useCallback(() => setPhase((p) => (p === 'intro' ? 'play' : p)), []);
  const skip = useCallback(() => {
    setPaytable(false);
    setPhase('totals');
  }, []);
  const next = useCallback(() => setNextTick((n) => n + 1), []);
  const announce = useCallback((m: string) => setLive(m), []);
  const setReality = useCallback((r: Reality) => {
    setTint(r);
    sfx.overrideReality(r);
  }, []);

  useEffect(() => {
    rootRef.current?.focus();
    sfx.play('transition');
    return () => sfx.overrideReality(null);
  }, []);

  useEffect(() => {
    if (phase !== 'intro' || introHeld || paytable) return;
    const t = window.setTimeout(begin, INTRO_MS);
    return () => window.clearTimeout(t);
  }, [phase, begin, introHeld, paytable]);

  useEffect(() => {
    if (phase !== 'totals' || !round.bonus) return;
    sfx.play('total');
    setLive(`Bonus total ${isPreview ? 'would pay' : 'pays'} ${formatCredits(round.bonus.payout)} credits`);
    rootRef.current?.querySelector<HTMLButtonElement>('[data-testid="button-stage-continue"]')?.focus();
  }, [phase, round.bonus, isPreview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Keep keyboard focus inside the dialog while it is open.
      if (e.key === 'Tab') {
        const root = rootRef.current;
        if (!root) return;
        const focusables = Array.from(
          root.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'),
        ).filter((el) => el.getClientRects().length > 0);
        const active = document.activeElement as HTMLElement | null;
        if (focusables.length === 0) {
          e.preventDefault();
          root.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!active || !root.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && (active === first || active === root)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
        if (phase === 'intro') setIntroHeld(true);
        return;
      }
      if (e.repeat) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (paytable) setPaytable(false);
        else if (phase !== 'totals') skip();
        return;
      }
      if (e.key === 'Enter') {
        const el = e.target as HTMLElement | null;
        if (el && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.tagName === 'INPUT')) return;
        e.preventDefault();
        if (paytable) return;
        if (phase === 'intro') begin();
        else if (phase === 'play') next();
        else finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, paytable, skip, begin, next, finish]);

  if (!round.bonus || !round.feature) return null;
  const bonus = round.bonus;
  const feature = FEATURES[round.feature];
  const toTotals = () => setPhase('totals');

  const common = { round, reduced, nextTick, isPreview, onEnd: toTotals, onBank: setBanked, announce, setReality };
  let scene;
  switch (bonus.feature) {
    case 'perspective':
      scene = <PerspectiveScene {...common} bonus={bonus} />;
      break;
    case 'observerEffect':
      scene = <ObserverEffectScene {...common} bonus={bonus} />;
      break;
    case 'entangled':
      scene = <EntangledScene {...common} bonus={bonus} />;
      break;
    case 'gravityWell':
      scene = <GravityWellScene {...common} bonus={bonus} />;
      break;
    case 'egoDissolution':
      scene = <EgoDissolutionScene {...common} bonus={bonus} />;
      break;
    case 'cosmicMirror':
      scene = <CosmicMirrorScene {...common} bonus={bonus} />;
      break;
    case 'higgsBoson':
      scene = <HiggsBosonScene {...common} bonus={bonus} />;
      break;
  }

  const rows = totalsRows(bonus);
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: reduced ? 0.25 : 0.6 } };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`${feature.name} bonus${isPreview ? ' preview' : ''}`}
      className={`obs-stage ${reduced ? 'obs-reduced' : ''}`}
      style={{ ['--tint' as string]: realityPalette[tint].deep }}
      data-testid="bonus-stage"
    >
      <div className="obs-bg" aria-hidden />
      <Starfield reduced={reduced} />

      <header className="obs-top">
        <div className="obs-title-block">
          <span className="obs-eyebrow">
            {GAME_TITLE} · {isPreview ? 'Feature preview' : 'Bonus'}
          </span>
          <span className="obs-feature-name" data-testid="text-stage-feature-name">
            {feature.name}
          </span>
        </div>
        {isPreview && (
          <span className="obs-pill" data-testid="status-preview">
            Preview · no credits
          </span>
        )}
        {phase === 'play' && (
          <div className="obs-running" aria-hidden>
            <div className="obs-eyebrow">{isPreview ? 'Would pay' : 'Bonus'}</div>
            <div className="obs-running-value" data-testid="text-running-total">
              {formatCredits(banked)}
            </div>
          </div>
        )}
        {phase !== 'totals' && (
          <>
            <button type="button" className="obs-btn" aria-pressed={paytable} onClick={() => setPaytable((v) => !v)} data-testid="button-stage-paytable">
              <Table2 size={16} aria-hidden />
              <span className="obs-btn-label-opt">Paytable</span>
            </button>
            <button type="button" className="obs-btn" onClick={skip} data-testid="button-skip" aria-label="Skip to totals">
              <SkipForward size={16} aria-hidden />
              <span className="obs-btn-label-opt">Skip</span>
            </button>
          </>
        )}
      </header>

      <main className="obs-main">
        <AnimatePresence mode="wait">
          {phase === 'intro' && (
            <motion.section
              key="intro"
              className="obs-intro"
              {...fade}
              onPointerDown={() => setIntroHeld(true)}
              onWheel={() => setIntroHeld(true)}
              onTouchMove={() => setIntroHeld(true)}
            >
              <div>
                <div className="obs-eyebrow">
                  {GAME_TITLE} — {GAME_SUBTITLE}
                </div>
                <h2>{feature.name}</h2>
                <p className="obs-tagline">{feature.tagline}</p>
                <ul className="obs-rules">
                  {feature.rules.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <button type="button" className="obs-btn obs-btn-primary" onClick={begin} data-testid="button-begin">
                  Begin <ChevronRight size={18} aria-hidden />
                </button>
                {!introHeld && !paytable && (
                  <div className="obs-autobar" aria-hidden>
                    <span style={{ animationDuration: `${INTRO_MS}ms` }} />
                  </div>
                )}
                <p className="obs-note">
                  Total bet {formatCredits(round.totalBet)} · line bet {formatCredits(round.lineBet)} · the outcome is already decided.
                </p>
              </div>
              <div className="obs-panel">
                <FeaturePaytable feature={round.feature} round={round} />
              </div>
            </motion.section>
          )}
          {phase === 'play' && (
            <motion.section key="play" {...fade} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', margin: 'auto 0' }}>
              {scene}
            </motion.section>
          )}
          {phase === 'totals' && (
            <motion.section key="totals" className="obs-totals" {...fade}>
              <div className="obs-eyebrow">{feature.name} · complete</div>
              <h2>{isPreview ? 'What it would pay' : 'Bonus complete'}</h2>
              <ul className="obs-total-rows">
                {rows.map((r, i) => (
                  <li key={i} data-testid={`row-total-${i}`}>
                    <span>{r.label}</span>
                    <b>{formatCredits(r.payout)}</b>
                  </li>
                ))}
              </ul>
              <div className="obs-grand-label">{isPreview ? 'Bonus total · would pay' : 'Bonus total'}</div>
              <motion.div
                className="obs-grand"
                data-testid="text-bonus-total"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: reduced ? 0.3 : 0.8, delay: reduced ? 0 : 0.2 }}
              >
                {formatCredits(bonus.payout)}
              </motion.div>
              <div className="obs-note">
                {isPreview ? 'Preview only — no credits were added or spent.' : `Triggered on a total bet of ${formatCredits(round.totalBet)}.`}
              </div>
              <p className="obs-whisper">{GAME_TAGLINE}</p>
              <button type="button" className="obs-btn obs-btn-primary" onClick={finish} data-testid="button-stage-continue">
                Continue <ChevronRight size={18} aria-hidden />
              </button>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      {phase === 'play' && (
        <footer className="obs-bottom">
          <button type="button" className="obs-btn obs-btn-ghost" onClick={next} data-testid="button-next">
            Next <ChevronRight size={16} aria-hidden />
          </button>
        </footer>
      )}

      {paytable && (
        <div className="obs-drawer-wrap" onClick={() => setPaytable(false)}>
          <aside className="obs-drawer" role="region" aria-label="Paytable" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 8 }}>
              <button type="button" className="obs-btn" onClick={() => setPaytable(false)} aria-label="Close paytable" data-testid="button-close-paytable">
                <X size={16} aria-hidden />
              </button>
            </div>
            <FeaturePaytable feature={round.feature} round={round} />
          </aside>
        </div>
      )}

      <div className="obs-live" aria-live="polite" role="status" data-testid="status-live">
        {live}
      </div>
    </div>
  );
}

export default BonusStage;
