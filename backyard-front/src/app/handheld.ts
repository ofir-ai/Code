import { canFillScreen, device } from '../shared/device';
import type { Settings } from '../shared/save';

/**
 * What a phone needs besides the game: the whole screen, a display that does
 * not go dark in a quiet moment, and a Back button that pauses instead of
 * throwing the game away. Does nothing on a desktop computer. Every part of it
 * may be refused by the browser; the game is the same without.
 */
export class Handheld {
  private playing = false;
  /** The player has left the full screen on their own; asking again would be rude. */
  private declined = false;
  private lock: WakeLockSentinel | null = null;

  constructor(private readonly settings: () => Settings, onBack: () => void) {
    if (!device.handheld) return;
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && this.playing && !document.hidden) this.declined = true;
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.playing) void this.stayAwake();
    });
    addEventListener('popstate', () => {
      if (!this.playing) return;
      this.guardBack();
      onBack();
    });
  }

  /** Called from the tap that starts a mission; browsers grant nothing without one. */
  enter(): void {
    if (!device.handheld) return;
    this.playing = true;
    if (this.settings().fullscreen && !this.declined && canFillScreen() && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    this.guardBack();
    void this.stayAwake();
  }

  leave(): void {
    this.playing = false;
    void this.lock?.release().catch(() => {});
    this.lock = null;
  }

  private guardBack(): void {
    try {
      if (!history.state?.inGame) history.pushState({ inGame: true }, '');
    } catch {
      // Not allowed inside some frames.
    }
  }

  private async stayAwake(): Promise<void> {
    try {
      this.lock = (await navigator.wakeLock?.request('screen')) ?? null;
    } catch {
      this.lock = null; // needs a secure address and some battery
    }
  }
}
