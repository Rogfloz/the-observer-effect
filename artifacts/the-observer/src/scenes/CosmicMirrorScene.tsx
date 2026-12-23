import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { COSMIC_MIRROR_ZOOM, REALITY_INFO, formatCredits, type CosmicMirrorBonus } from '@/game';
import { sfx } from '@/audio/sfx';
import { FastForward } from 'lucide-react';
import { ZOOM_ART, ZOOM_SCALES } from './ZoomArt';
import {
  BoardGrid,
  BoardPaidCaption,
  Caption,
  LineCaption,
  RealityRibbon,
  allWinPositions,
  boardSteps,
  dur,
  payWord,
  useScript,
  type SceneProps,
  type Step,
} from './shared';

const LAST = COSMIC_MIRROR_ZOOM.length - 1;

export function CosmicMirrorScene({ round, bonus, reduced, nextTick, isPreview, onEnd, onBank, announce, setReality }: SceneProps<CosmicMirrorBonus>) {
  const steps = useMemo(() => {
    const s: Step[] = COSMIC_MIRROR_ZOOM.map((_, i) => ({ kind: 'zoom', ms: dur(i === LAST ? 2200 : 1150, reduced), b: 0, i }));
    bonus.boards.forEach((board, b) => s.push(...boardSteps(board, b, reduced, 900)));
    return s;
  }, [bonus, reduced]);
  const { step, jump } = useScript(steps, nextTick, onEnd);
  const board = bonus.boards[step.b];
  const name = REALITY_INFO[board.reality].name;
  const inZoom = step.kind === 'zoom';

  useEffect(() => {
    switch (step.kind) {
      case 'zoom':
        if (step.i === 0) setReality('cosmos');
        if (step.i === LAST) {
          sfx.play('mirror');
          announce('The galaxy becomes a neuron inside another mind');
        } else {
          sfx.play('zoom', { index: step.i });
          announce(COSMIC_MIRROR_ZOOM[step.i].label);
        }
        break;
      case 'reveal':
        setReality(board.reality);
        sfx.play('boardReveal');
        announce(`${name} board, one Infinity Wild at reel ${board.wildPosition.reel + 1}, row ${board.wildPosition.row + 1}`);
        break;
      case 'line':
        sfx.play('lineWin', { index: step.i });
        break;
      case 'paid': {
        const sum = bonus.boards.slice(0, step.b + 1).reduce((a, x) => a + x.payout, 0);
        onBank(sum);
        announce(`${name} board ${payWord(isPreview)} ${formatCredits(board.payout)} credits`);
        break;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (inZoom) {
    const stage = step.i;
    const Art = ZOOM_ART[stage];
    const variants = {
      enter: (s: number) => (reduced ? { opacity: 0 } : s === LAST ? { opacity: 0, rotate: -70, scale: 0.85 } : { opacity: 0, scale: 3.2 }),
      center: { opacity: 1, scale: 1, rotate: 0 },
      exit: (s: number) => (reduced ? { opacity: 0 } : s === LAST ? { opacity: 0, rotate: 70, scale: 1.1 } : { opacity: 0, scale: 0.16 }),
    };
    return (
      <>
        <div className="obs-zoom" aria-hidden>
          <AnimatePresence custom={stage} initial={false}>
            <motion.div
              key={stage}
              className="obs-zoom-layer"
              custom={stage}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: reduced ? 0.35 : stage === LAST ? 1.6 : 1.05, ease: [0.45, 0, 0.2, 1] }}
            >
              <Art />
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="obs-zoom-meta">
          <div className="obs-zoom-label">{COSMIC_MIRROR_ZOOM[stage].label}</div>
          <div className="obs-zoom-scale">{ZOOM_SCALES[stage]}</div>
          {stage === LAST && <div className="obs-caption-sub" style={{ marginTop: 6 }}>The galaxy was a thought all along.</div>}
          <div className="obs-dots">
            {COSMIC_MIRROR_ZOOM.map((z, i) => (
              <span key={z.id} className={i <= stage ? 'on' : ''} />
            ))}
          </div>
        </div>
        <button type="button" className="obs-btn obs-btn-ghost" style={{ marginTop: 8 }} onClick={() => jump(COSMIC_MIRROR_ZOOM.length)} data-testid="button-skip-intro">
          <FastForward size={16} aria-hidden /> Skip intro
        </button>
      </>
    );
  }

  const win = step.kind === 'line' ? board.lineWins[step.i] : null;
  const lit = step.kind === 'paid' ? allWinPositions(board) : null;
  const wp = board.wildPosition;

  return (
    <>
      <RealityRibbon boards={bonus.boards} current={step.b} paidUpTo={step.kind === 'paid' ? step.b : step.b - 1} />
      <motion.div
        key={step.b}
        initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduced ? 0.3 : 0.7 }}
      >
        <BoardGrid
          grid={board.grid}
          reality={board.reality}
          reduced={reduced}
          win={win}
          lit={lit}
          label={`${name} mirror board`}
          cellClass={(reel, row) => (step.kind === 'reveal' && reel === wp.reel && row === wp.row ? 'obs-wildmark' : undefined)}
        />
      </motion.div>
      {win ? (
        <LineCaption win={win} reality={board.reality} lineBet={round.lineBet} />
      ) : step.kind === 'paid' ? (
        <BoardPaidCaption board={board} isPreview={isPreview} label={`${name} board`} />
      ) : (
        <Caption main={`${name} · board ${step.b + 1} of 3`} sub={`One Infinity Wild · reel ${wp.reel + 1}, row ${wp.row + 1}`} />
      )}
    </>
  );
}

export default CosmicMirrorScene;
