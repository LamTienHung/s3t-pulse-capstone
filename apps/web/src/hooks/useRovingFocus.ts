import { useCallback, type KeyboardEvent, type RefObject } from 'react';

// Lab 2 keyboard pattern: inside a list, ↑/↓ (or ←/→) move focus to the previous / next item,
// Home / End jump to the first / last one. Items are found with `itemSelector` inside the container.
export function useRovingFocus(containerRef: RefObject<HTMLElement | null>, itemSelector: string) {
  return useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      const container = containerRef.current;
      if (!container) return;
      const items = [...container.querySelectorAll<HTMLElement>(itemSelector)];
      if (items.length === 0) return;

      // Only react when focus is on an item itself, so arrows still work inside inputs and sliders
      const current = items.indexOf(e.target as HTMLElement);
      if (current === -1) return;

      let next = current;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = Math.min(current + 1, items.length - 1);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = Math.max(current - 1, 0);
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = items.length - 1;
      else return;

      e.preventDefault(); // no page scroll: the focused item scrolls itself into view
      items[next]?.focus();
    },
    [containerRef, itemSelector],
  );
}