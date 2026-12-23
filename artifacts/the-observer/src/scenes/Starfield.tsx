import { useEffect, useRef } from 'react';

/** Slowly drifting cosmic particles. Static under reduced motion. */
export function Starfield({ reduced }: { reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    let raf = 0;
    const stars = Array.from({ length: 170 }, () => ({
      x: Math.random(),
      y: Math.random(),
      z: Math.random(),
      tw: Math.random() * Math.PI * 2,
      hue: Math.random(),
    }));
    const draw = (time: number) => {
      ctx.clearRect(0, 0, w, h);
      const cx = 0.5;
      const cy = 0.5;
      for (const s of stars) {
        if (!reduced) {
          // Gentle drift with a faint pull around the centre (gravitational lensing feel).
          const dx = s.x - cx;
          const dy = s.y - cy;
          s.x += -dy * 0.000035 * (0.4 + s.z) + 0.00001;
          s.y += dx * 0.000035 * (0.4 + s.z) - 0.00002 * s.z;
          if (s.x < 0) s.x += 1;
          if (s.x > 1) s.x -= 1;
          if (s.y < 0) s.y += 1;
          if (s.y > 1) s.y -= 1;
        }
        const a = reduced ? 0.4 + 0.35 * s.z : (0.3 + 0.5 * s.z) * (0.65 + 0.35 * Math.sin(time * 0.0011 + s.tw));
        ctx.fillStyle =
          s.hue < 0.12 ? `rgba(242,181,68,${a})` : s.hue < 0.42 ? `rgba(46,242,224,${a * 0.8})` : s.hue < 0.55 ? `rgba(169,139,255,${a})` : `rgba(238,243,255,${a})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, 0.35 + s.z * 1.25, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(0);
    };
    const loop = (time: number) => {
      draw(time);
      raf = requestAnimationFrame(loop);
    };
    resize();
    window.addEventListener('resize', resize);
    if (!reduced) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [reduced]);
  return <canvas ref={ref} className="obs-starfield" aria-hidden />;
}
