import type { CreateGameView, CreateMenuBackdrop } from '../shared/ui';
import { NODE_DEFS, UNIT_DEFS } from '../shared/catalog';

/** Placeholder top-down canvas view; replaced by the presentation workstream. */
export const createGameView: CreateGameView = (host, session, options) => {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:100%;height:100%';
  host.append(canvas);
  const g = canvas.getContext('2d')!;
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') options.onPauseRequested(); };
  addEventListener('keydown', onKey);
  return {
    frame() {
      canvas.width = innerWidth; canvas.height = innerHeight;
      const t = session.terrain, s = Math.min(innerWidth / t.width, innerHeight / t.height);
      for (let j = 0; j < t.height; j++) for (let i = 0; i < t.width; i++) {
        g.fillStyle = t.blocked[j * t.width + i] ? '#333' : ['#5c7f3a', '#86663f', '#dcc48a', '#aaa', '#6b4a2f', '#5a4532', '#3f6a2a', '#3f8fc4', '#6f8f4a', '#a07b4f', '#bbb'][t.surface[j * t.width + i]];
        g.fillRect(i * s, j * s, s + 1, s + 1);
      }
      for (const b of session.state.buildings.values()) { g.fillStyle = '#2b3a18'; g.fillRect(b.tx * s, b.ty * s, b.size * s, b.size * s); }
      for (const n of session.state.nodes.values()) { g.fillStyle = '#f2b92e'; g.beginPath(); g.arc(n.x * s, n.y * s, NODE_DEFS[n.type].radius * s, 0, 7); g.fill(); }
      for (const u of session.state.units.values()) { g.fillStyle = u.faction === 'ants' ? '#c4372c' : '#a9c46c'; g.beginPath(); g.arc(u.x * s, u.y * s, UNIT_DEFS[u.type].radius * s, 0, 7); g.fill(); }
    },
    applySettings() {},
    dispose() { canvas.remove(); removeEventListener('keydown', onKey); },
  };
};

export const createMenuBackdrop: CreateMenuBackdrop = () => ({ frame() {}, dispose() {} });
