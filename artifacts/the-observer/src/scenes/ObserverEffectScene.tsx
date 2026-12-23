import { useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { ALL_SYMBOLS, FEATURES, SYMBOLS, formatCredits, type ObserverEffectBonus, type Reality } from '@/game';
import { sfx } from '@/audio/sfx';
import { SymbolArt } from '@/components/symbols/SymbolArt';
import {
  BoardGrid,
  BoardPaidCaption,
  Caption,
  LineCaption,
  allWinPositions,
  boardSteps,
  dur,
  payWord,
  posKey,
  useScript,
  type SceneProps,
  type Step,
} from './shared';

const CLOUD_SYMBOLS = ALL_SYMBOLS.filter((s) => s !== 'observer');

function Cloud({ reality, seed }: { reality: Reality; seed: number }) {
  return (
    <div className="obs-cloud" aria-hidden>
      <div className="obs-cloud-haze" style={{ animationDelay: `${-seed * 1.3}s` }} />
      {CLOUD_SYMBOLS.map((s, n) => (
        <div key={s} className="obs-cloud-layer" style={{ animationDelay: `${(n * 0.6 + seed * 0.37) % 3.6}s` }}>
          <SymbolArt symbol={s} reality={reality} decorative />
        </div>
      ))}
    </div>
  );
}

export function ObserverEffectScene({ round, bonus, reduced, nextTick, isPreview, onEnd, onBank, announce, setReality }: SceneProps<ObserverEffectBonus>) {
  const { board, superposed } = bonus;
  const steps = useMemo(() => {
    const s: Step[] = [{ kind: 'clouds', ms: dur(2400, reduced), b: 0, i: 0 }];
    superposed.forEach((_, i) => s.push({ kind: 'collapse', ms: dur(520, reduced), b: 0, i }));
    s.push(...boardSteps(board, 0, reduced, 800));
    return s;
  }, [board, superposed, reduced]);
  const { step } = useScript(steps, nextTick, onEnd);

  useEffect(() => {
    setReality(board.reality);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    switch (step.kind) {
      case 'clouds':
        sfx.play('superposition');
        announce(`${superposed.length} positions are clouds of possibility`);
        break;
      case 'collapse': {
        sfx.play('collapse', { index: step.i });
        const p = superposed[step.i];
        announce(`Reel ${p.reel + 1}, row ${p.row + 1} resolves to ${SYMBOLS[board.grid[p.reel][p.row]].names[board.reality]}`);
        break;
      }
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

  const resolved = step.kind === 'clouds' ? 0 : step.kind === 'collapse' ? step.i + 1 : superposed.length;
  const cloudIndex = new Map(superposed.map((p, i) => [posKey(p), i]));
  const win = step.kind === 'line' ? board.lineWins[step.i] : null;
  const lit = step.kind === 'paid' ? allWinPositions(board) : null;

  return (
    <>
      <BoardGrid
        grid={board.grid}
        reality={board.reality}
        reduced={reduced}
        win={win}
        lit={lit}
        renderCell={(reel, row) => {
          const i = cloudIndex.get(`${reel},${row}`);
          if (i === undefined) return undefined;
          if (i >= resolved) return <Cloud reality={board.reality} seed={i} />;
          const sym = board.grid[reel][row];
          const isWin = (win?.positions ?? lit ?? []).some((p) => p.reel === reel && p.row === row);
          return (
            <motion.div
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.5, filter: 'blur(8px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              transition={{ duration: reduced ? 0.25 : 0.5, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <SymbolArt symbol={sym} reality={board.reality} state={win ? (isWin ? 'win' : 'dim') : isWin ? 'win' : 'idle'} decorative />
            </motion.div>
          );
        }}
        cellClass={(reel, row) => (cloudIndex.has(`${reel},${row}`) && step.kind !== 'line' && step.kind !== 'paid' ? 'obs-linked' : undefined)}
      />
      {win ? (
        <LineCaption win={win} reality={board.reality} lineBet={round.lineBet} />
      ) : step.kind === 'paid' ? (
        <BoardPaidCaption board={board} isPreview={isPreview} label="The observed board" />
      ) : step.kind === 'reveal' ? (
        <Caption main="Every possibility has become a fact" sub="Evaluating 10 paylines" />
      ) : (
        <Caption
          main={<span className="obs-teal">{resolved === 0 ? 'Superposition' : `Collapse ${resolved} of ${superposed.length}`}</span>}
          sub="These values were fixed before the reveal began"
        />
      )}
      <p className="obs-disclaimer" data-testid="text-disclaimer">
        {FEATURES.observerEffect.rules[3]} Clicking, waiting or watching does not change what appears.
      </p>
    </>
  );
}

export default ObserverEffectScene;
