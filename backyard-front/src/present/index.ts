import type { CreateGameView, CreateMenuBackdrop } from '../shared/ui';
import { BattleView } from './view';

/** In-game view: 3D battlefield, input and HUD. */
export const createGameView: CreateGameView = (host, session, options) => new BattleView(host, session, options);

export const createMenuBackdrop: CreateMenuBackdrop = () => ({ frame() {}, dispose() {} });
