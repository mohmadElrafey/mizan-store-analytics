import { useEffect, useRef, useState } from 'react';

const ease = (t: number): number => 1 - (1 - t) ** 3;

/**
 * Moves a list of numbers smoothly to new values, starting from wherever they are now, so a slider that
 * keeps moving never makes the drawing jump. Jumps straight to the target when motion is unwelcome.
 */
export function useTween(target: readonly number[], duration: number, from: readonly number[] = target): readonly number[] {
  const [shown, setShown] = useState(from);
  const current = useRef(from);
  const key = target.join();

  useEffect(() => {
    const goal = key.split(',').map(Number);
    const start = current.current;
    const apply = (values: readonly number[]): void => {
      current.current = values;
      setShown(values);
    };
    const instant = matchMedia('(prefers-reduced-motion: reduce)').matches || start.length !== goal.length;
    const startedAt = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = instant ? 1 : Math.min(1, Math.max(0, (now - startedAt) / duration));
      const amount = ease(progress);
      apply(progress === 1 ? goal : goal.map((value, i) => (start[i] ?? value) + (value - (start[i] ?? value)) * amount));
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [key, duration]);

  return shown;
}
