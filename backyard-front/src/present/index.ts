import type { CreateGameView, CreateMenuBackdrop, GameView, GameViewOptions } from '../shared/ui';
import { Diorama } from './diorama';
import { BattleView } from './view';

/** Shown instead of the battlefield when the browser cannot create it. */
function unsupportedView(host: HTMLElement, options: GameViewOptions): GameView {
  const box = document.createElement('div');
  box.className = 'bf-unsupported';
  box.innerHTML =
    '<div><b>The battlefield could not start</b><p>Backyard Front needs WebGL 2. Turn on hardware acceleration in your browser settings, or try a current version of Chrome, Edge or Firefox.</p><button type="button">Open menu</button></div>';
  box.querySelector('button')!.addEventListener('click', () => options.onPauseRequested());
  host.append(box);
  return { frame() {}, applySettings() {}, toast() {}, snapshot: () => ({ x: 0, y: 0, span: 0, groups: [] }), dispose: () => box.remove() };
}

/** In-game view: 3D battlefield, input and HUD. */
export const createGameView: CreateGameView = (host, session, options) => {
  const before = host.childElementCount;
  try {
    return new BattleView(host, session, options);
  } catch (error) {
    console.error('Could not create the battlefield:', error);
    while (host.childElementCount > before) host.lastElementChild!.remove();
    return unsupportedView(host, options);
  }
};

/** Animated scene behind the menus. Menus must work even where WebGL does not. */
export const createMenuBackdrop: CreateMenuBackdrop = (host, settings) => {
  const before = host.childElementCount;
  try {
    return new Diorama(host, settings);
  } catch (error) {
    console.warn('Menu backdrop unavailable:', error);
    while (host.childElementCount > before) host.lastElementChild!.remove();
    return { frame() {}, dispose() {} };
  }
};
