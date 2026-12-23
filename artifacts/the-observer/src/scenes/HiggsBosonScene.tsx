import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { HIGGS_MASS_MULTIPLIERS, formatCredits, type HiggsBosonBonus } from '@/game';
import { sfx } from '@/audio/sfx';
import { BoardGrid, Caption, LineCaption, allWinPositions, boardSteps, dur, payWord, useScript, type SceneProps, type Step } from './shared';

const MASSES = HIGGS_MASS_MULTIPLIERS.map(([m]) => m);

/** The collider: two beams meet, the detector dial settles on the stored mass. */
function Collider({ active, reduced, mass, measured }: { active: boolean; reduced: boolean; mass: number; measured: boolean }) {
  return (
    <div className="obs-collider" aria-hidden>
      <svg viewBox="0 0 400 60" preserveAspectRatio="none" className="obs-collider-svg">
        <line x1="0" y1="30" x2="400" y2="30" stroke="rgba(185,192,216,.18)" strokeWidth="1" />
        {active && !reduced && (
          <>
            <motion.circle r="4" cy="30" fill="#2EF2E0" initial={{ cx: 0, opacity: 1 }} animate={{ cx: 196, opacity: [1, 1, 0] }} transition={{ duration: 0.75, ease: 'easeIn' }} />
            <motion.circle r="4" cy="30" fill="#F2B544" initial={{ cx: 400, opacity: 1 }} animate={{ cx: 204, opacity: [1, 1, 0] }} transition={{ duration: 0.75, ease: 'easeIn' }} />
          </>
        )}
        {active && (
          <motion.circle cx="200" cy="30" r="22" fill="none" stroke="#FFF3D1" strokeWidth="1.5"
            initial={{ scale: 0.1, opacity: 0 }} animate={{ scale: reduced ? 1 : [0.1, 1.6], opacity: reduced ? [0, 0.6, 0] : [0, 1, 0] }}
            transition={{ duration: reduced ? 0.6 : 0.9, delay: reduced ? 0 : 0.7 }} style={{ transformOrigin: '200px 30px' }} />
        )}
      </svg>
      <div className="obs-detector">
        {MASSES.map((m) => (
          <span key={m} className={`obs-mass-tick ${measured && m === mass ? 'is-on' : ''}`}>×{m}</span>
        ))}
      </div>
    </div>
  );
}

export function HiggsBosonScene({ round, bonus, reduced, nextTick, isPreview, onEnd, onBank, announce }: SceneProps<HiggsBosonBonus>) {
  const steps = useMemo(() => {
    const s: Step[] = [];
    bonus.collisions.forEach((c, b) => {
      s.push({ kind: 'collide', ms: dur(1700, reduced), b, i: 0 });
      s.push(...boardSteps(c.board, b, reduced, 800).filter((x) => x.kind !== 'paid'));
      s.push({ kind: 'mass', ms: dur(1500, reduced), b, i: 0 });
      s.push({ kind: 'paid', ms: dur(1700, reduced), b, i: 0 });
    });
    return s;
  }, [bonus, reduced]);
  const { step } = useScript(steps, nextTick, onEnd);
  const c = bonus.collisions[step.b];
  const board = c.board;
  const n = step.b + 1;

  useEffect(() => {
    switch (step.kind) {
      case 'collide':
        sfx.play('collision');
        announce(`Collision ${n} of ${bonus.collisions.length}`);
        break;
      case 'reveal':
        sfx.play('boardReveal');
        break;
      case 'line':
        sfx.play('lineWin', { index: step.i });
        break;
      case 'mass':
        sfx.play('massReading', { index: Math.max(0, MASSES.indexOf(c.mass)) });
        announce(`Detector measures mass times ${c.mass}`);
        break;
      case 'paid':
        onBank(bonus.collisions.slice(0, n).reduce((a, x) => a + x.payout, 0));
        announce(`Collision ${n}: line wins ${formatCredits(board.payout)} times mass ${c.mass} ${payWord(isPreview)} ${formatCredits(c.payout)} credits`);
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const measured = step.kind === 'mass' || step.kind === 'paid';
  const win = step.kind === 'line' ? board.lineWins[step.i] : null;
  const lit = measured ? allWinPositions(board) : null;
  const showBoard = step.kind !== 'collide';

  return (
    <>
      <div className="obs-ribbon" aria-hidden>
        {bonus.collisions.map((x, i) => {
          const paid = i < step.b || (i === step.b && step.kind === 'paid');
          return (
            <div key={i} className={`obs-ribbon-node ${i === step.b || paid ? 'is-on' : ''}`}>
              <span className="n">Collision {i + 1}</span>
              <span className="p">{paid ? `×${x.mass} · ${formatCredits(x.payout)}` : ''}</span>
            </div>
          );
        })}
      </div>
      <Collider key={step.b} active={step.kind === 'collide'} reduced={reduced} mass={c.mass} measured={measured} />
      <div style={{ position: 'relative' }}>
        <motion.div
          key={`b${step.b}-${showBoard}`}
          initial={showBoard && !reduced ? { opacity: 0, scale: 0.9, filter: 'blur(6px)' } : { opacity: 0 }}
          animate={{ opacity: showBoard ? 1 : 0.15, scale: 1, filter: 'blur(0px)' }}
          transition={{ duration: reduced ? 0.3 : 0.7 }}
        >
          <BoardGrid grid={board.grid} reality={board.reality} reduced={reduced} win={win} lit={lit} label={`Collision ${n} debris board`} />
        </motion.div>
        <AnimatePresence>
          {step.kind === 'mass' && (
            <motion.div key={`m${step.b}`} className="obs-bigword obs-massword" initial={{ opacity: 0, scale: reduced ? 1 : 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0.25 : 0.6 }} aria-hidden>
              ×{c.mass}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {win ? (
        <LineCaption win={win} reality={board.reality} lineBet={round.lineBet} />
      ) : step.kind === 'collide' ? (
        <Caption main={<span className="obs-teal">Two beams meet</span>} sub={`Collision ${n} of ${bonus.collisions.length}`} />
      ) : step.kind === 'mass' ? (
        <Caption main={<>Higgs field mass <span className="obs-gold">×{c.mass}</span></>} sub={`Line wins ${formatCredits(board.payout)}`} />
      ) : step.kind === 'paid' ? (
        <div className="obs-caption" data-testid="text-collision-paid">
          <div className="obs-caption-main">
            {c.payout > 0 ? <>Collision {n} {payWord(isPreview)} <span className="obs-gold">{formatCredits(c.payout)}</span></> : <>Collision {n}: no line wins</>}
          </div>
          <div className="obs-caption-sub">{formatCredits(board.payout)} line wins × mass {c.mass} = {formatCredits(c.payout)}</div>
        </div>
      ) : (
        <Caption main={`Collision ${n} · debris settles`} sub="Evaluating 10 paylines" />
      )}
    </>
  );
}

export default HiggsBosonScene;
