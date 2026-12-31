import type { Faction } from '../../shared/types';
import type { Style } from './geo';

/** Plastic colours per side, multiplied onto the grey unit models. */
export const FACTION_TINT: Record<Faction, [number, number, number]> = {
  player: hex('#7f9c38'),
  ally: hex('#d9b877'),
  tan: hex('#c98a4b'),
  blue: hex('#3f7fd6'),
  red: hex('#cc3340'),
  neutral: hex('#a5a9a2'),
  ants: [1, 1, 1],
};

export function hex(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  const f = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}

/** Moulded faction plastic; `shade` is a grey level (1 = pure tint). */
export function plastic(shade = 1, rough = 0.36): Style {
  const v = Math.round(255 * Math.min(1, Math.pow(shade, 1 / 2.2)));
  return { color: `rgb(${v},${v},${v})`, rough, tint: 1 };
}

export const TOY = {
  red: { color: '#c93a2b', rough: 0.32 },
  orange: { color: '#e8641b', rough: 0.34 },
  yellow: { color: '#f0b428', rough: 0.32 },
  blue: { color: '#2f7fc0', rough: 0.32 },
  teal: { color: '#2d9a8c', rough: 0.34 },
  white: { color: '#ece6d6', rough: 0.4 },
  black: { color: '#24231f', rough: 0.45 },
  grey: { color: '#8d918c', rough: 0.45 },
  wood: { color: '#c89a5c', rough: 0.72 },
  woodDark: { color: '#8f6636', rough: 0.78 },
  popsicle: { color: '#e2c08a', rough: 0.68 },
  cardboard: { color: '#b98a55', rough: 0.88 },
  cardboardDark: { color: '#8f653a', rough: 0.9 },
  steel: { color: '#a9b0b3', rough: 0.3, metal: 0.85 },
  brass: { color: '#d8a838', rough: 0.3, metal: 0.8 },
  copper: { color: '#c4753a', rough: 0.34, metal: 0.75 },
  rubber: { color: '#2b2a28', rough: 0.75 },
  dirt: { color: '#7b5532', rough: 0.96 },
  dirtDark: { color: '#4d331d', rough: 0.98 },
  terracotta: { color: '#c0673c', rough: 0.82 },
  glass: { color: '#cfe4e2', rough: 0.08 },
} satisfies Record<string, Style>;
