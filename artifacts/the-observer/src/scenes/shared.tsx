import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  PAYLINES,
  REALITY_INFO,
  SYMBOLS,
  formatCredits,
  type BoardResult,
  type BonusResult,
  type Grid,
  type LineWin,
  type Position,
  type Reality,
  type RoundResult,
} from '@/game';
import { SymbolArt } from '@/components/symbols/SymbolArt';
import { palette, realityPalette } from '@/theme/palette';

export interface SceneProps<B extends BonusResult> {
  round: RoundResult;
  bonus: B;
  reduced: boolean;
  /** Increments each time the player asks to advance early. */
  nextTick: number;
  isPreview: boolean;
  /** The sequence finished: go to totals. */
  onEnd: () => void;
  /** Running total so far (always a sum of stored payouts). */
  onBank: (amount: number) => void;
  announce: (message: string) => void;
  setReality: (reality: Reality) => void;
}

export interface Step {
  kind: string;
  ms: number;
  /** Board / round index. */
  b: number;
  /** Sub-index (line, ring, cluster, zoom stage, cell). */
  i: number;
}

export const dur = (ms: number, reduced: boolean) => (reduced ? Math.round(ms * 0.65) : ms);
export const lineMs = (count: number, reduced: boolean) => dur(Math.max(620, Math.min(1050, 3600 / Math.max(1, count))), reduced);
export const payWord = (isPreview: boolean) => (isPreview ? 'would pay' : 'pays');
export const posKey = (p: Position) => `${p.reel},${p.row}`;

/** A timed step sequence. Advances on its own, or early on nextTick. */
export function useScript(steps: Step[], nextTick: number, onEnd: () => void) {
  const [idx, setIdx] = useState(0);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  const ended = useRef(false);

  useEffect(() => {
    if (idx >= steps.length) {
      if (!ended.current) {
        ended.current = true;
        endRef.current();
      }
      return;
    }
    const timer = window.setTimeout(() => setIdx((i) => i + 1), steps[idx].ms);
    return () => window.clearTimeout(timer);
  }, [idx, steps]);

  const lastTick = useRef(nextTick);
  useEffect(() => {
    if (nextTick !== lastTick.current) {
      lastTick.current = nextTick;
      setIdx((i) => Math.min(i + 1, steps.length));
    }
  }, [nextTick, steps.length]);

  const safe = Math.min(idx, steps.length - 1);
  return { idx: safe, step: steps[safe], jump: setIdx };
}

/** Standard steps for revealing an evaluated reel board. */
export function boardSteps(board: BoardResult, b: number, reduced: boolean, revealMs = 900): Step[] {
  const steps: Step[] = [{ kind: 'reveal', ms: dur(revealMs, reduced), b, i: 0 }];
  board.lineWins.forEach((_, i) => steps.push({ kind: 'line', ms: lineMs(board.lineWins.length, reduced), b, i }));
  steps.push({ kind: 'paid', ms: dur(1200, reduced), b, i: 0 });
  return steps;
}

export function allWinPositions(board: BoardResult): Position[] {
  return board.lineWins.flatMap((w) => w.positions);
}

interface BoardGridProps {
  grid: Grid;
  reality: Reality;
  reduced: boolean;
  win?: LineWin | null;
  lit?: Position[] | null;
  renderCell?: (reel: number, row: number) => ReactNode | undefined;
  cellClass?: (reel: number, row: number) => string | undefined;
  overlay?: ReactNode;
  wells?: boolean;
  className?: string;
  label?: string;
}

export function BoardGrid({ grid, reality, reduced, win, lit, renderCell, cellClass, overlay, wells = true, className = '', label }: BoardGridProps) {
  const winList = win?.positions ?? lit ?? [];
  const winSet = new Set(winList.map(posKey));
  const tone = realityPalette[reality];
  const cells: ReactNode[] = [];
  for (let row = 0; row < 3; row++) {
    for (let reel = 0; reel < 5; reel++) {
      const sym = grid[reel][row];
      const key = `${reel},${row}`;
      const isWin = winSet.has(key);
      const state = win ? (isWin ? 'win' : 'dim') : isWin ? 'win' : 'idle';
      const custom = renderCell?.(reel, row);
      cells.push(
        <div
          key={key}
          role="img"
          aria-label={`Reel ${reel + 1}, row ${row + 1}: ${SYMBOLS[sym].names[reality]}`}
          className={`obs-cell ${isWin ? 'obs-cell-win' : ''} ${cellClass?.(reel, row) ?? ''}`}
          data-testid={`cell-${reel}-${row}`}
        >
          {custom !== undefined ? custom : <SymbolArt symbol={sym} reality={reality} state={state} decorative />}
        </div>,
      );
    }
  }
  return (
    <div
      role="group"
      aria-label={label ?? `${REALITY_INFO[reality].name} board`}
      className={`obs-board ${wells ? 'obs-wells' : ''} ${className}`}
      style={{ ['--board-tone' as string]: tone.primary }}
    >
      {cells}
      <svg className="obs-board-overlay" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden>
        {win && (
          <g key={`line-${win.lineIndex}`}>
            <motion.polyline
              points={PAYLINES[win.lineIndex].map((r, reel) => `${reel * 100 + 50},${r * 100 + 50}`).join(' ')}
              fill="none"
              stroke={palette.gold}
              strokeOpacity={0.25}
              strokeWidth={12}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              initial={reduced ? { opacity: 0 } : { pathLength: 0 }}
              animate={reduced ? { opacity: 1 } : { pathLength: 1 }}
              transition={{ duration: reduced ? 0.2 : 0.45, ease: 'easeOut' }}
            />
            <motion.polyline
              points={PAYLINES[win.lineIndex].map((r, reel) => `${reel * 100 + 50},${r * 100 + 50}`).join(' ')}
              fill="none"
              stroke={tone.glow}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              initial={reduced ? { opacity: 0 } : { pathLength: 0 }}
              animate={reduced ? { opacity: 1 } : { pathLength: 1 }}
              transition={{ duration: reduced ? 0.2 : 0.45, ease: 'easeOut' }}
            />
          </g>
        )}
        {overlay}
      </svg>
    </div>
  );
}

export function LineCaption({ win, reality, lineBet }: { win: LineWin; reality: Reality; lineBet: number }) {
  return (
    <div className="obs-caption" data-testid="text-line-win">
      <div className="obs-caption-main">
        Line {win.lineIndex + 1} · {win.count} × {SYMBOLS[win.symbol].names[reality]}
      </div>
      <div className="obs-caption-sub">
        {win.multiplier} × line bet {formatCredits(lineBet)} = <span className="obs-gold">{formatCredits(win.payout)}</span>
      </div>
    </div>
  );
}

export function BoardPaidCaption({ board, isPreview, label }: { board: BoardResult; isPreview: boolean; label: string }) {
  return (
    <div className="obs-caption" data-testid="text-board-paid">
      <div className="obs-caption-main">
        {board.payout > 0 ? (
          <>
            {label} {payWord(isPreview)} <span className="obs-gold">{formatCredits(board.payout)}</span>
          </>
        ) : (
          <>{label}: no line wins</>
        )}
      </div>
      <div className="obs-caption-sub">
        {board.lineWins.length} winning line{board.lineWins.length === 1 ? '' : 's'}
      </div>
    </div>
  );
}

export function Caption({ main, sub }: { main: ReactNode; sub?: ReactNode }) {
  return (
    <div className="obs-caption">
      <div className="obs-caption-main">{main}</div>
      {sub && <div className="obs-caption-sub">{sub}</div>}
    </div>
  );
}

export function RealityRibbon({ boards, current, paidUpTo }: { boards: BoardResult[]; current: number; paidUpTo: number }) {
  return (
    <div className="obs-ribbon" aria-hidden>
      {boards.map((b, i) => (
        <div key={i} style={{ display: 'contents' }}>
          {i > 0 && <span className="obs-ribbon-line" />}
          <div className={`obs-ribbon-node ${i === current || i <= paidUpTo ? 'is-on' : ''}`}>
            <span className="n" style={{ color: i === current ? realityPalette[b.reality].primary : undefined }}>
              {REALITY_INFO[b.reality].name}
            </span>
            <span className="p">{i <= paidUpTo ? formatCredits(b.payout) : ''}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Deterministic PRNG for decorative procedural art. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
