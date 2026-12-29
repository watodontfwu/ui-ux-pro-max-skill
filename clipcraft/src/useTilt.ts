import { useRef, type PointerEvent } from 'react';

/** Turns an element in 3D towards the mouse. Pair with the `tilt` class. */
export function useTilt<T extends HTMLElement>(degrees: number) {
  const ref = useRef<T>(null);
  const set = (x: number, y: number) => {
    ref.current?.style.setProperty('--tilt-x', `${x}deg`);
    ref.current?.style.setProperty('--tilt-y', `${y}deg`);
  };
  return {
    ref,
    onPointerMove(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || !ref.current) return;
      const box = ref.current.getBoundingClientRect();
      set(
        (0.5 - (event.clientY - box.top) / box.height) * degrees,
        ((event.clientX - box.left) / box.width - 0.5) * degrees,
      );
    },
    onPointerLeave: () => set(0, 0),
  };
}
