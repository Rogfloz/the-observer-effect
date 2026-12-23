import { useEffect, useId, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { SYMBOLS, getGame, type Reality, type SymbolId } from '@/game';
import { palette, realityPalette, type RealityPalette } from '@/theme/palette';

/**
 * CONTRACT — symbol artwork used by the reels AND by the bonus scenes.
 *
 * The props below are a fixed interface: the artwork may change freely, the
 * props may not. Changing `reality` on a mounted symbol must morph it into the
 * same tier in the new reality (a Neuron becomes a Tree, then a Galaxy), and the
 * morph must respect reduced motion.
 *
 * Procedural SVG artwork: each tier keeps one visual idea across realities.
 * A reality change cross-morphs the outgoing layer (expanding, turning away)
 * into the incoming one (unfolding from the same centre).
 */

export type SymbolState = 'idle' | 'win' | 'dim';

export interface SymbolArtProps {
  symbol: SymbolId;
  reality: Reality;
  /** CSS size; a number means pixels. Default '100%' (fills its container, square). */
  size?: number | string;
  /** 'win' = highlighted as part of a paid combination, 'dim' = other symbols while wins show. */
  state?: SymbolState;
  className?: string;
  style?: CSSProperties;
  /** Hide from assistive technology (aria-hidden) when a parent already labels the cell. */
  decorative?: boolean;
  /** Accessible name. Defaults to the symbol's name in the current reality, e.g. "Galaxy". */
  label?: string;
}

/* Reduced-motion: subscribe to just the motion setting so symbols rarely re-render. */
const motionQuery = '(prefers-reduced-motion: reduce)';
function subscribeMotion(cb: () => void) {
  const unsub = getGame().subscribe(cb);
  const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(motionQuery) : null;
  mq?.addEventListener('change', cb);
  return () => {
    unsub();
    mq?.removeEventListener('change', cb);
  };
}
function readReduced(): boolean {
  const pref = getGame().getState().settings.motion;
  if (pref === 'reduced') return true;
  if (pref === 'full') return false;
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(motionQuery).matches;
}
function useMotionReduced() {
  return useSyncExternalStore(subscribeMotion, readReduced, () => false);
}

type Id = (name: string) => string;

/* ------------------------------------------------------------------ shared defs */
function Defs({ id, t, symbol }: { id: Id; t: RealityPalette; symbol: SymbolId }) {
  return (
    <defs>
      <radialGradient id={id('halo')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor={t.glow} stopOpacity="0.55" />
        <stop offset="45%" stopColor={t.primary} stopOpacity="0.18" />
        <stop offset="100%" stopColor={t.primary} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={id('orb')} cx="38%" cy="34%" r="70%">
        <stop offset="0%" stopColor={t.glow} />
        <stop offset="45%" stopColor={t.primary} />
        <stop offset="100%" stopColor={t.deep} />
      </radialGradient>
      <radialGradient id={id('gold')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFF3D1" />
        <stop offset="45%" stopColor={palette.gold} />
        <stop offset="100%" stopColor={palette.goldDeep} stopOpacity="0" />
      </radialGradient>
      <linearGradient id={id('lin')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={t.glow} />
        <stop offset="55%" stopColor={t.primary} />
        <stop offset="100%" stopColor={t.deep} />
      </linearGradient>
      {symbol === 'wild' && (
        <linearGradient id={id('inf')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={palette.gold} />
          <stop offset="50%" stopColor="#FFF3D1" />
          <stop offset="100%" stopColor={t.primary} />
        </linearGradient>
      )}
    </defs>
  );
}

const S = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

function dots(points: [number, number, number?][], fill: string, op = 1) {
  return points.map(([x, y, r = 1.6], i) => <circle key={i} cx={x} cy={y} r={r} fill={fill} opacity={op} />);
}

/* ------------------------------------------------------------------ artwork */
function art(symbol: SymbolId, reality: Reality, t: RealityPalette, id: Id): ReactNode {
  const halo = <circle cx="50" cy="50" r="46" fill={`url(#${id('halo')})`} />;
  const gold = palette.gold;

  switch (symbol) {
    case 'filament':
      if (reality === 'mind')
        return (
          <>
            {halo}
            <g {...S} stroke={t.primary} strokeWidth="2.4">
              <path d="M50 44 C45 36 38 30 30 19" />
              <path d="M39 31 C34 29 28 31 21 29" />
              <path d="M50 44 C53 34 58 26 67 15" />
              <path d="M60 25 C66 25 72 21 79 23" />
              <path d="M45 47 C37 45 27 47 17 42" />
              <path d="M55 47 C63 45 72 47 83 40" />
              <path d="M73 45 L81 51" />
            </g>
            <g {...S} stroke={t.secondary} strokeWidth="3">
              <path d="M50 54 C53 65 45 73 54 86" />
              <path d="M54 86 L45 93 M54 86 L63 92 M54 86 L55 96" strokeWidth="1.8" />
            </g>
            {dots([[30, 19], [21, 29], [67, 15], [79, 23], [17, 42], [83, 40], [81, 51]], t.glow)}
            <circle cx="50" cy="47" r="10" fill={`url(#${id('orb')})`} />
            <circle cx="50" cy="47" r="3.6" fill={`url(#${id('gold')})`} />
            <circle cx="50" cy="47" r="1.6" fill="#FFF7E0" />
          </>
        );
      if (reality === 'earth')
        return (
          <>
            {halo}
            <ellipse cx="50" cy="36" rx="32" ry="22" fill={t.primary} opacity="0.14" />
            <g {...S} stroke={t.secondary} strokeWidth="2.6">
              <path d="M50 88 C49 76 51 66 50 52" strokeWidth="4.2" />
              <path d="M50 62 C44 53 36 47 25 41" />
              <path d="M50 62 C56 53 64 47 75 41" />
              <path d="M50 56 C48 44 44 34 39 21" />
              <path d="M50 56 C53 44 57 34 62 21" />
              <path d="M36 47 C32 41 30 35 30 27" strokeWidth="1.8" />
              <path d="M64 47 C68 41 70 35 70 27" strokeWidth="1.8" />
            </g>
            <g {...S} stroke={t.secondary} strokeWidth="1.5" opacity="0.65">
              <path d="M50 86 C44 90 38 90 29 93 M50 86 C56 90 62 90 71 93 M50 86 L50 96" />
            </g>
            {dots(
              [[25, 41, 4], [75, 41, 4], [39, 21, 4.2], [62, 21, 4.2], [30, 27, 3.2], [70, 27, 3.2], [50, 16, 3.6], [44, 33, 2.6], [57, 32, 2.6], [33, 36, 2.4], [67, 36, 2.4]],
              t.primary,
              0.85,
            )}
            {dots([[25, 41, 1.4], [75, 41, 1.4], [39, 21, 1.4], [62, 21, 1.4]], t.glow)}
            <circle cx="50" cy="16" r="2.4" fill={`url(#${id('gold')})`} />
          </>
        );
      return (
        <>
          {halo}
          <g {...S} stroke={t.primary} opacity="0.45" strokeWidth="1.2">
            <path d="M26 38 L13 28 M74 62 L87 72 M62 24 L72 10 M38 76 L28 90" />
          </g>
          {dots([[13, 28], [87, 72], [72, 10], [28, 90]], t.glow)}
          <g {...S} stroke={t.primary} strokeWidth="3.4">
            <path d="M50 50 C62 44 66 30 54 22 C44 16 28 24 26 38" />
            <path d="M50 50 C62 44 66 30 54 22 C44 16 28 24 26 38" transform="rotate(180 50 50)" />
          </g>
          <g {...S} stroke={t.glow} strokeWidth="1.4" opacity="0.8">
            <path d="M50 50 C58 47 60 38 54 33 C48 29 40 33 38 40" />
            <path d="M50 50 C58 47 60 38 54 33 C48 29 40 33 38 40" transform="rotate(180 50 50)" />
          </g>
          {dots([[34, 30, 1], [66, 70, 1], [30, 56, 1.2], [70, 44, 1.2], [58, 22, 0.9], [42, 78, 0.9]], t.glow)}
          <circle cx="50" cy="50" r="9" fill={`url(#${id('gold')})`} />
          <circle cx="50" cy="50" r="2.6" fill="#FFF7E0" />
        </>
      );

    case 'crown':
      if (reality === 'mind')
        return (
          <>
            {halo}
            <path
              d="M50 13 C70 13 81 28 81 46 C81 68 66 86 50 89 C34 86 19 68 19 46 C19 28 30 13 50 13 Z"
              fill={`url(#${id('orb')})`}
              opacity="0.9"
              stroke={gold}
              strokeWidth="1.6"
            />
            <g {...S} stroke={t.ink} strokeWidth="2.6">
              <path d="M30 47 Q37 52 44 47" />
              <path d="M56 47 Q63 52 70 47" />
              <path d="M50 49 L47.5 63 L52.5 64" strokeWidth="1.8" />
              <path d="M41 73 Q50 78 59 73" />
            </g>
            <g {...S} stroke={t.glow} strokeWidth="1.2" opacity="0.8">
              <path d="M29 40 Q37 35 44 39" />
              <path d="M56 39 Q63 35 71 40" />
            </g>
            <path d="M50 22 L53 27 L50 32 L47 27 Z" fill={gold} />
          </>
        );
      if (reality === 'earth')
        return (
          <>
            {halo}
            <circle cx="50" cy="50" r="37" fill="none" stroke={t.glow} strokeWidth="2.4" opacity="0.4" />
            <clipPath id={id('clip')}>
              <circle cx="50" cy="50" r="33" />
            </clipPath>
            <circle cx="50" cy="50" r="33" fill="#0E3F86" />
            <g clipPath={`url(#${id('clip')})`}>
              <circle cx="40" cy="38" r="30" fill={t.secondary} opacity="0.45" />
              <path d="M28 34 C35 27 44 30 46 37 C48 44 41 48 43 55 C45 62 39 66 34 61 C29 55 23 47 28 34 Z" fill={t.primary} />
              <path d="M56 24 C63 22 71 27 73 34 C68 38 62 36 58 40 C54 36 53 29 56 24 Z" fill={t.primary} />
              <path d="M58 55 C65 50 74 54 72 63 C70 71 61 75 56 69 C53 63 53 59 58 55 Z" fill={t.primary} />
              <path d="M24 46 Q40 42 60 47" stroke="#EEF3FF" strokeWidth="1.6" opacity="0.5" fill="none" />
              <rect x="50" y="10" width="40" height="80" fill={t.ink} opacity="0.35" />
              <circle cx="78" cy="56" r="26" fill={t.ink} opacity="0.4" />
            </g>
            <path d="M28 26 A33 33 0 0 1 48 17.2" {...S} stroke={gold} strokeWidth="1.6" />
          </>
        );
      return (
        <>
          <circle cx="50" cy="50" r="44" fill={`url(#${id('gold')})`} opacity="0.85" />
          <g {...S} stroke={gold} strokeWidth="1.2" opacity="0.7">
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i / 12) * Math.PI * 2;
              const r1 = 26;
              const r2 = i % 2 ? 38 : 45;
              return <line key={i} x1={50 + Math.cos(a) * r1} y1={50 + Math.sin(a) * r1} x2={50 + Math.cos(a) * r2} y2={50 + Math.sin(a) * r2} />;
            })}
          </g>
          <circle cx="50" cy="50" r="23" fill={palette.void} stroke={t.glow} strokeWidth="1" />
          <circle cx="66.5" cy="35" r="3" fill="#FFF7E0" />
          <circle cx="66.5" cy="35" r="7" fill={`url(#${id('halo')})`} />
        </>
      );

    case 'lattice':
      if (reality === 'mind') {
        const n: [number, number][] = [[20, 28], [20, 50], [20, 72], [50, 20], [50, 40], [50, 60], [50, 80], [80, 36], [80, 64]];
        const e: [number, number][] = [[0, 3], [0, 4], [1, 4], [1, 5], [2, 5], [2, 6], [0, 5], [3, 7], [4, 7], [5, 8], [6, 8], [4, 8]];
        return (
          <>
            {halo}
            <g stroke={t.primary} strokeWidth="1.3" opacity="0.55">
              {e.map(([a, b], i) => (
                <line key={i} x1={n[a][0]} y1={n[a][1]} x2={n[b][0]} y2={n[b][1]} />
              ))}
            </g>
            <path d="M20 50 L50 40 L80 64" {...S} stroke={gold} strokeWidth="1.8" />
            {n.map(([x, y], i) => (
              <g key={i}>
                <circle cx={x} cy={y} r="5" fill={t.deep} stroke={t.primary} strokeWidth="1.7" />
                <circle cx={x} cy={y} r="2" fill={t.glow} />
              </g>
            ))}
          </>
        );
      }
      if (reality === 'earth')
        return (
          <>
            {halo}
            <polygon points="30,60 22,68 26,88 35,88 39,71" fill={t.primary} opacity="0.35" stroke={t.glow} strokeWidth="0.8" />
            <polygon points="50,9 68,28 64,80 50,92 36,80 32,28" fill={`url(#${id('lin')})`} opacity="0.55" />
            <polygon points="50,9 32,28 36,80 50,92" fill={t.primary} opacity="0.35" />
            <polygon points="50,9 68,28 64,80 50,92" fill={t.glow} opacity="0.18" />
            <g {...S} stroke={t.glow} strokeWidth="1.1">
              <polygon points="50,9 68,28 64,80 50,92 36,80 32,28" />
              <path d="M50 9 L50 92 M32 28 L50 40 L68 28" />
            </g>
            <g stroke={t.glow} strokeWidth="0.6" opacity="0.5">
              <path d="M38 50 L62 50 M39 64 L61 64 M44 40 L44 84 M56 40 L56 84" />
            </g>
            <circle cx="50" cy="9" r="2.6" fill={`url(#${id('gold')})`} />
          </>
        );
      return (
        <>
          {halo}
          <g {...S} stroke={t.primary} strokeWidth="1.9" opacity="0.9">
            <ellipse cx="50" cy="50" rx="36" ry="12" />
            <ellipse cx="50" cy="50" rx="36" ry="12" transform="rotate(60 50 50)" />
            <ellipse cx="50" cy="50" rx="36" ry="12" transform="rotate(120 50 50)" />
          </g>
          <circle cx="86" cy="50" r="2.6" fill={t.glow} />
          <circle cx="86" cy="50" r="2.6" fill={t.glow} transform="rotate(60 50 50)" />
          <circle cx="86" cy="50" r="2.6" fill={t.glow} transform="rotate(240 50 50)" />
          <circle cx="50" cy="50" r="9" fill={`url(#${id('halo')})`} />
          <circle cx="47" cy="48" r="4" fill={gold} />
          <circle cx="53" cy="48.5" r="4" fill={t.secondary} />
          <circle cx="50" cy="53" r="4" fill={t.primary} />
          <circle cx="48.5" cy="46.5" r="1.2" fill="#FFF7E0" />
        </>
      );

    case 'iris':
      if (reality === 'mind')
        return (
          <>
            {halo}
            <path d="M9 50 Q50 17 91 50 Q50 83 9 50 Z" fill={t.ink} stroke={t.primary} strokeWidth="2.4" />
            <circle cx="50" cy="50" r="17" fill={`url(#${id('orb')})`} />
            <circle cx="50" cy="50" r="17" fill="none" stroke={t.secondary} strokeWidth="1.2" opacity="0.8" />
            <circle cx="50" cy="50" r="6.5" fill={palette.void} />
            {dots([[42, 54, 0.9], [57, 45, 0.9], [55, 58, 0.8], [41, 45, 0.7], [61, 52, 0.7]], '#FFF7E0', 0.9)}
            <circle cx="45" cy="45" r="2.2" fill="#FFFFFF" opacity="0.85" />
          </>
        );
      if (reality === 'earth')
        return (
          <>
            {halo}
            <path
              d="M10 74 C18 52 36 30 60 30 C78 30 89 44 83 56 C79 64 67 64 65 56 C63 50 68 46 72 50 C66 41 53 43 47 55 C41 66 30 74 10 74 Z"
              fill={`url(#${id('lin')})`}
            />
            <path d="M10 74 C18 52 36 30 60 30 C78 30 89 44 83 56 C79 64 67 64 65 56" {...S} stroke={t.glow} strokeWidth="2.2" />
            <g {...S} stroke={t.secondary} strokeWidth="2" opacity="0.8">
              <path d="M10 81 Q30 75 50 81 T90 81" />
              <path d="M18 89 Q34 84 50 89 T82 89" opacity="0.6" />
            </g>
            {dots([[70, 26, 1.2], [78, 30, 0.9], [86, 38, 1]], t.glow)}
          </>
        );
      return (
        <>
          {halo}
          <g transform="rotate(-16 50 50)">
            <ellipse cx="50" cy="50" rx="40" ry="11" fill="none" stroke={t.secondary} strokeWidth="2.4" opacity="0.55" />
          </g>
          <circle cx="50" cy="50" r="23" fill={`url(#${id('orb')})`} />
          <g {...S} stroke={t.glow} strokeWidth="1.1" opacity="0.45">
            <path d="M29 44 Q50 40 71 44 M28 53 Q50 50 72 54" />
          </g>
          <g transform="rotate(-16 50 50)">
            <path d="M10 50 A40 11 0 0 0 90 50" {...S} stroke={t.secondary} strokeWidth="2.6" />
          </g>
          <circle cx="42" cy="41" r="2" fill="#FFFFFF" opacity="0.8" />
        </>
      );

    case 'flare':
      if (reality === 'mind')
        return (
          <>
            {halo}
            <path d="M58 18 A26 26 0 1 0 78 62 A20 20 0 1 1 58 18 Z" fill={`url(#${id('lin')})`} />
            <path d="M14 76 C14 67 24 64 29 68 C31 60 44 59 47 67 C51 62 61 64 61 73 C61 77 58 79 55 79 L19 79 C16 79 14 78 14 76 Z" fill={t.secondary} opacity="0.5" />
            {dots([[78, 20, 1.4], [86, 34, 1], [70, 82, 1.1], [24, 26, 1]], t.glow)}
          </>
        );
      if (reality === 'earth')
        return (
          <>
            {halo}
            <path d="M22 52 C18 41 29 33 38 37 C42 24 61 24 65 37 C75 33 86 42 81 53 Z" fill={t.secondary} opacity="0.45" stroke={t.glow} strokeWidth="1.4" />
            <polygon points="55,50 42,70 52,70 44,91 66,63 55,63 61,50" fill={palette.gold} />
            <polygon points="55,50 42,70 52,70 44,91 66,63 55,63 61,50" fill="none" stroke="#FFF3D1" strokeWidth="0.8" />
          </>
        );
      return (
        <>
          <circle cx="50" cy="50" r="42" fill={`url(#${id('halo')})`} />
          <path d="M50 10 L54 46 L90 50 L54 54 L50 90 L46 54 L10 50 L46 46 Z" fill={t.glow} />
          <g {...S} stroke={t.primary} strokeWidth="1.2" opacity="0.6">
            <path d="M30 30 L70 70 M70 30 L30 70" />
          </g>
          <circle cx="50" cy="50" r="7" fill={t.primary} opacity="0.6" />
          <circle cx="50" cy="50" r="4" fill="#FFFFFF" />
        </>
      );

    case 'quark': {
      // Three colour charges (red, green, blue) as arcs of one ring around a bright core.
      const charges = ['#FF5E7A', '#5BEA8C', '#5B8CFF'];
      const arc = (k: number) => {
        const a0 = ((k * 120 - 90 + 8) * Math.PI) / 180;
        const a1 = ((k * 120 + 30 - 8 - 90) * Math.PI) / 180;
        const r = 33;
        return `M${50 + Math.cos(a0) * r} ${50 + Math.sin(a0) * r} A${r} ${r} 0 0 1 ${50 + Math.cos(a1) * r} ${50 + Math.sin(a1) * r}`;
      };
      return (
        <>
          {halo}
          <circle cx="50" cy="50" r="40" fill={t.ink} opacity="0.75" stroke={t.primary} strokeWidth="1" strokeOpacity="0.5" />
          {charges.map((c, k) => (
            <g key={k}>
              <path d={arc(k)} {...S} stroke={c} strokeWidth="9" opacity="0.22" />
              <path d={arc(k)} {...S} stroke={c} strokeWidth="5" />
            </g>
          ))}
          {charges.map((c, k) => {
            const a = ((k * 120 - 90 + 60) * Math.PI) / 180;
            return <circle key={k} cx={50 + Math.cos(a) * 33} cy={50 + Math.sin(a) * 33} r="2.4" fill={c} />;
          })}
          <g {...S} stroke={t.glow} strokeWidth="1" opacity="0.55">
            <path d="M50 30 L50 70 M32.7 40 L67.3 60 M32.7 60 L67.3 40" />
          </g>
          <circle cx="50" cy="50" r="14" fill={`url(#${id('orb')})`} />
          <circle cx="50" cy="50" r="8" fill={`url(#${id('gold')})`} />
          <circle cx="50" cy="50" r="3.2" fill="#FFF7E0" />
        </>
      );
    }

    case 'neutrino':
      return (
        <>
          <circle cx="62" cy="48" r="40" fill={`url(#${id('halo')})`} opacity="0.7" />
          <path d="M8 50 C14 34 20 34 26 50 S38 66 44 50 S56 34 62 50" {...S} stroke={t.secondary} strokeWidth="1.4" opacity="0.4" strokeDasharray="2 3" />
          <path d="M14 50 C19 38 24 38 29 50 S39 62 44 50 S54 38 59 50 S66 58 70 50" {...S} stroke={t.primary} strokeWidth="5" opacity="0.18" />
          <path d="M14 50 C19 38 24 38 29 50 S39 62 44 50 S54 38 59 50 S66 58 70 50" {...S} stroke={t.primary} strokeWidth="2.2" opacity="0.85" />
          {dots([[20, 30, 0.9], [36, 72, 0.8], [52, 28, 1], [88, 26, 0.9], [84, 76, 0.8]], t.glow, 0.7)}
          <circle cx="72" cy="50" r="15" fill="none" stroke={t.glow} strokeWidth="1" strokeDasharray="1.5 3" opacity="0.7" />
          <circle cx="72" cy="50" r="10" fill={t.glow} opacity="0.18" />
          <circle cx="72" cy="50" r="6" fill={`url(#${id('orb')})`} opacity="0.9" />
          <circle cx="72" cy="50" r="2.4" fill="#FFFFFF" opacity="0.9" />
        </>
      );

    case 'wild':
      return (
        <>
          <rect x="7" y="7" width="86" height="86" rx="20" fill={t.ink} stroke={palette.gold} strokeOpacity="0.5" strokeWidth="1.2" />
          <circle cx="50" cy="44" r="36" fill={`url(#${id('halo')})`} />
          <path
            d="M50 44 C42 31 20 31 20 44 C20 57 42 57 50 44 C58 31 80 31 80 44 C80 57 58 57 50 44 Z"
            {...S}
            stroke={t.primary}
            strokeWidth="10"
            opacity="0.22"
          />
          <path
            d="M50 44 C42 31 20 31 20 44 C20 57 42 57 50 44 C58 31 80 31 80 44 C80 57 58 57 50 44 Z"
            {...S}
            stroke={`url(#${id('inf')})`}
            strokeWidth="5"
          />
          <circle cx="50" cy="44" r="2.4" fill="#FFF7E0" />
          <text x="50" y="81" textAnchor="middle" fontSize="15" fontWeight="700" letterSpacing="4" fill={palette.gold} fontFamily="'Cormorant Garamond', Georgia, serif">
            WILD
          </text>
        </>
      );

    case 'observer': {
      const face: [number, number, number?][] = [];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const y = 58 - Math.cos(a) * 25;
        const taper = y > 62 ? 1 - (y - 62) / 40 : 1;
        face.push([50 + Math.sin(a) * 19 * taper, y, 1.1]);
      }
      return (
        <>
          <circle cx="50" cy="50" r="44" fill={t.ink} stroke={t.primary} strokeWidth="2" />
          <circle cx="50" cy="50" r="40" fill={`url(#${id('halo')})`} />
          <polyline points={face.map(([x, y]) => `${x},${y}`).join(' ') + ` ${face[0][0]},${face[0][1]}`} fill="none" stroke={t.primary} strokeWidth="0.6" opacity="0.55" />
          {dots(face, palette.starlight)}
          <g {...S} stroke={t.glow} strokeWidth="0.7" opacity="0.7">
            <path d="M38 56 L44 56.5 M56 56.5 L62 56 M50 58 L49 67 L52 68 M44 74 Q50 77 56 74" />
          </g>
          {dots([[41, 56, 1.8], [59, 56, 1.8], [50, 67, 1.1], [50, 75.5, 1.2], [44, 74, 0.9], [56, 74, 0.9]], palette.starlight)}
          <circle cx="41" cy="56" r="0.8" fill={palette.teal} />
          <circle cx="59" cy="56" r="0.8" fill={palette.teal} />
          <circle cx="50" cy="40" r="11" fill={`url(#${id('halo')})`} />
          <circle cx="50" cy="40" r="6.2" fill="#1360C4" />
          <path d="M46 37.5 C48 35.5 51 36.5 50.5 39 C50 41 47 41.5 46 40 Z M51.5 41 C53.5 40.5 55 42 53.5 44 Z" fill="#3DDC97" />
          <circle cx="50" cy="40" r="6.2" fill="none" stroke="#B8F5FF" strokeWidth="0.8" />
          <circle cx="50" cy="40" r="9" fill="none" stroke={palette.gold} strokeWidth="0.7" opacity="0.8" />
        </>
      );
    }
  }
}

function Layer({ symbol, reality, uid, className }: { symbol: SymbolId; reality: Reality; uid: string; className?: string }) {
  const t = realityPalette[reality];
  const id: Id = (name) => `${uid}-${reality}-${name}`;
  return (
    <g className={className}>
      <Defs id={id} t={t} symbol={symbol} />
      {art(symbol, reality, t, id)}
    </g>
  );
}

export function SymbolArt({ symbol, reality, size = '100%', state = 'idle', className, style, decorative, label }: SymbolArtProps) {
  const info = SYMBOLS[symbol];
  const name = label ?? info.names[reality];
  const dimension = typeof size === 'number' ? `${size}px` : size;
  const uid = 'sy' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const reduced = useMotionReduced();

  // Derived-state morph: keep the outgoing reality briefly while the new one unfolds.
  const [layers, setLayers] = useState<{ cur: Reality; prev: Reality | null; n: number }>({ cur: reality, prev: null, n: 0 });
  if (layers.cur !== reality) {
    setLayers({ cur: reality, prev: reduced ? null : layers.cur, n: layers.n + 1 });
  }
  useEffect(() => {
    if (!layers.prev) return;
    const timer = window.setTimeout(() => setLayers((l) => ({ ...l, prev: null })), 650);
    return () => window.clearTimeout(timer);
  }, [layers.prev, layers.n]);

  const morphing = layers.prev !== null;

  return (
    <svg
      viewBox="0 0 100 100"
      className={['sym', className].filter(Boolean).join(' ')}
      data-state={state}
      style={{ width: dimension, height: dimension, ...style }}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : name}
    >
      {layers.prev && <Layer key={`p-${layers.prev}-${layers.n}`} symbol={symbol} reality={layers.prev} uid={uid + 'p'} className="sym-layer sym-out" />}
      <Layer key={`c-${layers.cur}`} symbol={symbol} reality={layers.cur} uid={uid} className={morphing ? 'sym-layer sym-in' : 'sym-layer'} />
      {state === 'win' && (
        <circle cx="50" cy="50" r="47" fill="none" stroke={palette.gold} strokeWidth="2.2" className="sym-win-ring" />
      )}
    </svg>
  );
}

export default SymbolArt;
