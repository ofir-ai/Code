import type { MissionDef } from '../../shared/mission';
import { at, prop, props, strew } from './kit';

/**
 * The part of the lawn nobody mows. Grass hides everything; narrow trails link
 * five landmarks, and three of them shelter missing Haulers.
 */
export const mission07: MissionDef = {
  id: 7,
  title: 'Tall Grass',
  focus: 'Scouting',
  briefing: {
    situation:
      'Eight Haulers went into the tall grass for clover and did not come back. Their last calls came from three different places, all of them described as "green".',
    orders: [
      'Train two Skaters.',
      'Search the landmarks and find all eight missing Haulers.',
      'Bring at least four of them back to camp.',
      'Defend the camp.',
    ],
    advice: [
      'Skaters see much further than Troopers. Spot the Haulers from a distance, then send the squad.',
      'Lost Haulers join whoever reaches them first. Clear the ants around them before you walk up.',
      'Not every landmark has Haulers. One of the empty ones has a wrecked toy truck, which is almost as good.',
      'Scrap Haulers carry three loads at once. Build a Depot next to a far pile, and never send them out alone.',
    ],
  },
  debrief:
    'All accounted for. The Haulers report that the clover was excellent and the ants were not. New rule: nobody goes into the grass without a flag.',
  map: {
    width: 98,
    height: 82,
    seed: 77,
    base: 'tallgrass',
    backdrop: 'hedge',
    patches: [
      { surface: 'lawn', shape: 'circle', x: 48, y: 67, r: 13, rough: 1.6 },
      // Trails
      { surface: 'dirt', shape: 'path', points: [at(48, 58), at(46, 48), at(50, 38), at(48, 28)], width: 3.4 },
      { surface: 'dirt', shape: 'path', points: [at(46, 48), at(32, 46), at(20, 52), at(11, 50)], width: 3 },
      { surface: 'dirt', shape: 'path', points: [at(50, 38), at(66, 42), at(78, 50), at(86, 52)], width: 3 },
      { surface: 'dirt', shape: 'path', points: [at(48, 28), at(34, 24), at(26, 16), at(18, 17)], width: 3 },
      { surface: 'dirt', shape: 'path', points: [at(48, 28), at(62, 22), at(72, 14), at(82, 16)], width: 3 },
      { surface: 'dirt', shape: 'path', points: [at(20, 52), at(14, 36), at(16, 22)], width: 2.6 },
      { surface: 'dirt', shape: 'path', points: [at(80, 48), at(86, 34), at(83, 20)], width: 2.6 },
      // Clearings around the landmarks
      { surface: 'lawn', shape: 'circle', x: 16, y: 16, r: 6.5, rough: 1.2 },
      { surface: 'lawn', shape: 'circle', x: 83, y: 16, r: 6.5, rough: 1.2 },
      { surface: 'lawn', shape: 'circle', x: 10, y: 50, r: 6, rough: 1.2 },
      { surface: 'lawn', shape: 'circle', x: 88, y: 53, r: 6.5, rough: 1.2 },
      { surface: 'lawn', shape: 'circle', x: 48, y: 25, r: 7, rough: 1.2 },
      { surface: 'mud', shape: 'circle', x: 66, y: 32, r: 4, rough: 1 },
      { surface: 'moss', shape: 'circle', x: 32, y: 35, r: 4.5, rough: 1 },
    ],
    hills: [
      { x: 48, y: 67, r: 16, height: 0.6, plateau: 0.6 },
      { x: 32, y: 35, r: 7, height: 1.1 },
      { x: 70, y: 62, r: 9, height: 0.9 },
      { x: 83, y: 15, r: 9, height: 0.8 },
    ],
    hoses: [],
    props: [
      prop('boot', 13, 13, { rot: 0.4 }),
      prop('gnome', 86, 13, { variant: 1 }),
      prop('stump', 6.5, 53),
      prop('ball', 91, 55, { variant: 2 }),
      prop('wateringCan', 48, 20.5, { rot: 0.1 }),
      ...props('mushroom', [[31, 33], [34, 37], [33.5, 33.5]]),
      ...props('rock', [[25, 42], [58, 30], [74, 36], [38, 14], [60, 12]]),
      ...props('pebble', [[41, 44], [55, 43], [20, 28], [79, 30], [28, 62], [66, 70]]),
      ...props('pinecone', [[36, 56], [62, 54], [24, 70], [76, 72]]),
      prop('appleCore', 44, 30), prop('log', 80, 57, { rot: 1.1, w: 6 }), prop('stick', 15, 44, { rot: 0.5 }),
      ...strew(['grassTuft'], 71, 2, 2, 94, 54, 90),
      ...strew(['grassTuft', 'daisy', 'clover'], 72, 2, 56, 94, 24, 44),
    ],
  },
  rules: { buildings: ['depot', 'barracks', 'barricade', 'gunnest'], units: ['worker', 'trooper', 'scout', 'medic', 'lobber', 'scrapHauler'], upgrades: ['locker'], unitCap: 40, lighting: 'overcast' },
  start: {
    plastic: 240,
    power: 0,
    camera: at(48, 66),
    units: [
      { unit: 'worker', x: 50, y: 72, count: 3 },
      { unit: 'trooper', x: 47, y: 61, count: 6, tag: 'squad' },
      { unit: 'medic', x: 51, y: 61.5, tag: 'squad' },
      // The missing Haulers, at three of the five landmarks.
      { unit: 'worker', x: 17, y: 11, count: 3, stranded: true, tag: 'lost' },
      { unit: 'worker', x: 89, y: 17, count: 3, stranded: true, tag: 'lost' },
      { unit: 'worker', x: 6, y: 47.5, count: 2, stranded: true, tag: 'lost' },
      // Watchers at the landmarks; the two empty ones are the busiest.
      { unit: 'antSoldier', x: 18, y: 19, count: 5, guard: { radius: 6 } },
      { unit: 'antSoldier', x: 80, y: 18, count: 5, guard: { radius: 6 } },
      { unit: 'antSpitter', x: 79, y: 14, count: 2, guard: { radius: 6 } },
      { unit: 'antSoldier', x: 12, y: 50, count: 4, guard: { radius: 6 } },
      { unit: 'antSoldier', x: 87, y: 50, count: 7, guard: { radius: 7 } },
      { unit: 'antSoldier', x: 47, y: 26, count: 6, guard: { radius: 7 } },
      { unit: 'antSpitter', x: 51, y: 24, count: 2, guard: { radius: 7 } },
      // Patrols on the trails.
      { unit: 'antSoldier', x: 34, y: 45, count: 2, patrol: [at(42, 47), at(22, 50)] },
      { unit: 'antSoldier', x: 66, y: 42, count: 2, patrol: [at(56, 40), at(78, 49)] },
      { unit: 'antScout', x: 30, y: 21, count: 2, patrol: [at(22, 17), at(44, 28)] },
    ],
    buildings: [
      { building: 'hq', tx: 46, ty: 66 },
      { building: 'barracks', tx: 39, ty: 64 },
      { building: 'burrow', tx: 57, ty: 4, tag: 'burrow' },
    ],
    nodes: [
      { node: 'toyTruck', x: 55.5, y: 67, amount: 1800 },
      { node: 'toyRobot', x: 48, y: 76, amount: 1500 },
      { node: 'toyTruck', x: 42.5, y: 25, amount: 1200 },
      { node: 'crumbs', x: 60, y: 14, amount: 240 },
      { node: 'crumbs', x: 44, y: 11, amount: 200 },
    ],
  },
  zones: [
    { id: 'camp', label: 'Camp', x: 48, y: 66, radius: 9 },
    { id: 'boot', label: 'Old boot', x: 16, y: 16, radius: 6 },
    { id: 'gnome', label: 'Gnome', x: 84, y: 16, radius: 6 },
    { id: 'stump', label: 'Tree stump', x: 9, y: 50, radius: 5 },
    { id: 'ball', label: 'Lost ball', x: 88, y: 53, radius: 6 },
    { id: 'can', label: 'Watering can', x: 48, y: 25, radius: 6 },
  ],
  ants: {
    foragersPerNest: 2,
    scoutInterval: 90,
    scoutRoutes: [[at(58, 9), at(48, 28), at(50, 38), at(46, 48), at(48, 57)]],
    garrison: { antSoldier: 2 },
    raids: { firstAt: 170, interval: 90, size: 3, growth: 0.9, maxSize: 11, mix: ['antSoldier', 'antSoldier', 'antSpitter'] },
    waves: [
      { id: 'angry', label: 'Angry patrol', warning: 20, major: true, from: at(58, 9), units: { antSoldier: 9, antSpitter: 3 }, via: [at(48, 32), at(47, 46)], target: 'hq' },
    ],
  },
  objectives: [
    { id: 'scouts', kind: 'train', unit: 'scout', count: 2, text: 'Train two Skaters', hint: 'Select the Barracks and press E.' },
    { id: 'find', kind: 'rescue', tag: 'lost', count: 8, text: 'Find the eight missing Haulers', hint: 'Beat the ants at a landmark first. Then walk up to the Haulers and they join you.' },
    { id: 'home', kind: 'reach', zone: 'camp', tag: 'lost', count: 4, text: 'Bring four of them back to camp', hint: 'They are unarmed. Walk them home with the squad.' },
    { id: 'salvage', kind: 'collect', resource: 'plastic', amount: 450, zone: 'can', optional: true, text: 'Salvage 450 plastic at the watering can', hint: 'Clear the ants, build a Depot beside the wrecked truck and send a Scrap Hauler with an escort.' },
    { id: 'camp', kind: 'defeatWaves', waves: ['angry'], text: 'Defend the camp against the big patrol', after: ['find'], hint: 'They come down the trail from the watering can.' },
  ],
  fail: [
    { kind: 'noHq', reason: 'The camp was overrun while everyone was looking at grass.' },
    { kind: 'tagLost', tag: 'lost', minAlive: 4, reason: 'Too many of the lost Haulers did not survive the walk home.' },
  ],
  triggers: [
    { id: 'hello', when: { kind: 'time', at: 2 }, do: [{ kind: 'message', speaker: 'command', text: 'Eight Haulers missing, and all I have is a map with a lot of green on it. Find them. Start with some fast eyes.' }] },
    { id: 'skaters', when: { kind: 'objective', id: 'scouts', delay: 1 }, do: [{ kind: 'message', speaker: 'scout', text: 'Skaters rolling. We spot them from the trail, the squad picks them up. If we roll in with ants around, the Haulers get bitten first.' }] },
    { id: 'can', when: { kind: 'zoneEntered', zone: 'can' }, do: [{ kind: 'message', speaker: 'scout', text: 'Watering can: no Haulers, plenty of ants, and one wrecked toy truck full of plastic. Too far to carry it home by hand.' }] },
    { id: 'salvaged', when: { kind: 'objective', id: 'salvage', delay: 1 }, do: [{ kind: 'message', speaker: 'engineer', text: 'That Scrap Hauler moved more plastic than my whole crew before lunch. Do not tell my crew.', tone: 'success' }] },
    { id: 'ball', when: { kind: 'zoneEntered', zone: 'ball' }, do: [{ kind: 'message', speaker: 'scout', text: 'Found a ball. Did not find any Haulers. The ants here seem to like the ball.' }] },
    { id: 'first', when: { kind: 'rescued', tag: 'lost' }, do: [{ kind: 'message', speaker: 'engineer', text: 'Those are mine! Tell them they are in trouble, and give them a biscuit. Then walk them home, they have nothing to shoot with.', tone: 'success' }] },
    {
      id: 'all-found', when: { kind: 'objective', id: 'find', delay: 2 },
      do: [
        { kind: 'startWave', wave: 'angry' },
        { kind: 'ping', x: 58, y: 10, tone: 'warning' },
        { kind: 'message', speaker: 'scout', text: 'That is all eight. It also woke up the neighbourhood: a big patrol is heading for our camp.', tone: 'warning' },
      ],
    },
  ],
  tips: [
    { id: 'skater', text: 'Skaters see furthest of all. Train them with E at the Barracks.', keys: ['E'], until: { kind: 'objective', id: 'scouts' } },
    { id: 'scrap', text: 'The Command Post now assembles Scrap Haulers: select it and press E.', keys: ['E'], when: { kind: 'time', at: 75 }, until: { kind: 'seconds', seconds: 14 } },
    { id: 'minimap', text: 'Right-click the minimap to send units to a far place directly.', keys: ['Right Click'], when: { kind: 'objective', id: 'scouts' }, until: { kind: 'seconds', seconds: 14 } },
    { id: 'hold', text: 'Press H to hold position in the grass. Hidden soldiers fire first.', keys: ['H'], when: { kind: 'objective', id: 'scouts', delay: 20 }, until: { kind: 'seconds', seconds: 14 } },
  ],
  parTime: 600,
};
