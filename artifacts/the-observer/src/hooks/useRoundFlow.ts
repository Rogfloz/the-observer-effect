import { useCallback, useEffect, useRef, useState } from 'react';
import { sfx } from '@/audio/sfx';
import { classifyOutcome, FEATURES, formatCredits, outcomeLabel, type GameActions, type GameState, type LineWin, type OutcomeKind } from '@/game';

export type FaceMood = 'rest' | 'watch' | 'joy' | 'awe';

function playOutcome(kind: OutcomeKind, delay = 0) {
  if (kind === 'returned' || kind === 'even') sfx.play('returned', { delay });
  else if (kind === 'win') sfx.play('winSmall', { delay });
  else if (kind === 'big') sfx.play('winBig', { delay });
  else if (kind === 'epic') sfx.play('winEpic', { delay });
}

/**
 * Drives the on-screen presentation of a precomputed round:
 * reel stops → line presentation → (trigger → bonus → settlement) → idle.
 * Never decides anything; it only reveals state.round.
 */
export function useRoundFlow(state: GameState, actions: GameActions, reduced: boolean) {
  const { phase, round } = state;
  const roundId = round?.id ?? null;
  const [stopped, setStopped] = useState(5);
  const [lineIdx, setLineIdx] = useState(-1);
  const [triggerShown, setTriggerShown] = useState(false);
  const [announce, setAnnounce] = useState('');
  const [kick, setKick] = useState(0);

  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const roundRef = useRef(round);
  roundRef.current = round;
  const stateRef = useRef(state);
  stateRef.current = state;

  // 1. Reels spinning → stop left to right at a steady cadence.
  useEffect(() => {
    const r = roundRef.current;
    if (phase !== 'spinning' || !r) return;
    const red = reducedRef.current;
    setStopped(0);
    setLineIdx(-1);
    setTriggerShown(false);
    setAnnounce('Spinning');
    sfx.play('spinStart');
    setKick((k) => k + 1);
    const first = red ? 220 : 640;
    const gap = red ? 90 : 250;
    const timers: number[] = [];
    let scatters = 0;
    for (let i = 0; i < 5; i++) {
      timers.push(
        window.setTimeout(() => {
          setStopped(i + 1);
          sfx.play('reelStop', { index: i });
          for (const s of r.base.grid[i]) {
            if (s === 'observer') {
              sfx.play('scatterLand', { index: scatters });
              scatters++;
              setKick((k) => k + 1);
            }
          }
        }, first + gap * i),
      );
    }
    timers.push(window.setTimeout(() => actionsRef.current.reelsStopped(), first + gap * 4 + (red ? 140 : 320)));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [phase, roundId]);

  // 2–4. Base result presentation.
  useEffect(() => {
    const r = roundRef.current;
    if (phase !== 'baseResult' || !r) return;
    setStopped(5);
    const wins = r.base.lineWins;
    const step = 950;
    const timers: number[] = [];
    let interval: number | undefined;
    if (wins.length) {
      let n = 1;
      setLineIdx(0);
      sfx.play('lineWin', { index: 0 });
      interval = window.setInterval(() => {
        setLineIdx(n % wins.length);
        if (n < wins.length) sfx.play('lineWin', { index: n });
        n++;
      }, step);
    }
    if (r.bonus && r.feature) {
      const name = FEATURES[r.feature].name;
      const at = wins.length ? Math.min(wins.length, 3) * step : 380;
      if (r.base.payout > 0) setAnnounce(`Lines paid ${formatCredits(r.base.payout)}`);
      timers.push(
        window.setTimeout(() => {
          if (interval) window.clearInterval(interval);
          setLineIdx(-1);
          setTriggerShown(true);
          sfx.play('featureTrigger');
          setKick((k) => k + 1);
          setAnnounce(`Bonus triggered: ${name}`);
        }, at),
      );
      timers.push(window.setTimeout(() => actionsRef.current.beginBonus(), at + (reducedRef.current ? 2600 : 3600)));
    } else {
      const o = classifyOutcome(r.base.payout, r.totalBet);
      const lines = wins.length ? ` on ${wins.length} line${wins.length === 1 ? '' : 's'}` : '';
      setAnnounce(o.celebrate ? `${outcomeLabel(o)}${lines}` : outcomeLabel(o));
      playOutcome(o.kind, wins.length ? 0.25 : 0);
      if (o.celebrate) setKick((k) => k + 1);
      const base = o.kind === 'epic' ? 5200 : o.kind === 'big' ? 4000 : o.kind === 'none' ? 1000 : 2200;
      const hold = Math.max(base, wins.length ? wins.length * step + 800 : 0);
      timers.push(window.setTimeout(() => actionsRef.current.finishRound(), hold));
    }
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      if (interval) window.clearInterval(interval);
    };
  }, [phase, roundId]);

  // Bonus + settlement + idle.
  useEffect(() => {
    const r = roundRef.current;
    if (phase === 'bonus' && r?.feature) {
      setLineIdx(-1);
      setAnnounce(`${FEATURES[r.feature].name} bonus in progress`);
      return;
    }
    if (phase === 'settlement' && r) {
      setTriggerShown(false);
      const o = classifyOutcome(r.totalPayout, r.totalBet);
      setAnnounce(`Round total: ${outcomeLabel(o)}. Base ${formatCredits(r.basePayout)} plus bonus ${formatCredits(r.bonusPayout)}.`);
      sfx.play('total');
      playOutcome(o.kind, 0.35);
      const timer = window.setTimeout(() => actionsRef.current.finishRound(), 7000);
      return () => window.clearTimeout(timer);
    }
    if (phase === 'idle') {
      setStopped(5);
      setLineIdx(-1);
      setTriggerShown(false);
    }
    return undefined;
  }, [phase, roundId]);

  /** Spin, or skip the current presentation and spin straight away (steps 4a / 5). */
  const requestSpin = useCallback(() => {
    const s = stateRef.current;
    const a = actionsRef.current;
    if (s.phase === 'idle') {
      a.spin();
      return;
    }
    if ((s.phase === 'baseResult' && s.round && !s.round.bonus) || s.phase === 'settlement') {
      a.finishRound();
      a.spin();
    }
  }, []);

  const activeLine: LineWin | null = phase === 'baseResult' && round && lineIdx >= 0 ? round.base.lineWins[lineIdx] ?? null : null;
  const canSkipToSpin = (phase === 'baseResult' && !!round && !round.bonus) || phase === 'settlement';

  let mood: FaceMood = 'rest';
  if (phase === 'spinning') mood = 'watch';
  else if (phase === 'bonus' || triggerShown) mood = 'awe';
  else if (phase === 'baseResult' && round && classifyOutcome(round.base.payout, round.totalBet).celebrate) mood = 'joy';
  else if (phase === 'settlement' && round && classifyOutcome(round.totalPayout, round.totalBet).celebrate) mood = 'joy';

  return { stopped, activeLine, triggerShown, announce, kick, mood, requestSpin, canSkipToSpin };
}
