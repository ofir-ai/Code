import { campaignOf } from '../shared/campaign';
import { BUILDING_DEFS, PLAYER_BUILD_MENU, SUPPORTS, SUPPORT_DEFS, UNIT_DEFS, UPGRADES, UPGRADE_DEFS, type Cost } from '../shared/catalog';
import type { CommanderLevel, Difficulty, MissionDef } from '../shared/mission';
import type { AntUnitType, PlayerBuildingType, PlayerUnitType } from '../shared/types';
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
      [['Tab', '|', '.'], 'Next idle Hauler or work vehicle'],
      [['Shift', '1–9'], 'Make a group'],
      [['1–9'], 'Recall a group; twice to centre it'],
    ],
  },
  {
    title: 'Orders',
    rows: [
      [['Right Click'], 'Move, attack, gather, repair, clear dirt, follow, or set a rally point'],
      [['Shift', 'Right Click'], 'Queue the order'],
      [['F'], 'Attack-move: advance and fight on the way'],
      [['P'], 'Patrol between two points'],
      [['H'], 'Hold position'],
      [['X'], 'Stop'],
      [['G'], 'Haulers: return cargo'],
      [['C'], 'Toy Dozer: clear a mound or tunnel'],
      [['T'], 'Sticker-Layer: lay a sticker pad'],
      [['R'], 'Pop-Up Bot: release the foam'],
      [['Z'], 'Sweeper, Lieutenant Mold: lay a mine'],
      [['V'], 'Sweep for mines around a spot'],
      [['Delete', 'Delete'], 'Dismantle a building (press twice)'],
      [['Esc'], 'Cancel, then deselect, then pause'],
    ],
  },
];

/** The same for fingers. */
export const GESTURES: { title: string; rows: ControlRow[] }[] = [
  {
    title: 'Looking around',
    rows: [
      [['Drag'], 'Move the view'],
      [['Pinch'], 'Zoom'],
      [['Tap minimap'], 'Look there'],
      [['Tap alert'], 'Look at what happened. Red arrows at the edge do the same'],
    ],
  },
  {
    title: 'Selecting',
    rows: [
      [['Tap'], 'Select one unit or building'],
      [['Double tap'], 'Select all of that type in view'],
      [['Hold', 'Drag'], 'Draw a box around several'],
      [['Box'], 'The next drag draws a box'],
      [['Army'], 'Select all combat units. On a phone it appears while nothing is selected'],
      [['×'], 'Let go of the selection'],
      [['Add'], 'While it is on, taps add to the selection'],
      [['Group'], 'Make a group. Tap its number to select it, twice to look at it, hold it to change it'],
    ],
  },
  {
    title: 'Orders',
    rows: [
      [['Tap'], 'With units selected: move, attack, gather, clear dirt or go on building'],
      [['Hold'], 'On a damaged building or vehicle: repair it. On a friend: follow and guard. On a drop-off: bring cargo home'],
      [['Hold minimap'], 'Send the selected units there'],
      [['Add'], 'While it is on, orders line up one after the other'],
      [['Rally'], 'Then tap where new units should go'],
      [['More'], 'On a phone: the other orders, with Add, Group and Rally'],
    ],
  },
  {
    title: 'Buttons',
    rows: [
      [['Hold'], 'On any button of the command card: read what it does and what it costs'],
      [['Place'], 'Drag a new structure into position first. A Barricade grows into a line as you drag'],
      [['Queue'], 'Tap a unit in training to cancel it and get the plastic back'],
    ],
  },
];

export const buildKeys = (): ControlRow[] => PLAYER_BUILD_MENU.map((b) => [[BUILDING_DEFS[b].hotkey ?? ''], BUILDING_DEFS[b].name]);

const TRAINERS: PlayerBuildingType[] = ['hq', 'barracks', 'workshop', 'zapper'];
/** What a selected building offers: units, then upgrades (stages share a key), then support calls. */
export const trainKeys = (): { at: string; rows: ControlRow[] }[] =>
  TRAINERS.map((b) => {
    const stages = new Map<string, string[]>();
    for (const id of UPGRADES) if (UPGRADE_DEFS[id].building === b) stages.set(UPGRADE_DEFS[id].hotkey, [...(stages.get(UPGRADE_DEFS[id].hotkey) ?? []), UPGRADE_DEFS[id].name]);
    return {
      at: BUILDING_DEFS[b].name,
      rows: [
        ...BUILDING_DEFS[b].trains.map((u): ControlRow => [[UNIT_DEFS[u].hotkey ?? ''], UNIT_DEFS[u].name]),
        ...[...stages].map(([key, names]): ControlRow => [[key], names.join(', then ')]),
        ...(b === 'hq' ? SUPPORTS.map((s): ControlRow => [[SUPPORT_DEFS[s].hotkey], SUPPORT_DEFS[s].name]) : []),
      ],
    };
  });

export interface KitEntry {
  name: string;
  role: string;
  text: string;
  cost: Cost;
}
const building = (b: PlayerBuildingType): KitEntry => ({ name: BUILDING_DEFS[b].name, role: BUILDING_DEFS[b].role, text: BUILDING_DEFS[b].description, cost: BUILDING_DEFS[b].cost });
const roster = (pick: (u: PlayerUnitType) => boolean): KitEntry[] =>
  (Object.keys(UNIT_DEFS) as PlayerUnitType[])
    .filter((u) => UNIT_DEFS[u].trainedAt && pick(u))
    .map((u) => ({ name: UNIT_DEFS[u].name, role: UNIT_DEFS[u].role, text: UNIT_DEFS[u].description, cost: UNIT_DEFS[u].cost }));
/** The player's side of the field guide. */
export const kitGuide = (): { title: string; entries: KitEntry[] }[] => [
  { title: 'Soldiers and heroes', entries: roster((u) => !UNIT_DEFS[u].vehicle) },
  { title: 'Vehicles', entries: roster((u) => UNIT_DEFS[u].vehicle) },
  { title: 'Defenses', entries: PLAYER_BUILD_MENU.filter((b) => BUILDING_DEFS[b].weapon || b === 'barricade' || b === 'lightpost').map(building) },
  { title: 'Upgrades and support', entries: [...UPGRADES.map((id) => UPGRADE_DEFS[id]), ...SUPPORTS.map((id) => SUPPORT_DEFS[id])].map((d) => ({ name: d.name, role: d.role, text: d.description, cost: d.cost })) },
];

export const BASICS: { title: string; text: string }[] = [
  { title: 'Feed the base', text: 'Haulers strip broken toys and carry the plastic to the nearest drop-off. A Depot beside the toy makes every trip shorter.' },
  { title: 'Build it up', text: 'Select a Hauler, press B, pick a structure and place it. A Barracks trains infantry; a Battery Station makes power for the heavier kit.' },
  { title: 'Upgrade in place', text: 'Select a finished building and press U. The Command Post, Barracks, Workshop and Zapper can all be improved, and keep working meanwhile.' },
  { title: 'Look before you walk', text: 'You see only what your units and buildings see. Skaters see furthest. Tall grass hides whoever stands in it, on both sides.' },
  { title: 'Fight in a group', text: 'Advance with F, not with a plain move. Soldiers beside blocks and stones take less damage from acid.' },
  { title: 'Split the army', text: 'Raids go for whatever is left alone. Leave a few soldiers or a Cap Gun Nest at home before you march.' },
  { title: 'Watch the warnings', text: 'Big waves are announced up to half a minute ahead. Space takes you to the last alert.' },
  { title: 'Keep the lights on', text: 'Hollow Ants beaten in the dark get up again. Fight beside a Light Post, or bring Sprayers. Spore Caps open only in the light.' },
  { title: 'Mind the sky and the soil', text: 'Rifles only sting flying ants; Spring Half-Tracks and Sky Zappers bring them down. Where the soil heaves, a tunnel is about to open: close it fast.' },
  { title: 'Mind your step', text: 'The Tan army buries snap-cap mines. Sweepers, Corporal Dash and Lieutenant Mold see them; a Sweeper takes them apart. Your own mines work the same way.' },
  { title: 'Save when it goes well', text: 'Esc opens the pause menu, where any mission or battle can be saved and picked up later. The game also saves by itself every two minutes.' },
  { title: 'Fight a battle', text: 'Battle in the main menu is a free match against the Tan army. Million Battle is one large stage against three armies at once, with more plastic than anybody can spend. Two Players is the same between two people on one home network, on computers, tablets or phones.' },
];

/** What to do about the other army. */
export const TAN_GUIDE: { title: string; text: string; answer: string }[] = [
  { title: 'Tan soldiers', text: 'The same moulds as ours in another colour, with the same names, strengths and weaknesses. They build, gather, scout and attack the way you do.', answer: 'Rattlers and Lobbers against a crowd, Longshots against single soldiers.' },
  { title: 'Tan vehicles', text: 'Windup Tanks and Spring Half-Tracks come with every bigger attack.', answer: 'Corkers and Lieutenant Mold. Two or three mines on the way in help too.' },
  { title: 'Tan positions', text: 'Cap Gun Nests, bunkers and towers cover every Tan Command Post, and mines lie in front of some.', answer: 'Thumpers and Marble Mortars reach further than anything that stands still. Send Sweepers first.' },
  { title: 'Tan heroes', text: 'Sergeant Rust, Corporal Burr and Lieutenant Flash. They recover when nobody shoots at them.', answer: 'Aim everything at one of them until it is over.' },
  { title: 'Blue and Red', text: 'Two more armies from the same moulds, met only in the Million Battle. Blue likes helicopters and mortars, Red comes on foot and in numbers.', answer: 'Spring Half-Tracks against Blue, Rattlers and Lobbers against Red. Shots show through the fog: the map tells you where two of them are busy with each other.' },
];

export const FIELD_GUIDE: { ant: AntUnitType; answer: string }[] = [
  { ant: 'antWorker', answer: 'Every crumb it carries home pays for a raid. Swat it.' },
  { ant: 'antScout', answer: 'Stop it before it gets home and no raid follows.' },
  { ant: 'antSoldier', answer: 'Troopers in a group, a Cap Gun Nest, or Sprayers up close.' },
  { ant: 'antSpitter', answer: 'Stay in cover, or reach it fast. Lobbers outrange it. One with a blue sac aims at helicopters: leave while it rears up.' },
  { ant: 'antMajor', answer: 'Rifles hardly scratch it. Bring Lobbers, a Zapper or a tank.' },
  { ant: 'antTunneler', answer: 'Heaving soil gives it away. Fire at the Tunnel Exit or send a Toy Dozer to close it.' },
  { ant: 'antGuard', answer: 'Come from the side or from behind, or lob foam over its head plate.' },
  { ant: 'antWinged', answer: 'Escort haulers with a Spring Half-Track and keep a Sky Zapper at home.' },
  { ant: 'antQueen', answer: 'Take the ground at her door and she loses her grip on the nest.' },
  { ant: 'antHollow', answer: 'Never fight it in the dark with rifles alone.' },
];

export const DIFFICULTIES: { id: Difficulty; name: string; text: string }[] = [
  { id: 'easy', name: 'Easy', text: 'Enemies are weaker and hit softer. For learning the ropes or enjoying the view.' },
  { id: 'normal', name: 'Normal', text: 'The campaign as designed. Attacks need an answer, not perfection.' },
  { id: 'hard', name: 'Hard', text: 'Tougher enemies that hit harder. For players who already scout, split and focus fire.' },
];

export const COMMANDERS: { id: CommanderLevel; name: string; text: string }[] = [
  { id: 'easy', name: 'Easy', text: 'Builds slowly and attacks late.' },
  { id: 'normal', name: 'Normal', text: 'Scouts, and sends what beats your army.' },
  { id: 'hard', name: 'Hard', text: 'Wastes nothing. Strikes in two places.' },
];

/** What a mission lets the player use for the first time, compared with earlier ones of the same campaign. */
export function firstSeen(mission: MissionDef, all: readonly MissionDef[]): string[] {
  const campaign = campaignOf(mission.id);
  const before = all.filter((m) => m.id < mission.id && campaignOf(m.id) === campaign);
  const buildings = mission.rules.buildings.filter((b: PlayerBuildingType) => !before.some((m) => m.rules.buildings.includes(b)));
  const units = mission.rules.units.filter((u: PlayerUnitType) => u !== 'worker' && !before.some((m) => m.rules.units.includes(u)));
  const upgrades = UPGRADES.filter((id) => mission.rules.upgrades?.includes(id) && !before.some((m) => m.rules.upgrades?.includes(id)));
  const support = SUPPORTS.filter((id) => mission.rules.support?.includes(id) && !before.some((m) => m.rules.support?.includes(id)));
  return [...buildings.map((b) => BUILDING_DEFS[b].name), ...units.map((u) => UNIT_DEFS[u].name), ...upgrades.map((id) => UPGRADE_DEFS[id].name), ...support.map((id) => SUPPORT_DEFS[id].name)];
}

/** The same after a lost battle. */
export function battleTips(r: { buildingsLost: number; unitsLost: number; unitsTrained: number; time: number }, rival: { unitsTrained: number }): string {
  if (r.time < 480) return 'The first attack comes early. Put the first plastic into a Barracks, not into a third Depot, and keep the squad at home until a Cap Gun Nest stands.';
  if (r.unitsTrained < rival.unitsTrained * 0.75) return `They trained ${rival.unitsTrained} units, you trained ${r.unitsTrained}. More Haulers, a second Depot and a held supply point keep the Barracks busy.`;
  if (r.unitsLost > 25) return 'Look at what they bring before you answer: Corkers for tanks, Rattlers and Thumpers for a crowd, Longshots for single soldiers. Mixed groups lose less than one big one.';
  return 'Hold two supply points for a few minutes and the plastic wins the battle for you. Strike right after an attack of theirs has failed.';
}

/** And after the Million Battle, where money was never the trouble. */
export function millionTips(r: { unitsLost: number; unitsTrained: number; time: number }, unitCap: number): string {
  if (r.time < 600) return 'The first attacks come early: Tan from the north, Blue from the east. Two Cap Gun Nests and a Snap-Lid Bunker at each way in come first, the grand plans after that.';
  if (r.unitsTrained < unitCap / 2) return `You trained ${r.unitsTrained} units, and there is room for ${unitCap} at a time. Three Barracks and two Workshops with full queues spend a million much better than one of each.`;
  if (r.unitsLost > r.unitsTrained * 0.8) return 'Replace what falls before you march again, and upgrade the Barracks and Workshops: the plastic is there. Go for one army at a time, best while another one keeps it busy.';
  return 'Do not wait too long. Every army that is out is one gate less to guard, so take Tan or Blue while they are busy with each other.';
}

/** Advice on the defeat screen, chosen by what went wrong. */
export function defeatTips(mission: MissionDef, lost: { buildingsLost: number; unitsLost: number; unitsTrained: number; time: number }): string {
  const { rules, briefing } = mission;
  const has = (b: PlayerBuildingType) => rules.buildings.includes(b);
  if (mission.tan && lost.buildingsLost > 0 && rules.units.includes('rocketeer')) return 'Tan attacks bring tanks before long. Two or three Corkers behind the Troopers, and a Cap Gun Nest at the way in, stop the first one. Then take a supply point while they regroup.';
  if (mission.start.mines?.length && !has('hq')) return 'Slow is fast here. Send whoever can see mines first, let Dash and the Longshots shoot from far away, and keep the rest behind them until the way is clean.';
  if (rules.eerie && has('lightpost') && !mission.tan) return 'Whatever falls outside the light gets up again. Put a Light Post where you mean to fight, keep Sprayers in the first row, and never march into the dark with rifles alone.';
  if (lost.buildingsLost > 0 && rules.upgrades?.includes('skyZapper')) return 'Fit a Zapper as a Sky Zapper before the big flight arrives, and keep a Spring Half-Track with the haulers.';
  if (lost.buildingsLost > 0 && has('bunker')) return 'Close the narrow way in with a Snap-Lid Bunker, let a Lookout Tower see for it, and keep a Hauler or a Patch-Up Buggy behind to repair.';
  if (lost.buildingsLost > 0 && has('gunnest')) return 'A Cap Gun Nest beside the way in, with a Hauler behind it to repair, holds longer than the same plastic spent on Troopers.';
  if (lost.buildingsLost > 0) return 'Meet the attackers before they reach the base. Keep the squad together at the way in, and pull it back as soon as an alert comes up.';
  if (rules.units.length > 1 && lost.unitsTrained < 5) return 'Keep the Barracks busy from the first minute. A queue of five costs nothing extra and marches out as one squad.';
  if (lost.unitsLost > 12) return 'Gather the squad before you fight and advance with F. Soldiers who arrive one at a time are lost one at a time.';
  return briefing.advice[0] ?? `Remember: ${listing(briefing.orders)}`;
}
