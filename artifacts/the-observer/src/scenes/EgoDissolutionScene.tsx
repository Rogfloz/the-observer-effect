import { useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SYMBOLS, formatCredits, type ClusterRound, type EgoDissolutionBonus, type Position, type Reality } from '@/game';
import { sfx } from '@/audio/sfx';
import { SymbolArt } from '@/components/symbols/SymbolArt';
import { palette, realityPalette } from '@/theme/palette';
import { BoardGrid, Caption, dur, payWord, posKey, useScript, type SceneProps, type Step } from './shared';

const CLUSTER_COLORS = [palette.gold, palette.teal, palette.violetSoft, '#FF8FCF', '#3DDC97', '#4CC3FF'];

function outline(positions: Position[]): string {
  const set = new Set(positions.map(posKey));
  let d = '';
  const inset = 6;
  for (const p of positions) {
    const x = p.reel * 100;
    const y = p.row * 100;
    const has = (r: number, w: number) => set.has(`${r},${w}`);
    const l = has(p.reel - 1, p.row) ? x : x + inset;
    const r = has(p.reel + 1, p.row) ? x + 100 : x + 100 - inset;
    const t = has(p.reel, p.row - 1) ? y : y + inset;
    const b = has(p.reel, p.row + 1) ? y + 100 : y + 100 - inset;
    if (!has(p.reel, p.row - 1)) d += `M${l} ${t}H${r}`;
    if (!has(p.reel, p.row + 1)) d += `M${l} ${b}H${r}`;
    if (!has(p.reel - 1, p.row)) d += `M${l} ${t}V${b}`;
    if (!has(p.reel + 1, p.row)) d += `M${r} ${t}V${b}`;
  }
  return d;
}

function Field({ data, reality, reduced, shown, roundKey }: { data: ClusterRound | null; reality: Reality; reduced: boolean; shown: number; roundKey: number }) {
  const visible = data ? data.clusters.slice(0, shown) : [];
  const owner = new Map<string, number>();
  visible.forEach((c, ci) => c.positions.forEach((p) => owner.set(posKey(p), ci)));
  const cells = [];
  for (let row = 0; row < 5; row++) {
    for (let reel = 0; reel < 5; reel++) {
      const key = `${reel},${row}`;
      if (!data) {
        cells.push(
          <div key={key} className="obs-cell" aria-hidden>
            <motion.span
              className="obs-lattice-dot"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: reduced ? 0 : (Math.abs(reel - 2) + Math.abs(row - 2)) * 0.08, duration: 0.4 }}
            />
          </div>,
        );
        continue;
      }
      const sym = data.field[reel][row];
      const state = visible.length ? (owner.has(key) ? 'win' : 'dim') : 'idle';
      cells.push(
        <div key={key} className="obs-cell" role="img" aria-label={`Column ${reel + 1}, row ${row + 1}: ${SYMBOLS[sym].names[reality]}`}>
          <motion.div
            key={`${roundKey}-${key}`}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: reduced ? 0.25 : 0.45, delay: reduced ? 0 : (reel + row) * 0.035 }}
          >
            <SymbolArt symbol={sym} reality={reality} state={state} decorative />
          </motion.div>
        </div>,
      );
    }
  }
  return (
    <div className="obs-field" role="group" aria-label="Five by five field">
      {cells}
      <svg className="obs-board-overlay" viewBox="0 0 500 500" aria-hidden>
        {visible.map((c, ci) => {
          const color = CLUSTER_COLORS[ci % CLUSTER_COLORS.length];
          return (
            <g key={`${roundKey}-${ci}`}>
              {c.positions.map((p) => (
                <rect key={posKey(p)} x={p.reel * 100 + 4} y={p.row * 100 + 4} width="92" height="92" rx="14" fill={color} fillOpacity="0.09" />
              ))}
              <motion.path
                d={outline(c.positions)}
                fill="none"
                stroke={color}
                strokeWidth="3"
                strokeLinecap="square"
                initial={reduced ? { opacity: 0 } : { pathLength: 0, opacity: 0 }}
                animate={reduced ? { opacity: 1 } : { pathLength: 1, opacity: 1 }}
                transition={{ duration: reduced ? 0.25 : 0.6 }}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Mask({ cracking, reduced, tone }: { cracking: boolean; reduced: boolean; tone: string }) {
  const half = 'M100 14 C62 14 36 44 34 92 C32 140 48 186 70 208 C82 220 92 226 100 226';
  const t = { duration: reduced ? 0.5 : 1, delay: reduced ? 0 : 0.45, ease: [0.4, 0, 0.6, 1] as const };
  const face = (
    <>
      <path d={`${half} Z`} fill="url(#obs-mask-fill)" stroke={tone} strokeWidth="1.5" />
      <path d="M52 102 Q66 112 82 102" fill="none" stroke={palette.starlight} strokeWidth="2" strokeLinecap="round" />
      <path d="M76 168 Q90 174 100 172" fill="none" stroke={palette.starlight} strokeOpacity="0.6" strokeWidth="1.5" />
    </>
  );
  return (
    <div className="obs-mask" aria-hidden>
      <svg viewBox="0 0 200 240">
        <defs>
          <radialGradient id="obs-mask-fill" cx="50%" cy="40%" r="70%">
            <stop offset="0" stopColor="#FFF6E2" stopOpacity="0.9" />
            <stop offset="0.5" stopColor={tone} stopOpacity="0.45" />
            <stop offset="1" stopColor={palette.nebula} stopOpacity="0.3" />
          </radialGradient>
        </defs>
        <motion.g animate={cracking ? (reduced ? { opacity: 0 } : { x: -70, rotate: -14, opacity: 0 }) : { opacity: 0.95 }} transition={t} style={{ originX: '100px', originY: '120px' }}>
          {face}
        </motion.g>
        <motion.g animate={cracking ? (reduced ? { opacity: 0 } : { x: 70, rotate: 14, opacity: 0 }) : { opacity: 0.95 }} transition={t}>
          <g transform="translate(200 0) scale(-1 1)">{face}</g>
        </motion.g>
        <circle cx="100" cy="46" r="7" fill="#4CC3FF" opacity={cracking ? 0 : 0.9} style={{ transition: 'opacity .6s' }} />
        {cracking && (
          <motion.path
            d="M100 10 L94 48 L106 80 L92 118 L108 150 L96 190 L102 230"
            fill="none"
            stroke={palette.gold}
            strokeWidth="2.5"
            initial={reduced ? { opacity: 0 } : { pathLength: 0 }}
            animate={reduced ? { opacity: [0, 1, 0] } : { pathLength: 1, opacity: [1, 1, 0] }}
            transition={{ duration: reduced ? 0.8 : 1.1 }}
          />
        )}
      </svg>
    </div>
  );
}

export function EgoDissolutionScene({ round, bonus, reduced, nextTick, isPreview, onEnd, onBank, announce, setReality }: SceneProps<EgoDissolutionBonus>) {
  const reality = round.reality;
  const steps = useMemo(() => {
    const s: Step[] = [
      { kind: 'board', ms: dur(1000, reduced), b: 0, i: 0 },
      { kind: 'crack', ms: dur(1500, reduced), b: 0, i: 0 },
      { kind: 'dissolve', ms: dur(1100, reduced), b: 0, i: 0 },
    ];
    bonus.rounds.forEach((r, b) => {
      s.push({ kind: 'field', ms: dur(1200, reduced), b, i: 0 });
      r.clusters.forEach((_, i) => s.push({ kind: 'cluster', ms: dur(1000, reduced), b, i }));
      s.push({ kind: 'paid', ms: dur(1000, reduced), b, i: 0 });
    });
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
      case 'crack':
        sfx.play('maskCrack');
        announce('The mask cracks apart');
        break;
      case 'dissolve':
        sfx.play('transition');
        announce('The reel borders dissolve into a five by five field');
        break;
      case 'field':
        sfx.play('boardReveal');
        announce(`Round ${step.b + 1} of ${bonus.rounds.length}`);
        break;
      case 'cluster': {
        const c = current.clusters[step.i];
        sfx.play('clusterWin', { index: step.i });
        announce(`Cluster of ${c.size} ${SYMBOLS[c.symbol].names[reality]} ${payWord(isPreview)} ${formatCredits(c.payout)}`);
        break;
      }
      case 'paid': {
        const sum = bonus.rounds.slice(0, step.b + 1).reduce((a, r) => a + r.payout, 0);
        onBank(sum);
        announce(`Round ${step.b + 1} ${payWord(isPreview)} ${formatCredits(current.payout)} credits`);
        break;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const early = step.kind === 'board' || step.kind === 'crack';
  const shown = step.kind === 'cluster' ? step.i + 1 : step.kind === 'paid' ? current.clusters.length : 0;
  const cluster = step.kind === 'cluster' ? current.clusters[step.i] : null;

  return (
    <>
      <div className="obs-ribbon" aria-hidden>
        {bonus.rounds.map((r, i) => {
          const done = !early && step.kind !== 'dissolve' && (i < step.b || (i === step.b && step.kind === 'paid'));
          return (
            <div key={i} style={{ display: 'contents' }}>
              {i > 0 && <span className="obs-ribbon-line" />}
              <div className={`obs-ribbon-node ${(!early && i === step.b) || done ? 'is-on' : ''}`}>
                <span className="n">Round {i + 1}</span>
                <span className="p">{done ? formatCredits(r.payout) : ''}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="obs-stage-center">
        <AnimatePresence mode="wait">
          {early ? (
            <motion.div
              key="board"
              style={{ position: 'relative' }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 1.08, filter: 'blur(10px)' }}
              transition={{ duration: reduced ? 0.3 : 0.6 }}
            >
              <BoardGrid grid={round.base.grid} reality={reality} reduced={reduced} label="Triggering board" />
              <Mask cracking={step.kind === 'crack'} reduced={reduced} tone={realityPalette[reality].primary} />
            </motion.div>
          ) : (
            <motion.div
              key="field"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: reduced ? 0.3 : 0.7 }}
            >
              <Field data={step.kind === 'dissolve' ? null : current} reality={reality} reduced={reduced} shown={shown} roundKey={step.b} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {cluster ? (
        <Caption
          main={
            <>
              <span style={{ color: CLUSTER_COLORS[step.i % CLUSTER_COLORS.length] }}>Cluster {step.i + 1}</span> · {cluster.size} × {SYMBOLS[cluster.symbol].names[reality]}
            </>
          }
          sub={
            <>
              {cluster.multiplier} × total bet {formatCredits(round.totalBet)} = <span className="obs-gold">{formatCredits(cluster.payout)}</span>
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
              <>Round {step.b + 1}: no clusters</>
            )
          }
          sub={`${current.clusters.length} paid cluster${current.clusters.length === 1 ? '' : 's'}`}
        />
      ) : (
        <Caption
          main={
            <span className="obs-teal">
              {step.kind === 'board'
                ? 'A face you thought was yours'
                : step.kind === 'crack'
                  ? 'The mask cracks'
                  : step.kind === 'dissolve'
                    ? 'The borders were never real'
                    : `Round ${step.b + 1} of ${bonus.rounds.length}`}
            </span>
          }
          sub={step.kind === 'field' ? '5+ connected horizontally or vertically · no diagonals' : undefined}
        />
      )}
    </>
  );
}

export default EgoDissolutionScene;
