import { useEffect, useRef } from 'react';
import type { Reality } from '@/game';
import { palette, realityPalette } from '@/theme/palette';
import { rgb } from '@/lib/color';
import type { FaceMood } from '@/hooks/useRoundFlow';

interface Props {
  mood: FaceMood;
  /** Increments on spin starts, scatter landings, triggers and wins. */
  kick: number;
  reality: Reality;
  reduced: boolean;
  /** Before the first spin the eyes are closed. */
  awake: boolean;
}

type Pt = [number, number];

function arc(a: Pt, b: Pt, lift: number, n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(Math.PI * t) * lift]);
  }
  return out;
}

function buildFace() {
  const outline: Pt[] = [];
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * Math.PI * 2;
    const y = -Math.cos(a) * 0.95;
    const taper = y > 0.15 ? 1 - (y - 0.15) * 0.62 : 1 - Math.max(0, -y - 0.6) * 0.3;
    outline.push([Math.sin(a) * 0.64 * taper, y]);
  }
  const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [-x, y]);
  const browL = arc([-0.44, -0.22], [-0.1, -0.25], 0.07, 6);
  const nose: Pt[] = [[0, -0.16], [-0.012, -0.02], [-0.03, 0.1], [-0.08, 0.2], [-0.03, 0.235], [0, 0.24], [0.03, 0.235], [0.08, 0.2]];
  const lipU: Pt[] = [[-0.21, 0.44], [-0.1, 0.405], [0, 0.425], [0.1, 0.405], [0.21, 0.44]];
  const lipL: Pt[] = [[-0.21, 0.44], [-0.1, 0.51], [0, 0.53], [0.1, 0.51], [0.21, 0.44]];
  const cheekL: Pt[] = [[-0.52, 0.02], [-0.4, 0.16], [-0.3, 0.24]];
  const neckL: Pt[] = [[-0.25, 0.86], [-0.27, 1.05], [-0.3, 1.2]];
  const lines: Pt[][] = [outline.concat([outline[0]]), browL, mirror(browL), nose, lipU, lipL, cheekL, mirror(cheekL), neckL, mirror(neckL)];
  const fill: (Pt & { length: 2 })[] = [];
  const fillMeta: { r: number; ph: number }[] = [];
  while (fill.length < 150) {
    const x = (Math.random() * 2 - 1) * 0.62;
    const y = (Math.random() * 2 - 1) * 0.92;
    const taper = y > 0.15 ? 1 - (y - 0.15) * 0.62 : 1;
    if ((x / (0.62 * taper)) ** 2 + (y / 0.92) ** 2 < 1) {
      fill.push([x, y]);
      fillMeta.push({ r: 0.4 + Math.random() * 0.9, ph: Math.random() * 6.28 });
    }
  }
  const continents = Array.from({ length: 7 }, () => ({ lon: Math.random() * Math.PI * 2, lat: (Math.random() - 0.5) * 1.4, r: 0.22 + Math.random() * 0.3 }));
  const clouds = Array.from({ length: 5 }, () => ({ lon: Math.random() * Math.PI * 2, lat: (Math.random() - 0.5) * 1.6, r: 0.3 + Math.random() * 0.3 }));
  return { lines, fill, fillMeta, continents, clouds };
}

/**
 * The hero: a translucent human face made of stars, Earth glowing at its
 * forehead. It breathes, its eyes open with the first spin, and it reacts to
 * scatters, triggers and wins.
 */
export function StarFace({ mood, kick, reality, reduced, awake }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ mood, reality, reduced, awake, kickAt: 0 });
  live.current.mood = mood;
  live.current.reality = reality;
  live.current.reduced = reduced;
  live.current.awake = awake;

  useEffect(() => {
    if (kick > 0) live.current.kickAt = performance.now();
  }, [kick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !wrap || !ctx) return;
    const face = buildFace();
    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let t = 0;
    let open = 0;
    let energy = 0.2;
    let lastKick = 0;
    let nextBlink = 4000;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = rect.width;
      h = rect.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      last = 0;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden || w < 2) return;
      const L = live.current;
      if (L.reduced && last && now - last < 120) return;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      t += dt;

      const moodEnergy = { rest: 0.18, watch: 0.45, joy: 0.85, awe: 1 }[L.mood];
      const moodOpen = !L.awake ? 0 : { rest: 0.5, watch: 0.85, joy: 1, awe: 1 }[L.mood];
      if (L.kickAt > lastKick) {
        lastKick = L.kickAt;
        energy = Math.min(1.5, energy + 0.45);
      }
      const k = L.reduced ? 1 : Math.min(1, dt * 0.004);
      energy += (moodEnergy - energy) * (L.reduced ? 0.3 : Math.min(1, dt * 0.002));
      let targetOpen = moodOpen;
      if (!L.reduced && L.awake && L.mood === 'rest') {
        nextBlink -= dt;
        if (nextBlink < 0) {
          targetOpen = 0.04;
          if (nextBlink < -140) nextBlink = 4500 + Math.random() * 4000;
        }
      }
      open += (targetOpen - open) * (nextBlink < 0 ? Math.min(1, dt * 0.025) : k);

      const tone = realityPalette[L.reality];
      const pc = rgb(tone.primary);
      const star = rgb(palette.starlight);
      const breath = L.reduced ? 1 : 1 + 0.014 * Math.sin(t * 0.0009);
      const S = h * 0.5 * breath;
      const cx = w / 2;
      const cy = h * 0.5;
      const P = (p: Pt): Pt => [cx + p[0] * S, cy + p[1] * S];

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Nebular body of the face.
      const body = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 1.1);
      body.addColorStop(0, `rgba(${rgb(palette.violet)},${0.16 + energy * 0.08})`);
      body.addColorStop(0.6, `rgba(${pc},${0.05 + energy * 0.05})`);
      body.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(cx, cy, S * 0.8, S * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';

      // Inner field of faint stars.
      face.fill.forEach((p, i) => {
        const m = face.fillMeta[i];
        const tw = L.reduced ? 0.6 : 0.5 + 0.5 * Math.sin(m.ph + t * 0.0016);
        const [x, y] = P(p);
        ctx.fillStyle = `rgba(${star},${(0.12 + tw * 0.28) * (0.7 + energy * 0.3)})`;
        ctx.fillRect(x, y, m.r * 1.2, m.r * 1.2);
      });

      // Eyes depend on openness.
      const eyes: Pt[][] = [];
      const irises: Pt[] = [];
      for (const side of [-1, 1]) {
        const ex = side * 0.26;
        const ey = -0.06;
        const hw = 0.14;
        const up: Pt[] = [];
        const lo: Pt[] = [];
        for (let i = 0; i <= 6; i++) {
          const s = Math.sin((Math.PI * i) / 6);
          const x = ex + ((i / 6) * 2 - 1) * hw;
          up.push([x, ey - s * 0.075 * open + s * 0.022 * (1 - open)]);
          lo.push([x, ey + s * 0.05 * open + s * 0.024 * (1 - open)]);
        }
        eyes.push(up, lo);
        irises.push([ex, ey - 0.01 * open]);
      }

      const all = face.lines.concat(eyes);
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = `rgba(${pc},${0.1 + energy * 0.18})`;
      for (const line of all) {
        ctx.beginPath();
        line.forEach((p, i) => {
          const [x, y] = P(p);
          if (i) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        });
        ctx.stroke();
      }
      let idx = 0;
      for (const line of all) {
        for (const p of line) {
          idx++;
          const tw = L.reduced ? 0.8 : 0.6 + 0.4 * Math.sin(idx * 1.7 + t * 0.002);
          const [x, y] = P(p);
          const r = (0.7 + (idx % 3) * 0.35) * (0.85 + energy * 0.25);
          ctx.fillStyle = `rgba(${star},${0.45 + tw * 0.5})`;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Irises: stars gathering into an eye of light as it opens.
      if (open > 0.25) {
        const vis = Math.min(1, (open - 0.25) / 0.5);
        const ic = L.mood === 'awe' ? rgb(palette.gold) : pc;
        for (const c of irises) {
          const [x, y] = P(c);
          const rr = S * 0.045 * vis;
          const glow = ctx.createRadialGradient(x, y, 0, x, y, rr * 3);
          glow.addColorStop(0, `rgba(${ic},${0.55 * vis})`);
          glow.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, rr * 3, 0, Math.PI * 2);
          ctx.fill();
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + t * 0.0004;
            ctx.fillStyle = `rgba(${ic},${0.8 * vis})`;
            ctx.beginPath();
            ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 0.9, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = `rgba(255,255,255,${0.9 * vis})`;
          ctx.beginPath();
          ctx.arc(x, y, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = 'source-over';

      // Earth at the forehead.
      const [ex, ey] = P([0, -0.6]);
      const R = Math.max(5, S * 0.13);
      const halo = ctx.createRadialGradient(ex, ey, R * 0.6, ex, ey, R * (2.8 + energy));
      halo.addColorStop(0, `rgba(${rgb('#7FE9FF')},${0.4 + energy * 0.25})`);
      halo.addColorStop(0.4, `rgba(${rgb(palette.teal)},${0.12 + energy * 0.1})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(ex, ey, R * (2.8 + energy), 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(ex, ey, R, 0, Math.PI * 2);
      ctx.clip();
      const ocean = ctx.createRadialGradient(ex - R * 0.35, ey - R * 0.35, R * 0.1, ex, ey, R);
      ocean.addColorStop(0, '#5BC8FF');
      ocean.addColorStop(0.55, '#1660C8');
      ocean.addColorStop(1, '#071B48');
      ctx.fillStyle = ocean;
      ctx.fillRect(ex - R, ey - R, R * 2, R * 2);
      const spin = t * (L.reduced ? 0.00002 : 0.00018);
      const blob = (list: typeof face.continents, color: string) => {
        ctx.fillStyle = color;
        for (const c of list) {
          const lon = c.lon + spin;
          const front = Math.cos(lon);
          if (front <= 0) continue;
          const x = ex + Math.sin(lon) * R * Math.cos(c.lat * 0.6);
          const y = ey + Math.sin(c.lat * 0.9) * R * 0.85;
          ctx.beginPath();
          ctx.ellipse(x, y, c.r * R * front, c.r * R * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      };
      blob(face.continents, 'rgba(61,220,151,0.85)');
      blob(face.clouds, 'rgba(238,243,255,0.35)');
      const night = ctx.createLinearGradient(ex - R, ey, ex + R, ey);
      night.addColorStop(0, 'rgba(2,2,5,0)');
      night.addColorStop(0.55, 'rgba(2,2,5,0.1)');
      night.addColorStop(1, 'rgba(2,2,5,0.7)');
      ctx.fillStyle = night;
      ctx.fillRect(ex - R, ey - R, R * 2, R * 2);
      ctx.restore();
      ctx.strokeStyle = 'rgba(160,235,255,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ex, ey, R, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(${rgb(palette.gold)},${0.22 + energy * 0.25})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(ex, ey, R * 1.55, 0, Math.PI * 2);
      ctx.stroke();
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div ref={wrapRef} className="face-wrap" role="img" aria-label="A translucent human face made of stars, with Earth glowing at its forehead">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
