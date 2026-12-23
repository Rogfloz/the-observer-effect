import { useMemo, type ReactNode } from 'react';
import { REGULAR_SYMBOLS, PAYLINES, SYMBOLS, type Grid, type LineWin, type Position, type Reality, type SymbolId } from '@/game';
import { SymbolArt, type SymbolState } from './symbols/SymbolArt';

interface Props {
  grid: Grid;
  reality: Reality;
  spinning: boolean;
  /** Reels already stopped (0–5). */
  stopped: number;
  /** Stable per round; landing animations play once per key. */
  boardKey: string;
  highlight: Position[] | null;
  activeLine: LineWin | null;
  scatterGlow: Position[] | null;
  reduced: boolean;
  celebrate: boolean;
  children?: ReactNode;
}

const has = (list: Position[] | null, reel: number, row: number) => !!list?.some((p) => p.reel === reel && p.row === row);

export function ReelBoard({ grid, reality, spinning, stopped, boardKey, highlight, activeLine, scatterGlow, reduced, celebrate, children }: Props) {
  // Cosmetic motion strips: regular symbols only, so no fake scatters ever flash past.
  const strips = useMemo<SymbolId[][]>(
    () => Array.from({ length: 5 }, () => Array.from({ length: 6 }, () => REGULAR_SYMBOLS[Math.floor(Math.random() * REGULAR_SYMBOLS.length)])),
    [boardKey],
  );
  const animateLanding = boardKey !== 'intro';

  return (
    <div className="board" data-celebrate={celebrate}>
      <span className="board-tick tl" aria-hidden />
      <span className="board-tick tr" aria-hidden />
      <span className="board-tick bl" aria-hidden />
      <span className="board-tick br" aria-hidden />
      <div className="reels" role="group" aria-label={`Reels, shown in ${reality}`}>
        {grid.map((col, reel) => {
          const isSpinning = spinning && reel >= stopped;
          return (
            <div className="reel" key={reel}>
              {isSpinning ? (
                <div className={reduced ? 'reel-strip reel-strip--reduced' : 'reel-strip'} aria-hidden style={{ animationDelay: `${-reel * 70}ms` }}>
                  {(reduced ? strips[reel].slice(0, 3) : [...strips[reel], ...strips[reel]]).map((s, i) => (
                    <div className="cell" key={i}>
                      <SymbolArt symbol={s} reality={reality} decorative />
                    </div>
                  ))}
                </div>
              ) : (
                col.map((s, row) => {
                  let state: SymbolState = 'idle';
                  if (highlight) state = has(highlight, reel, row) ? 'win' : 'dim';
                  const glow = has(scatterGlow, reel, row);
                  return (
                    <div
                      key={`${boardKey}-${reel}-${row}`}
                      className={['cell', animateLanding ? (reduced ? 'cell-fade' : 'cell-land') : '', glow ? 'cell-scatter' : ''].join(' ')}
                      style={{ animationDelay: reduced ? undefined : `${row * 45}ms` }}
                      role="img"
                      aria-label={`Reel ${reel + 1}, row ${row + 1}: ${SYMBOLS[s].names[reality]}`}
                      data-testid={`cell-${reel}-${row}`}
                    >
                      <SymbolArt symbol={s} reality={reality} state={state} decorative />
                    </div>
                  );
                })
              )}
            </div>
          );
        })}
        {activeLine && <PaylineOverlay key={`${boardKey}-${activeLine.lineIndex}`} line={activeLine} />}
      </div>
      {children}
    </div>
  );
}

function PaylineOverlay({ line }: { line: LineWin }) {
  const rows = PAYLINES[line.lineIndex];
  const all = rows.map((row, reel) => `${reel * 100 + 50},${row * 100 + 50}`).join(' ');
  const win = rows.slice(0, line.count).map((row, reel) => `${reel * 100 + 50},${row * 100 + 50}`).join(' ');
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden>
      <polyline points={all} fill="none" stroke="var(--r-primary)" strokeOpacity="0.25" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeDasharray="4 6" />
      <polyline points={win} fill="none" stroke="var(--gold)" strokeOpacity="0.35" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <polyline className="payline-draw" points={win} fill="none" stroke="#FFE3A6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
