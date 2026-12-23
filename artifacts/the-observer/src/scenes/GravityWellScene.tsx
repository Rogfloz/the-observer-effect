import { useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { SYMBOLS, formatCredits, type GravityRound, type GravityWellBonus, type Reality } from '@/game';
import { sfx } from '@/audio/sfx';
import { SymbolArt } from '@/components/symbols/SymbolArt';
import { palette } from '@/theme/palette';
import { BoardGrid, Caption, dur, payWord, useScript, type SceneProps, type Step } from './shared';

const RADII = [20, 32, 44];
const SIZES = [11.5, 13, 14.5];
const RING_NAMES = ['Inner', 'Middle', 'Outer'];

function RingField({ round, reality, reduced, lit, roundKey }: { round: GravityRound; reality: Reality; reduced: boolean; lit: Set<number>; roundKey: number }) {
  return (
    <div className="obs-rings" role="group" aria-label="Three concentric rings">
      <svg className="obs-rings-svg" viewBox="0 0 100 100" aria-hidden>
        {RADII.map((r, ri) => (
          <circle
            key={ri}
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={lit.has(ri) ? palette.gold : 'rgba(46,242,224,0.22)'}
            strokeWidth={lit.has(ri) ? 0.6 : 0.25}
            strokeDasharray={lit.has(ri) ? undefined : '0.6 1.4'}
          />
        ))}
      </svg>
      <div className="obs-hole" aria-hidden>
        <div className="obs-hole-disk" />
        <div className="obs-hole-core" />
      </div>
      {round.rings.map((ring, ri) => {
        const from = ri % 2 ? 120 : -120;
        const t = { duration: reduced ? 0.35 : 1.3, delay: reduced ? 0 : ri * 0.12, ease: [0.2, 0.7, 0.2, 1] as const };
        return (
          <motion.div
            key={`${roundKey}-${ri}`}
            className="obs-ring-layer"
            initial={reduced ? { opacity: 0 } : { rotate: from, opacity: 0, scale: 0.55 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            transition={t}
          >
            {ring.symbols.map((s, si) => {
              const a = ((-90 + si * 72) * Math.PI) / 180;
              const isWin = !!ring.win && lit.has(ri) && ring.win.indices.includes(si);
              const state = lit.size > 0 ? (isWin ? 'win' : 'dim') : 'idle';
              return (
                <div
                  key={si}
                  className={`obs-ring-slot ${isWin ? 'is-win' : ''}`}
                  style={{ left: `${50 + RADII[ri] * Math.cos(a)}%`, top: `${50 + RADII[ri] * Math.sin(a)}%`, width: `${SIZES[ri]}%` }}
                  role="img"
                  aria-label={`${RING_NAMES[ri]} ring slot ${si + 1}: ${SYMBOLS[s].names[reality]}`}
                >
                  <motion.div initial={reduced ? false : { rotate: -from }} animate={{ rotate: 0 }} transition={t}>
                    <SymbolArt symbol={s} reality={reality} state={state} decorative />
                  </motion.div>
                </div>
              );
            })}
          </motion.div>
        );
      })}
    </div>
  );
}

export function GravityWellScene({ round, bonus, reduced, nextTick, isPreview, onEnd, onBank, announce, setReality }: SceneProps<GravityWellBonus>) {
  const reality = round.reality;
  const steps = useMemo(() => {
    const s: Step[] = [
      { kind: 'board', ms: dur(900, reduced), b: 0, i: 0 },
      { kind: 'fold', ms: dur(1500, reduced), b: 0, i: 0 },
    ];
    bonus.rounds.forEach((r, b) => {
      s.push({ kind: 'fill', ms: dur(1600, reduced), b, i: 0 });
      r.rings.forEach((ring, i) => {
        if (ring.win) s.push({ kind: 'ring', ms: dur(950, reduced), b, i });
      });
      s.push({ kind: 'paid', ms: dur(1000, reduced), b, i: 0 });
    });
    s.push({ kind: 'return', ms: dur(1500, reduced), b: bonus.rounds.length - 1, i: 0 });
    return s;
  }, [bonus, reduced]);
  const { step } = useScript(steps, nextTick, onEnd);
  const current = bonus.rounds[step.b];

  useEffect(() => {
    setReality(reality);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    switch (step.kind) {
      case 'fold':
        sfx.play('gravityDrop');
        announce('A black hole forms and folds the reels into three rings');
        break;
      case 'fill':
        sfx.play('gravityDrop', { intensity: 0.5 });
        sfx.play('boardReveal', { delay: 0.9 });
        announce(`Round ${step.b + 1} of ${bonus.rounds.length}`);
        break;
      case 'ring': {
        const w = current.rings[step.i].win;
        sfx.play('ringWin', { index: step.i });
        if (w) announce(`${RING_NAMES[step.i]} ring: ${w.count} ${SYMBOLS[w.symbol].names[reality]}, ${payWord(isPreview)} ${formatCredits(w.payout)}`);
        break;
      }
      case 'paid': {
        const sum = bonus.rounds.slice(0, step.b + 1).reduce((a, r) => a + r.payout, 0);
        onBank(sum);
        announce(`Round ${step.b + 1} ${payWord(isPreview)} ${formatCredits(current.payout)} credits`);
        break;
      }
      case 'return':
        sfx.play('transition');
        announce('The rings unfold back into the reels');
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const lit = new Set<number>();
  if (step.kind === 'ring' || step.kind === 'paid') {
    current.rings.forEach((r, i) => {
      if (r.win && (step.kind === 'paid' || i <= step.i)) lit.add(i);
    });
  }
  const ringWin = step.kind === 'ring' ? current.rings[step.i].win : null;

  let view;
  if (step.kind === 'board' || step.kind === 'fold' || step.kind === 'return') {
    const folding = step.kind === 'fold';
    view = (
      <div className="obs-stage-center">
        <motion.div
          key={step.kind}
          initial={step.kind === 'return' ? (reduced ? { opacity: 0 } : { opacity: 0, scale: 0.3, rotate: -30 }) : false}
          animate={folding ? (reduced ? { opacity: 0 } : { opacity: 0, scale: 0.15, rotate: 40 }) : { opacity: 1, scale: 1, rotate: 0 }}
          transition={{ duration: reduced ? 0.5 : 1.3, ease: [0.6, 0, 0.3, 1] }}
        >
          <BoardGrid grid={round.base.grid} reality={reality} reduced={reduced} label="Triggering board" />
        </motion.div>
        {folding && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: reduced ? 0.5 : 1.2, delay: reduced ? 0 : 0.3 }}
            style={{ width: 'min(30vw, 180px)', aspectRatio: '1', position: 'relative' }}
            aria-hidden
          >
            <div className="obs-hole" style={{ width: '70%' }}>
              <div className="obs-hole-disk" />
              <div className="obs-hole-core" />
            </div>
          </motion.div>
        )}
      </div>
    );
  } else {
    view = <RingField round={current} reality={reality} reduced={reduced} lit={lit} roundKey={step.b} />;
  }

  return (
    <>
      <div className="obs-ribbon" aria-hidden>
        {bonus.rounds.map((r, i) => {
          const done = i < step.b || (i === step.b && (step.kind === 'paid' || step.kind === 'return'));
          return (
            <div key={i} style={{ display: 'contents' }}>
              {i > 0 && <span className="obs-ribbon-line" />}
              <div className={`obs-ribbon-node ${i === step.b || done ? 'is-on' : ''}`}>
                <span className="n">Round {i + 1}</span>
                <span className="p">{done ? formatCredits(r.payout) : ''}</span>
              </div>
            </div>
          );
        })}
      </div>
      {view}
      {ringWin ? (
        <Caption
          main={
            <>
              {RING_NAMES[step.i]} ring · {ringWin.count} × {SYMBOLS[ringWin.symbol].names[reality]}
            </>
          }
          sub={
            <>
              {ringWin.multiplier} × total bet {formatCredits(round.totalBet)} = <span className="obs-gold">{formatCredits(ringWin.payout)}</span>
            </>
          }
        />
      ) : step.kind === 'paid' ? (
        <Caption
          main={
            current.payout > 0 ? (
              <>
                Round {step.b + 1} {payWord(isPreview)} <span className="obs-gold">{formatCredits(current.payout)}</span>
              </>
            ) : (
              <>Round {step.b + 1}: no ring wins</>
            )
          }
          sub={`${lit.size} paying ring${lit.size === 1 ? '' : 's'}`}
        />
      ) : (
        <Caption
          main={
            <span className="obs-teal">
              {step.kind === 'board'
                ? 'The reels feel the pull'
                : step.kind === 'fold'
                  ? 'Everything falls inward'
                  : step.kind === 'return'
                    ? 'Spacetime relaxes'
                    : `Round ${step.b + 1} of ${bonus.rounds.length}`}
            </span>
          }
          sub={step.kind === 'fill' ? '3 of a kind in a ring pays · order does not matter' : undefined}
        />
      )}
    </>
  );
}

export default GravityWellScene;
