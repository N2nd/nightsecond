import { flushSync } from 'react-dom';

export function runViewTransition(update: () => void, focusTargetId?: string): void {
  const focusTarget = (): void => {
    if (!focusTargetId) return;
    requestAnimationFrame(() => {
      document.getElementById(focusTargetId)?.focus();
    });
  };

  if (typeof document.startViewTransition !== 'function') {
    update();
    focusTarget();
    return;
  }

  const transition = document.startViewTransition(() => {
    flushSync(() => {
      update();
    });
  });

  transition.finished.finally(() => {
    focusTarget();
  });
}
