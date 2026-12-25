import { BUILDING_DEFS, PLAYER_BUILD_MENU, UNIT_DEFS } from '../shared/catalog';
import type { Difficulty, MissionDef } from '../shared/mission';
import type { PlayerBuildingType, PlayerUnitType } from '../shared/types';
import { listing } from './dom';

/** Each row: keys (rendered as keycaps; '|' separates alternatives) and what they do. */
export type ControlRow = [keys: string[], action: string];

export const CONTROLS: { title: string; rows: ControlRow[] }[] = [
  {
    title: 'Camera',
    rows: [
      [['WASD', '|', 'Arrows'], 'Move the camera'],
      [['Wheel'], 'Zoom'],
      [['Middle Drag'], 'Drag the view'],
      [['Left Click'], 'On the minimap: jump there'],
      [['Space'], 'Go to the last alert'],
      [['Home'], 'Go to the Command Post'],
    ],
  },
  {
    title: 'Selecting',
    rows: [
      [['Left Click'], 'Select one unit or building'],
      [['Drag'], 'Select everything in the box'],
      [['Double Click'], 'Select all of that type in view'],
      [['Shift', 'Left Click'], 'Add or remove'],
      [['Ctrl', 'A'], 'Select all combat units'],
      [['Tab', '|', '.'], 'Next idle Hauler'],
      [['Shift', '1–9'], 'Make a group'],
      [['1–9'], 'Recall a group; twice to centre it'],
    ],
  },
  {
    title: 'Orders',
    rows: [
      [['Right Click'], 'Move, attack, gather, repair, follow, or set a rally point'],
      [['Shift', 'Right Click'], 'Queue the order'],
      [['F'], 'Attack-move: advance and fight on the way'],
      [['P'], 'Patrol between two points'],
      [['H'], 'Hold position'],
      [['X'], 'Stop'],
      [['G'], 'Haulers: return cargo'],
      [['Delete', 'Delete'], 'Dismantle a building (press twice)'],
      [['Esc'], 'Cancel, then deselect, then pause'],
    ],
  },
];

export const buildKeys = (): ControlRow[] => PLAYER_BUILD_MENU.map((b) => [[BUILDING_DEFS[b].hotkey ?? ''], BUILDING_DEFS[b].name]);

const TRAINERS: PlayerBuildingType[] = ['hq', 'barracks', 'workshop'];
export const trainKeys = (): { at: string; rows: ControlRow[] }[] =>
  TRAINERS.map((b) => ({ at: BUILDING_DEFS[b].name, rows: BUILDING_DEFS[b].trains.map((u): ControlRow => [[UNIT_DEFS[u].hotkey ?? ''], UNIT_DEFS[u].name]) }));

export const BASICS: { title: string; text: string }[] = [
  { title: 'Feed the base', text: 'Haulers strip broken toys and carry the plastic to the nearest drop-off. A Depot beside the toy makes every trip shorter.' },
  { title: 'Build it up', text: 'Select a Hauler, press B, pick a structure and place it. A Barracks trains infantry; a Battery Station makes power for the heavier kit.' },
  { title: 'Look before you walk', text: 'You see only what your units and buildings see. Skaters see furthest. Tall grass hides whoever stands in it, on both sides.' },
  { title: 'Fight in a group', text: 'Advance with F, not with a plain move. Soldiers beside blocks and stones take less damage from acid.' },
  { title: 'Split the army', text: 'Raids go for whatever is left alone. Leave a few soldiers or a Cap Gun Nest at home before you march.' },
  { title: 'Watch the warnings', text: 'Big waves are announced up to half a minute ahead. Space takes you to the last alert.' },
];

export const FIELD_GUIDE: { ant: 'antWorker' | 'antScout' | 'antSoldier' | 'antSpitter' | 'antMajor'; answer: string }[] = [
  { ant: 'antWorker', answer: 'Every crumb it carries home pays for a raid. Swat it.' },
  { ant: 'antScout', answer: 'Stop it before it gets home and no raid follows.' },
  { ant: 'antSoldier', answer: 'Troopers in a group, a Cap Gun Nest, or Sprayers up close.' },
  { ant: 'antSpitter', answer: 'Stay in cover, or reach it fast. Lobbers outrange it.' },
  { ant: 'antMajor', answer: 'Rifles hardly scratch it. Bring Lobbers, a Zapper or a tank.' },
];

export const DIFFICULTIES: { id: Difficulty; name: string; text: string }[] = [
  { id: 'easy', name: 'Easy', text: 'Ants are weaker and bite softer. For learning the ropes or enjoying the view.' },
  { id: 'normal', name: 'Normal', text: 'The campaign as designed. Attacks need an answer, not perfection.' },
  { id: 'hard', name: 'Hard', text: 'Tougher ants that bite harder. For players who already scout, split and focus fire.' },
];

/** What a mission lets the player use for the first time, compared with earlier ones. */
export function firstSeen(mission: MissionDef, all: readonly MissionDef[]): string[] {
  const before = all.filter((m) => m.id < mission.id);
  const buildings = mission.rules.buildings.filter((b: PlayerBuildingType) => !before.some((m) => m.rules.buildings.includes(b)));
  const units = mission.rules.units.filter((u: PlayerUnitType) => u !== 'worker' && !before.some((m) => m.rules.units.includes(u)));
  return [...buildings.map((b) => BUILDING_DEFS[b].name), ...units.map((u) => UNIT_DEFS[u].name)];
}

/** Advice on the defeat screen, chosen by what went wrong. */
export function defeatTips(mission: MissionDef, lost: { buildingsLost: number; unitsLost: number; unitsTrained: number; time: number }): string {
  const { rules, briefing } = mission;
  const has = (b: PlayerBuildingType) => rules.buildings.includes(b);
  if (lost.buildingsLost > 0 && has('gunnest')) return 'A Cap Gun Nest beside the way in, with a Hauler behind it to repair, holds longer than the same plastic spent on Troopers.';
  if (lost.buildingsLost > 0) return 'Meet the ants before they reach the base. Keep the squad together at the way in, and pull it back as soon as an alert comes up.';
  if (rules.units.length > 1 && lost.unitsTrained < 5) return 'Keep the Barracks busy from the first minute. A queue of five costs nothing extra and marches out as one squad.';
  if (lost.unitsLost > 12) return 'Gather the squad before you fight and advance with F. Soldiers who arrive one at a time are lost one at a time.';
  return briefing.advice[0] ?? `Remember: ${listing(briefing.orders)}`;
}
