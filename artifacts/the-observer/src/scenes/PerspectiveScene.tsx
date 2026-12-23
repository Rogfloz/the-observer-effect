import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { REALITY_INFO, formatCredits, type PerspectiveBonus } from '@/game';
import { sfx } from '@/audio/sfx';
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

export function PerspectiveScene({ round, bonus, reduced, nextTick, isPreview, onEnd, onBank, announce, setReality }: SceneProps<PerspectiveBonus>) {
  const steps = useMemo(() => {
    const s: Step[] = [];
    bonus.boards.forEach((board, b) => {
      s.push({ kind: 'morph', ms: dur(1400, reduced), b, i: 0 });
      s.push(...boardSteps(board, b, reduced, 800));
    });
    return s;
  }, [bonus, reduced]);
  const { step } = useScript(steps, nextTick, onEnd);
  const board = bonus.boards[step.b];
  const name = REALITY_INFO[board.reality].name;

  useEffect(() => {
    switch (step.kind) {
      case 'morph':
        setReality(board.reality);
        sfx.play('transition');
        announce(`Perspective shifts to ${name}`);
        break;
      case 'reveal':
        sfx.play('boardReveal');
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

  // During a morph the previous grid stays in place and morphs into the new reality.
  const grid = step.kind === 'morph' ? (step.b === 0 ? round.base.grid : bonus.boards[step.b - 1].grid) : board.grid;
  const win = step.kind === 'line' ? board.lineWins[step.i] : null;
  const lit = step.kind === 'paid' ? allWinPositions(board) : null;
  const paidUpTo = step.kind === 'paid' ? step.b : step.b - 1;

  return (
    <>
      <RealityRibbon boards={bonus.boards} current={step.b} paidUpTo={paidUpTo} />
      <div style={{ position: 'relative' }}>
        <motion.div
          key={step.kind === 'morph' ? `m${step.b}` : `b${step.b}`}
          initial={step.kind === 'reveal' && !reduced ? { opacity: 0.4, rotateY: 8, scale: 0.98 } : false}
          animate={{ opacity: 1, rotateY: 0, scale: 1 }}
          transition={{ duration: 0.6 }}
          style={{ transformPerspective: 1200 }}
        >
          <BoardGrid grid={grid} reality={board.reality} reduced={reduced} win={win} lit={lit} label={`${name} bonus board`} />
        </motion.div>
        <AnimatePresence>
          {step.kind === 'morph' && (
            <motion.div
              key={`word-${step.b}`}
              className="obs-bigword"
              initial={{ opacity: 0, y: reduced ? 0 : 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0.25 : 0.6 }}
              aria-hidden
            >
              {name}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {win ? (
        <LineCaption win={win} reality={board.reality} lineBet={round.lineBet} />
      ) : step.kind === 'paid' ? (
        <BoardPaidCaption board={board} isPreview={isPreview} label={`${name} board`} />
      ) : step.kind === 'morph' ? (
        <Caption main={<span className="obs-teal">{step.b === 0 ? 'Looking inward' : 'The same pattern, one scale larger'}</span>} sub={REALITY_INFO[board.reality].description} />
      ) : (
        <Caption main={`${name} · board ${step.b + 1} of 3`} sub="Evaluating 10 paylines" />
      )}
    </>
  );
}

export default PerspectiveScene;
