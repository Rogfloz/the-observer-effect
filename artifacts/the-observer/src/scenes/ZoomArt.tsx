import { palette } from '@/theme/palette';
import { seeded } from './shared';

/** Procedural artwork for the Cosmic Mirror zoom: atom → cell → human → Earth → galaxy → neuron. */

function Glow({ id, color }: { id: string; color: string }) {
  return (
    <radialGradient id={id}>
      <stop offset="0" stopColor={color} stopOpacity="0.9" />
      <stop offset="1" stopColor={color} stopOpacity="0" />
    </radialGradient>
  );
}

function Atom() {
  return (
    <svg viewBox="0 0 100 100">
      <defs>
        <Glow id="za-g" color={palette.teal} />
      </defs>
      <circle cx="50" cy="50" r="18" fill="url(#za-g)" opacity="0.5" />
      {[0, 60, 120].map((a) => (
        <g key={a} transform={`rotate(${a} 50 50)`}>
          <ellipse cx="50" cy="50" rx="34" ry="11" fill="none" stroke={palette.teal} strokeWidth="0.7" opacity="0.8" />
          <circle cx="84" cy="50" r="1.8" fill={palette.starlight} />
        </g>
      ))}
      {[
        [48, 48],
        [52, 48],
        [50, 52],
        [47, 52],
        [53, 52],
        [50, 46],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill={i % 2 ? palette.gold : palette.violetSoft} />
      ))}
    </svg>
  );
}

function Cell() {
  const rnd = seeded(7);
  return (
    <svg viewBox="0 0 100 100">
      <defs>
        <radialGradient id="zc-f" cx="45%" cy="40%">
          <stop offset="0" stopColor={palette.violet} stopOpacity="0.45" />
          <stop offset="1" stopColor={palette.nebulaDeep} stopOpacity="0.2" />
        </radialGradient>
      </defs>
      <path d="M50 12 C74 10 90 28 88 50 C87 74 70 90 48 88 C26 87 10 70 12 48 C14 26 28 13 50 12 Z" fill="url(#zc-f)" stroke={palette.violetSoft} strokeWidth="0.9" />
      <circle cx="50" cy="50" r="15" fill={palette.nebula} stroke={palette.teal} strokeWidth="0.8" opacity="0.9" />
      <circle cx="50" cy="50" r="5" fill={palette.teal} opacity="0.5" />
      <circle cx="50" cy="50" r="1.2" fill={palette.starlight} />
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2 + rnd();
        const r = 24 + rnd() * 10;
        return <ellipse key={i} cx={50 + Math.cos(a) * r} cy={50 + Math.sin(a) * r} rx={3 + rnd() * 2} ry={1.6} transform={`rotate(${a * 57} ${50 + Math.cos(a) * r} ${50 + Math.sin(a) * r})`} fill={palette.gold} opacity="0.55" />;
      })}
    </svg>
  );
}

function Human() {
  const rnd = seeded(11);
  return (
    <svg viewBox="0 0 100 100">
      <defs>
        <linearGradient id="zh-f" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={palette.teal} stopOpacity="0.28" />
          <stop offset="1" stopColor={palette.violet} stopOpacity="0.12" />
        </linearGradient>
        <Glow id="zh-g" color={palette.gold} />
      </defs>
      <circle cx="50" cy="20" r="8.5" fill="url(#zh-f)" stroke={palette.teal} strokeWidth="0.7" />
      <path
        d="M50 31 C40 31 34 35 33 45 L30 64 C30 67 35 67 35 64 L38 49 L39 68 L37 94 C37 97 43 97 43 94 L48 70 L52 70 L57 94 C57 97 63 97 63 94 L61 68 L62 49 L65 64 C65 67 70 67 70 64 L67 45 C66 35 60 31 50 31 Z"
        fill="url(#zh-f)"
        stroke={palette.teal}
        strokeWidth="0.7"
      />
      {Array.from({ length: 26 }, (_, i) => (
        <circle key={i} cx={38 + rnd() * 24} cy={14 + rnd() * 70} r={0.35 + rnd() * 0.5} fill={palette.starlight} opacity={0.5 + rnd() * 0.5} />
      ))}
      <circle cx="50" cy="44" r="5" fill="url(#zh-g)" />
      <circle cx="50" cy="44" r="0.9" fill="#FFF3D6" />
    </svg>
  );
}

function Earth() {
  return (
    <svg viewBox="0 0 100 100">
      <defs>
        <radialGradient id="ze-o" cx="38%" cy="35%">
          <stop offset="0" stopColor="#4CC3FF" />
          <stop offset="0.7" stopColor="#0B3B6E" />
          <stop offset="1" stopColor="#04122A" />
        </radialGradient>
        <clipPath id="ze-c">
          <circle cx="50" cy="50" r="30" />
        </clipPath>
        <Glow id="ze-a" color={palette.teal} />
      </defs>
      <circle cx="50" cy="50" r="38" fill="url(#ze-a)" opacity="0.35" />
      <circle cx="50" cy="50" r="30" fill="url(#ze-o)" />
      <g clipPath="url(#ze-c)" fill="#3DDC97" opacity="0.8">
        <path d="M30 34 C36 28 46 30 48 36 C50 42 44 46 40 52 C36 58 30 54 28 46 Z" />
        <path d="M54 52 C60 48 70 50 72 58 C74 66 66 74 60 72 C54 70 50 60 54 52 Z" />
        <path d="M58 26 C64 24 72 28 70 34 C66 36 60 34 58 26 Z" />
      </g>
      <circle cx="50" cy="50" r="30.5" fill="none" stroke={palette.teal} strokeWidth="0.9" opacity="0.7" />
      <path d="M22 50 A28 28 0 0 0 78 50" fill="none" stroke="#020205" strokeOpacity="0.35" strokeWidth="10" />
    </svg>
  );
}

export function Galaxy() {
  const rnd = seeded(23);
  const dots = [];
  for (let arm = 0; arm < 2; arm++) {
    for (let k = 0; k < 150; k++) {
      const t = k / 150;
      const a = arm * Math.PI + t * Math.PI * 3.4 + (rnd() - 0.5) * 0.35;
      const r = 3 + t * 40 + (rnd() - 0.5) * 4;
      dots.push(<circle key={`${arm}-${k}`} cx={50 + Math.cos(a) * r} cy={50 + Math.sin(a) * r * 0.82} r={0.3 + rnd() * 0.8 * (1 - t * 0.6)} fill={rnd() < 0.2 ? palette.gold : rnd() < 0.6 ? palette.violetSoft : palette.starlight} opacity={0.4 + rnd() * 0.6} />);
    }
  }
  return (
    <svg viewBox="0 0 100 100">
      <defs>
        <Glow id="zg-c" color={palette.gold} />
        <Glow id="zg-h" color={palette.violet} />
      </defs>
      <ellipse cx="50" cy="50" rx="46" ry="38" fill="url(#zg-h)" opacity="0.35" />
      {dots}
      <circle cx="50" cy="50" r="9" fill="url(#zg-c)" />
    </svg>
  );
}

export function Neuron() {
  const rnd = seeded(5);
  const paths: string[] = [];
  const tips: [number, number][] = [];
  const branch = (x: number, y: number, a: number, len: number, depth: number) => {
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    const cx = x + Math.cos(a + 0.3) * len * 0.5;
    const cy = y + Math.sin(a + 0.3) * len * 0.5;
    paths.push(`M${x.toFixed(1)} ${y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`);
    if (depth <= 0) {
      tips.push([x2, y2]);
      return;
    }
    branch(x2, y2, a - 0.45 - rnd() * 0.2, len * 0.68, depth - 1);
    branch(x2, y2, a + 0.4 + rnd() * 0.2, len * 0.68, depth - 1);
  };
  for (let i = 0; i < 6; i++) branch(50, 50, (i / 6) * Math.PI * 2 + 0.3, 13, 3);
  return (
    <svg viewBox="0 0 100 100">
      <defs>
        <Glow id="zn-s" color={palette.teal} />
        <Glow id="zn-o" color={palette.violet} />
      </defs>
      {/* Other neurons of the larger mind */}
      {[
        [8, 12],
        [92, 20],
        [10, 88],
        [90, 86],
      ].map(([x, y], i) => (
        <g key={i} opacity="0.3">
          <circle cx={x} cy={y} r="10" fill="url(#zn-o)" />
          <circle cx={x} cy={y} r="2" fill={palette.violetSoft} />
        </g>
      ))}
      <path d="M50 50 C70 56 82 70 104 74" fill="none" stroke={palette.gold} strokeWidth="1.1" opacity="0.7" />
      <path d={paths.join(' ')} fill="none" stroke={palette.teal} strokeWidth="0.75" strokeLinecap="round" opacity="0.85" />
      {tips.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="0.8" fill={i % 5 === 0 ? palette.gold : palette.starlight} />
      ))}
      <circle cx="50" cy="50" r="12" fill="url(#zn-s)" opacity="0.6" />
      <circle cx="50" cy="50" r="4.5" fill={palette.starlight} />
    </svg>
  );
}

export const ZOOM_ART = [Atom, Cell, Human, Earth, Galaxy, Neuron];
export const ZOOM_SCALES = ['10⁻¹⁰ m', '10⁻⁵ m', '10⁰ m', '10⁷ m', '10²¹ m', '10⁻⁵ m · inside another mind'];
