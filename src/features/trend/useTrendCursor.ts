import { type KeyboardEvent, type PointerEvent, useState } from 'react';

interface Cursor {
  index: number | null;
  handlers: {
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: () => void;
    onKeyDown: (event: KeyboardEvent) => void;
    onBlur: () => void;
  };
}

/** Which bucket is being read, by pointer or arrow keys. The pointer only has to be in its column. */
export function useTrendCursor(count: number, layout: { start: number; step: number; width: number; rtl: boolean }): Cursor {
  const [index, setIndex] = useState<number | null>(null);
  const clamp = (value: number): number => Math.min(count - 1, Math.max(0, value));
  return {
    index: index === null || index >= count ? null : index,
    handlers: {
      onPointerMove: (event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const fromStart = layout.rtl ? box.right - event.clientX : event.clientX - box.left;
        setIndex(clamp(Math.floor((fromStart - layout.start) / layout.step)));
      },
      onPointerLeave: () => setIndex(null),
      onBlur: () => setIndex(null),
      onKeyDown: (event) => {
        const forward = layout.rtl ? 'ArrowLeft' : 'ArrowRight';
        const back = layout.rtl ? 'ArrowRight' : 'ArrowLeft';
        if (event.key !== forward && event.key !== back) return;
        event.preventDefault();
        setIndex((current) => (current === null ? (event.key === forward ? 0 : count - 1) : clamp(current + (event.key === forward ? 1 : -1))));
      },
    },
  };
}
