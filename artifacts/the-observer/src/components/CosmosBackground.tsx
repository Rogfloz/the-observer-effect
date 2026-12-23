import { useEffect, useRef } from 'react';
import { REALITIES, type Reality } from '@/game';
import { palette, realityPalette } from '@/theme/palette';
import { rgb } from '@/lib/color';

interface Props {
  reality: Reality;
  reduced: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  r: number;
  phase: number;
  tone: number;
}

/**
 * Drifting cosmic particles bent by a slow, invisible mass: a weak
 * gravitational lens wanders across the sky and pushes the apparent position
 * of every star outward from it.
 */
export function CosmosBackground({ reality, reduced }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef({ reality, reduced });
  propsRef.current = { reality, reduced };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    let dpr = 1;
    let parts: Particle[] = [];
    let raf = 0;
    let last = 0;
    let time = 0;

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const count = Math.min(240, Math.round((w * h) / 6500));
      parts = Array.from({ length: count }, () => {
        const z = 0.2 + Math.random() * 0.8;
        const roll = Math.random();
        return { x: Math.random() * w, y: Math.random() * h, z, r: 0.35 + z * z * 1.5, phase: Math.random() * 6.28, tone: roll < 0.62 ? 0 : roll < 0.82 ? 1 : roll < 0.96 ? 2 : 3 };
      });
      last = 0;
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden) {
        last = now;
        return;
      }
      const { reality: rl, reduced: red } = propsRef.current;
      if (red && last && now - last < 250) return;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      if (!red) time += dt;

      const tones = [rgb(palette.starlight), rgb(realityPalette[rl].primary), rgb(palette.violetSoft), rgb(palette.gold)];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cx = w * (0.5 + 0.3 * Math.sin(time * 0.000045));
      const cy = h * (0.4 + 0.2 * Math.sin(time * 0.000031 + 1.3));
      const E = Math.min(w, h) * 0.11;

      // The lens itself: a faint darkening with a thin Einstein ring.
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, E * 1.4);
      g.addColorStop(0, 'rgba(2,2,5,0.5)');
      g.addColorStop(0.55, 'rgba(2,2,5,0.18)');
      g.addColorStop(1, 'rgba(2,2,5,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, E * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${tones[1]},0.07)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, E * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      for (const p of parts) {
        if (!red) {
          p.x += 0.006 * p.z * dt;
          p.y -= 0.0022 * p.z * dt;
          if (p.x > w + 4) p.x = -4;
          if (p.y < -4) p.y = h + 4;
        }
        const dx = p.x - cx;
        const dy = p.y - cy;
        const d = Math.sqrt(dx * dx + dy * dy) + 0.01;
        const push = Math.min((E * E) / d, E * 1.1) * 0.42 * p.z;
        const x = p.x + (dx / d) * push;
        const y = p.y + (dy / d) * push;
        const tw = red ? 0.8 : 0.65 + 0.35 * Math.sin(p.phase + time * 0.0012 * (0.4 + p.z));
        const a = (0.25 + p.z * 0.65) * tw;
        ctx.fillStyle = `rgba(${tones[p.tone]},${a.toFixed(3)})`;
        if (p.r < 1) {
          ctx.fillRect(x, y, p.r * 1.6, p.r * 1.6);
        } else {
          ctx.beginPath();
          ctx.arc(x, y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    resize();
    window.addEventListener('resize', resize);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <>
      {REALITIES.map((r) => (
        <div key={r} aria-hidden className={`nebula nebula--${r}`} style={{ opacity: r === reality ? 1 : 0 }} />
      ))}
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-0 h-full w-full" />
      <div aria-hidden className="vignette" />
    </>
  );
}
