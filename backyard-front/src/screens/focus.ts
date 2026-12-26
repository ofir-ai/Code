const FOCUSABLE = 'button:not([disabled]), input, [tabindex="0"]';

/**
 * Arrow keys walk between controls by position on screen, so the menus work
 * like a game menu. Returns false when the control needs the key itself.
 */
export function moveFocus(root: HTMLElement, key: string, target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement && (key === 'ArrowLeft' || key === 'ArrowRight')) return false;
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.offsetParent !== null);
  const active = document.activeElement as HTMLElement | null;
  if (!active || !items.includes(active)) {
    items[0]?.focus();
    return true;
  }
  const from = active.getBoundingClientRect();
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const item of items) {
    if (item === active) continue;
    const r = item.getBoundingClientRect();
    const dx = r.left + r.width / 2 - cx;
    const dy = r.top + r.height / 2 - cy;
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const along = key === 'ArrowLeft' ? -dx : key === 'ArrowRight' ? dx : key === 'ArrowUp' ? -dy : dy;
    if (along <= 4) continue;
    // Prefer controls straight ahead over diagonal ones.
    const score = along + Math.abs(horizontal ? dy : dx) * 2.2;
    if (score < bestScore) (bestScore = score), (best = item);
  }
  best?.focus();
  return true;
}
