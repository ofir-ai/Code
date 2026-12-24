import type { CreateGameView, CreateMenuBackdrop } from '../shared/ui';
import { Diorama } from './diorama';
import { BattleView } from './view';

/** In-game view: 3D battlefield, input and HUD. */
export const createGameView: CreateGameView = (host, session, options) => new BattleView(host, session, options);

/** Animated scene behind the menus. Menus must work even where WebGL does not. */
export const createMenuBackdrop: CreateMenuBackdrop = (host, settings) => {
  try {
    return new Diorama(host, settings);
  } catch (error) {
    console.warn('Menu backdrop unavailable:', error);
    return { frame() {}, dispose() {} };
  }
};
