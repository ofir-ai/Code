/**
 * What the player holds: a mouse or a finger. Phones and tablets start in touch
 * mode and stay there; a laptop with a touch screen follows the last thing used.
 */
const query = (q: string): boolean => typeof matchMedia === 'function' && matchMedia(q).matches;
const handheld = query('(pointer: coarse)');

const listeners = new Set<() => void>();
let touch = handheld;

export const device = {
  /** Fingers are the main way in on this machine, whatever was used last. */
  handheld,
  get touch(): boolean {
    return touch;
  },
};

export function setTouch(on: boolean): void {
  if (on === touch) return;
  touch = on;
  mark();
  for (const f of listeners) f();
}

/** Calls back whenever the player changes hands. Returns the way to stop. */
export function onDeviceChange(f: () => void): () => void {
  listeners.add(f);
  return () => void listeners.delete(f);
}

const mark = (): void => void globalThis.document?.documentElement.classList.toggle('touch', touch);

/** Whether a phone or tablet can hide the bars of its browser. Safari on an iPhone cannot. */
export const canFillScreen = (): boolean => handheld && document.fullscreenEnabled === true;

/** Called once, before anything is drawn. */
export function watchDevice(): void {
  mark();
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') setTouch(true);
    else if (e.pointerType === 'mouse' && !handheld) setTouch(false);
  }, { capture: true });
}
