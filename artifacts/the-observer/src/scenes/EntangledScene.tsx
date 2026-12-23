import { useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { formatCredits, type EntangledBonus, type Grid } from '@/game';
import { sfx } from '@/audio/sfx';
import { palette } from '@/theme/palette';
import {
  BoardGrid,
  BoardPaidCaption,
  Caption,
  LineCaption,
  allWinPositions,
  boardSteps,
  dur,
  payWord,
  useScript,
  type SceneProps,
  type Step,
} from './shared';

export function EntangledScene({ round, bonus, reduced, nextTick, isPreview, onEnd, onBank, announce, setReality }: SceneProps<EntangledBonus>) {
  const { board, source, target, initialGrid } = bonus;
  const steps = useMemo(() => {
    const s: Step[] = [
      { kind: 'show', ms: dur(900, reduced), b: 0, i: 0 },
      { kind: 'link', ms: dur(1300, reduced), b: 0, i: 0 },
      { kind: 'source', ms: dur(900, reduced), b: 0, i: 0 },
      { kind: 'travel', ms: dur(1300, reduced), b: 0, i: 0 },
      { kind: 'target', ms: dur(900, reduced), b: 0, i: 0 },
    ];
    s.push(...boardSteps(board, 0, reduced, 600));
    return s;
  }, [board, reduced]);
  const { idx, step } = useScript(steps, nextTick, onEnd);

  useEffect(() => {
    setReality(board.reality);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    switch (step.kind) {
      case 'link':
        sfx.play('transition', { intensity: 0.6 });
        announce(`Reel ${source.reel + 1}, row ${source.row + 1} is entangled with reel ${target.reel + 1}, row ${target.row + 1}`);
        break;
      case 'source':
        sfx.play('collapse', { index: 0 });
        announce('The first position becomes an Infinity Wild');
        break;
      case 'travel':
        sfx.play('entangle');
        break;
      case 'target':
        sfx.play('collapse', { index: 3 });
        announce('The change arrives. Both positions are wild');
        break;
      case 'reveal':
        sfx.play('boardReveal');
        break;
      case 'line':
        sfx.play('lineWin', { index: step.i });
        break;
      case 'paid':
        onBank(board.payout);
        announce(`Board ${payWord(isPreview)} ${formatCredits(board.payout)} credits`);
        break;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const order = ['show', 'link', 'source', 'travel', 'target'];
  const phase = order.indexOf(step.kind);
  const past = phase === -1; // board evaluation steps
  let grid: Grid = initialGrid;
  if (past || phase >= 4) grid = board.grid;
  else if (phase >= 2) grid = initialGrid.map((col, reel) => col.map((s, row) => (reel === source.reel && row === source.row ? 'wild' : s)));

  const sx = source.reel * 100 + 50;
  const sy = source.row * 100 + 50;
  const tx = target.reel * 100 + 50;
  const ty = target.row * 100 + 50;
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2 - 70 - Math.abs(tx - sx) * 0.1;
  const d = `M${sx} ${sy} Q${mx} ${my} ${tx} ${ty}`;
  const showLink = idx >= 1;
  const win = step.kind === 'line' ? board.lineWins[step.i] : null;
  const lit = step.kind === 'paid' ? allWinPositions(board) : null;
  const isLinked = (reel: number, row: number) => (reel === source.reel && row === source.row) || (reel === target.reel && row === target.row);

  const overlay = showLink ? (
    <g opacity={win || lit ? 0.35 : 1}>
      <motion.path
        d={d}
        fill="none"
        stroke={palette.teal}
        strokeOpacity={0.25}
        strokeWidth={10}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        initial={reduced ? { opacity: 0 } : { pathLength: 0 }}
        animate={reduced ? { opacity: 1 } : { pathLength: 1 }}
        transition={{ duration: reduced ? 0.3 : 1, ease: 'easeInOut' }}
      />
      <motion.path
        d={d}
        fill="none"
        stroke={palette.starlight}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray="2 6"
        vectorEffect="non-scaling-stroke"
        initial={reduced ? { opacity: 0 } : { pathLength: 0 }}
        animate={reduced ? { opacity: 1 } : { pathLength: 1 }}
        transition={{ duration: reduced ? 0.3 : 1, ease: 'easeInOut' }}
      />
      {step.kind === 'travel' && !reduced && (
        <g>
          <circle r="7" fill={palette.gold} opacity="0.35">
            <animateMotion dur="1.1s" path={d} fill="freeze" />
          </circle>
          <circle r="3.5" fill="#FFF3D6">
            <animateMotion dur="1.1s" path={d} fill="freeze" />
          </circle>
        </g>
      )}
      {step.kind === 'travel' && reduced && <path d={d} fill="none" stroke={palette.gold} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />}
    </g>
  ) : null;

  return (
    <>
      <BoardGrid
        grid={grid}
        reality={board.reality}
        reduced={reduced}
        win={win}
        lit={lit}
        overlay={overlay}
        cellClass={(reel, row) => (showLink && !win && !lit && isLinked(reel, row) ? 'obs-linked' : undefined)}
      />
      {win ? (
        <LineCaption win={win} reality={board.reality} lineBet={round.lineBet} />
      ) : step.kind === 'paid' ? (
        <BoardPaidCaption board={board} isPreview={isPreview} label="The entangled board" />
      ) : (
        <Caption
          main={
            <span className="obs-teal">
              {
                {
                  show: 'Two distant places',
                  link: 'A filament of light connects them',
                  source: 'One becomes infinite',
                  travel: 'The change travels along the filament',
                  target: 'Two places, one state',
                  reveal: 'Both positions are wild',
                }[step.kind]
              }
            </span>
          }
          sub={`Reel ${source.reel + 1} row ${source.row + 1}  ↔  Reel ${target.reel + 1} row ${target.row + 1}`}
        />
      )}
    </>
  );
}

export default EntangledScene;
