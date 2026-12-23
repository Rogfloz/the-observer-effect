import { useEffect, useRef, useState } from 'react';

/**
 * Smoothly counts a displayed number towards `value` (instant under reduced motion).
 * When `resetKey` changes (e.g. switching between solo and league balances) the
 * number jumps straight to `value` instead of counting between unrelated figures.
 */
export function useCountUp(value: number, reduced: boolean, duration = 900, resetKey?: string): number {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  const shownRef = useRef(value);
  const keyRef = useRef(resetKey);
  shownRef.current = shown;

  useEffect(() => {
    const keyChanged = keyRef.current !== resetKey;
    keyRef.current = resetKey;
    if (keyChanged || reduced || Math.abs(value - shownRef.current) < 1) {
      setShown(value);
      return;
    }
    fromRef.current = shownRef.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(fromRef.current + (value - fromRef.current) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced, duration, resetKey]);

  // On the render where the key changes, show the new value straight away.
  return keyRef.current !== resetKey ? value : shown;
}
