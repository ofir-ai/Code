import type { CursorKind } from './orders';

const svg = (body: string, hx: number, hy: number, fallback: string): string =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>${body}</svg>`)}") ${hx} ${hy}, ${fallback}`;

/** Plastic arrow used as the base of most cursors. */
const arrow = (fill: string): string =>
  `<path d='M3 2 L3 21 L8 16.6 L11.4 24 L15.2 22.3 L11.9 15 L18.6 14.4 Z' fill='${fill}' stroke='#1d2414' stroke-width='1.8' stroke-linejoin='round'/>`;
const cross = (c: string, inner = ''): string =>
  `<g fill='none' stroke='#1d2414' stroke-width='5'><circle cx='16' cy='16' r='9'/><path d='M16 2v7M16 23v7M2 16h7M23 16h7'/></g><g fill='none' stroke='${c}' stroke-width='2.4'><circle cx='16' cy='16' r='9'/><path d='M16 2.5v6.5M16 23v6.5M2.5 16h6.5M23 16h6.5'/></g>${inner}`;
const badge = (glyph: string, c: string): string => `${arrow('#dfe9bf')}<circle cx='23' cy='23' r='8' fill='${c}' stroke='#1d2414' stroke-width='1.6'/>${glyph}`;

export const CURSORS: Record<CursorKind | 'attackMove' | 'patrol' | 'place', string> = {
  default: svg(arrow('#dfe9bf'), 3, 2, 'default'),
  select: svg(`<g fill='none' stroke='#1d2414' stroke-width='5'><path d='M5 11V5h6M21 5h6v6M27 21v6h-6M11 27H5v-6'/></g><g fill='none' stroke='#cfe88a' stroke-width='2.6'><path d='M5 11V5h6M21 5h6v6M27 21v6h-6M11 27H5v-6'/></g>`, 16, 16, 'pointer'),
  move: svg(badge(`<path d='M23 18.5v8M19.6 23l3.4 3.6 3.4-3.6' fill='none' stroke='#1d2414' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/>`, '#9dcc4c'), 3, 2, 'default'),
  attack: svg(cross('#ff5a40', `<circle cx='16' cy='16' r='2' fill='#ff5a40' stroke='#1d2414'/>`), 16, 16, 'crosshair'),
  attackMove: svg(cross('#ff8a3c', `<path d='M12.5 14.5 16 11l3.5 3.5M12.5 19.5 16 16l3.5 3.5' fill='none' stroke='#ff8a3c' stroke-width='2'/>`), 16, 16, 'crosshair'),
  patrol: svg(cross('#9dcc4c', `<path d='M12 14h8l-2-2M20 18h-8l2 2' fill='none' stroke='#cfe88a' stroke-width='1.8'/>`), 16, 16, 'crosshair'),
  gather: svg(badge(`<path d='M19 21h8l-1.2 6h-5.6zM21 21l1-2.6h2l1 2.6' fill='#fff1c4' stroke='#1d2414' stroke-width='1.4' stroke-linejoin='round'/>`, '#f2b92e'), 3, 2, 'default'),
  build: svg(badge(`<path d='M19.5 26.5l5-5M22 19l5 5-1.8 1.8-5-5z' fill='#eaf6ff' stroke='#1d2414' stroke-width='1.5' stroke-linejoin='round'/>`, '#5fb2e6'), 3, 2, 'default'),
  rally: svg(badge(`<path d='M20.5 28v-9l6 2.4-6 2.4' fill='#fff' stroke='#1d2414' stroke-width='1.4'/>`, '#9dcc4c'), 3, 2, 'default'),
  no: svg(`<circle cx='16' cy='16' r='10' fill='none' stroke='#1d2414' stroke-width='6'/><circle cx='16' cy='16' r='10' fill='none' stroke='#ff5a40' stroke-width='3'/><path d='M9 9l14 14' stroke='#ff5a40' stroke-width='3'/>`, 16, 16, 'not-allowed'),
  place: svg(`<g fill='none' stroke='#1d2414' stroke-width='4.5'><path d='M16 6v20M6 16h20'/></g><g fill='none' stroke='#f1e9d2' stroke-width='2'><path d='M16 6v20M6 16h20'/></g>`, 16, 16, 'crosshair'),
};
