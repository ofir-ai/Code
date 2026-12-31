import './screens.css';
import './phone.css';
import { fieldOf } from '../campaign/battles';
import { carefulLimit, medalsFor } from '../campaign/progress';
import { CAMPAIGNS, campaignInfo, campaignOf, lastMission, missionNumber, type CampaignId, type CampaignInfo } from '../shared/campaign';
import { ARMIES, BUILDING_DEFS, UNIT_DEFS, amount, isAntBuilding } from '../shared/catalog';
import { canFillScreen, device } from '../shared/device';
import type { MissionDef, ObjectiveView } from '../shared/mission';
import type { Settings } from '../shared/save';
import { say } from '../shared/touch-text';
import { RIVALS, isRival, type UnitType } from '../shared/types';
import type { Lobby } from '../shared/play';
import type { CreateScreens, MissionResult, Screens } from '../shared/ui';
import { battleForm, legend } from './battle';
import { BASICS, CONTROLS, DIFFICULTIES, FIELD_GUIDE, GESTURES, TAN_GUIDE, battleTips, buildKeys, defeatTips, firstSeen, kitGuide, millionTips, trainKeys, type ControlRow } from './content';
import { drawDiagram } from './diagram';
import { button, formatTime, h } from './dom';
import { moveFocus } from './focus';
import { gameList, playTitle } from './games';
import { invitation, nameField, offlineHelp, openGames } from './lobby';
import { battleArt, medalPips, millionArt, partArt } from './parts';
import { buildSprue } from './sprue';

type ScreenName =
  | 'main-menu'
  | 'mission-select'
  | 'briefing'
  | 'pause'
  | 'victory'
  | 'defeat'
  | 'campaign-complete'
  | 'settings'
  | 'how-to-play'
  | 'battle'
  | 'lobby'
  | 'games'
  | 'loading'
  | 'notice';

/** Every menu, printed on the kit's instruction sheet. Plain DOM, no framework. */
export const createScreens: CreateScreens = (host, missions, { progress, battles, saves }, handlers) => {
  let current: HTMLElement | null = null;
  /** What Esc does on the current screen. */
  let escape: (() => void) | null = null;
  let onResize: (() => void) | null = null;

  const mission = (id: number) => missions.find((m) => m.id === id);
  const missionsOf = (c: CampaignInfo) => missions.filter((m) => campaignOf(m.id) === c);
  const records = (c: CampaignInfo) => missionsOf(c).flatMap((m) => progress.data.missions[m.id] ?? []);
  const hasProgress = (c?: CampaignInfo) => (c ? [c] : CAMPAIGNS).some((x) => progress.unlockedIn(x.id) > x.first || records(x).some((r) => r.attempts > 0));
  const medalsOf = (c: CampaignInfo) => records(c).reduce((n, r) => n + r.medals, 0);
  const wins = (c: CampaignInfo) => records(c).filter((r) => r.completed).length;

  function show(name: ScreenName, layout: string, content: (Node | null)[], options: { onEscape?: () => void; focus?: string; label: string }): HTMLElement {
    hide();
    const sheet = h('section', { class: `sheet ${layout}`, role: 'dialog', 'aria-label': options.label, tabindex: -1 }, content);
    current = h('div', { class: `screen screen-${name}`, 'data-screen': name }, sheet);
    escape = options.onEscape ?? null;
    host.append(current);
    const first = current.querySelector<HTMLElement>(options.focus ?? '.btn-primary') ?? current.querySelector<HTMLElement>('button');
    // Fingers need no marked button to start from.
    (device.touch ? sheet : first)?.focus({ preventScroll: true });
    return current;
  }

  function hide(): void {
    current?.remove();
    current = null;
    escape = null;
    onResize = null;
  }

  addEventListener('keydown', (e) => {
    if (!current || e.repeat && e.key === 'Escape') return;
    if (e.key === 'Escape' && escape) {
      e.preventDefault();
      escape();
    } else if (e.key.startsWith('Arrow') && moveFocus(current, e.key, e.target)) {
      e.preventDefault();
    }
  });
  addEventListener('resize', () => onResize?.());

  // --- Main menu -----------------------------------------------------------

  function mainMenu(): void {
    // Go on where the player was; after the last mission, with the other campaign.
    const last = campaignInfo(progress.data.campaign);
    const campaign = progress.isComplete(last.id) ? (CAMPAIGNS.find((c) => !progress.isComplete(c.id)) ?? last) : last;
    const next = mission(progress.unlockedIn(campaign.id))!;
    const done = progress.isComplete(campaign.id);
    const menu = h('nav.menu-list');
    const label = `${campaign.name}, mission ${missionNumber(next.id)}: ${next.title}`;
    if (done) {
      menu.append(button('campaign-complete', 'Finished kit', () => campaignComplete(campaign.id), 'primary', `${campaign.name}: ${medalsOf(campaign)} of ${campaign.count * 3} medals`));
    } else if (hasProgress(campaign)) {
      menu.append(button('continue', 'Continue', () => handlers.openMission(next.id), 'primary', label));
    } else {
      menu.append(button('new-campaign', 'New campaign', () => handlers.openMission(next.id), 'primary', label));
    }
    menu.append(
      button('million', 'Million Battle', () => handlers.openMillion(), 'secondary', 'Three armies against you, a million to spend'),
      h('div.menu-grid', null,
        button('mission-select', 'Mission select', () => missionSelect()),
        button('battle', 'Battle', battleSetup),
        button('two-players', 'Two players', () => handlers.openLobby()),
        button('load-game', 'Load game', () => loadScreen(mainMenu)),
        button('how-to-play', 'How to play', () => howToPlay(mainMenu)),
        button('settings', 'Settings', () => settingsScreen(mainMenu))),
    );
    if (hasProgress()) menu.append(button('reset-progress', 'Reset progress', confirmReset, 'quiet'));

    show(
      'main-menu',
      'sheet-menu',
      [
        h('header.title-block', null, h('h1.game-title', null, h('span', null, 'Backyard'), h('span', null, 'Front')), h('p.tagline', null, 'Two campaigns, thirty-seven missions. Some assembly required.'), h('p.turn-hint', null, 'Turn the phone sideways to see more of the yard.')),
        menu,
        h('footer.menu-foot', null, partArt(next.id, done), h('p', null, h('strong', null, `${wins(campaign)} of ${campaign.count}`), ' missions won', h('br'), h('strong', null, medalsOf(campaign)), ' medals earned')),
      ],
      { label: 'Main menu' },
    );
  }

  function confirmReset(): void {
    show(
      'main-menu',
      'sheet-small',
      [
        h('h2', null, 'Reset progress?'),
        h('p', null, `Both campaigns start again from their first mission, and all medals, best times and saved missions are deleted. Battles and your settings stay as they are. This cannot be undone.`),
        h('div.actions', null,
          button('confirm-reset', 'Reset progress', () => {
            progress.reset();
            for (const s of saves.list()) if (s.play.kind === 'campaign') saves.remove(s.id);
            mainMenu();
          }, 'primary'),
          button('back', 'Keep my progress', mainMenu)),
      ],
      { label: 'Reset progress', onEscape: mainMenu, focus: '[data-action="back"]' },
    );
  }

  // --- Mission select ------------------------------------------------------

  function missionSelect(campaign: CampaignInfo = campaignInfo(progress.data.campaign)): void {
    const info = h('aside.part-info', { 'aria-live': 'polite' });
    const describe = (id: number) => {
      const m = mission(id);
      if (!m) return;
      const r = progress.data.missions[id];
      const open = progress.isUnlocked(id);
      info.replaceChildren(
        h('p.part-number', null, `Mission ${missionNumber(id)}`),
        h('h3', null, m.title),
        h('p.part-focus', null, m.focus),
        ...(open
          ? [
              h('p', null, m.briefing.situation),
              h('dl.facts', null,
                h('div', null, h('dt', null, 'Best time'), h('dd', null, r?.bestTime ? formatTime(r.bestTime) : 'Not won yet')),
                h('div', null, h('dt', null, 'Medals'), h('dd', null, medalPips(r?.medals ?? 0))),
                h('div', null, h('dt', null, 'Attempts'), h('dd', null, r?.attempts ?? 0))),
              h('p.fine', null, medalRule(m)),
            ]
          : [h('p', null, `Still on the frame. Win mission ${missionNumber(id) - 1} to clip this part out.`)]),
      );
    };
    const newest = progress.unlockedIn(campaign.id);
    const tab = (c: CampaignInfo) =>
      h('button', { type: 'button', role: 'tab', class: 'tab', 'data-campaign': c.id, 'aria-selected': String(c === campaign), onclick: () => {
        progress.choose(c.id);
        missionSelect(c);
      } }, c.name);
    show(
      'mission-select',
      'sheet-wide sheet-select',
      [
        h('header.sheet-head', null, h('h2', null, 'Mission select'), h('div.tabs', { role: 'tablist', 'aria-label': 'Campaign' }, CAMPAIGNS.map(tab)), h('p', null, `${campaign.text}. ${wins(campaign)} of ${campaign.count} parts assembled.`)),
        h('div.select-body', null, buildSprue(missionsOf(campaign), progress, { open: (id) => handlers.openMission(id), describe }), info),
        h('div.actions', null, button('back', 'Main menu', () => handlers.quitToMenu()), progress.isComplete(campaign.id) ? button('campaign-complete', 'Finished kit', () => campaignComplete(campaign.id)) : null),
      ],
      { label: 'Mission select', onEscape: () => handlers.quitToMenu(), focus: `[data-mission="${newest}"]` },
    );
    describe(newest);
  }

  const medalRule = (m: MissionDef) =>
    `Medals: one for winning, one for winning within ${formatTime(m.parTime)}, one for losing ${carefulLimit(m.id)} units or fewer.`;

  // --- Briefing ------------------------------------------------------------

  /** The sheet before a mission, and before the Million Battle, which belongs to no campaign. */
  function briefing(m: MissionDef): void {
    const canvas = h('canvas.plan', { role: 'img', 'aria-label': `Map of ${m.title}` });
    const frame = h('div.plan-frame', null, canvas);
    const campaign = campaignOf(m.id);
    const fresh = campaign ? firstSeen(m, missions) : ['Every structure', 'Every unit', 'Every upgrade', 'Every support call'];
    const difficulty = DIFFICULTIES.find((d) => d.id === progress.data.settings.difficulty)!;
    const best = m.mode ? battles.best(m.mode, difficulty.id) : null;
    const back = () => (campaign ? handlers.quitToMissions() : handlers.quitToMenu());
    const root = show(
      'briefing',
      'sheet-wide sheet-briefing',
      [
        h('header.sheet-head', null, h('h2', null, m.title), h('p', null, campaign ? `${campaign.name}, mission ${missionNumber(m.id)} of ${campaign.count}: ${m.focus}` : m.focus)),
        h('div.briefing-body', null,
          h('div.briefing-text', null,
            h('p.lead', null, m.briefing.situation),
            h('ol.steps', null, m.briefing.orders.map((o, i) => h('li', null, h('span.step-no', { 'aria-hidden': 'true' }, i + 1), h('span', null, o)))),
            h('div.advice', null, h('h3', null, 'Before you start'), h('ul', null, m.briefing.advice.map((a) => h('li', null, say(a)))))),
          h('div.briefing-map', null,
            frame,
            h('ul.legend', null,
              legend('start', 'Your squad'),
              m.start.buildings.some((b) => !isRival(b.faction ?? 'player') && !isAntBuilding(b.building)) ? legend('base', 'Friendly base') : null,
              legend('goal', 'Objective'),
              m.start.nodes.some((n) => n.node !== 'crumbs' && n.node !== 'batteryPack') ? legend('plastic', 'Plastic') : null,
              m.start.nodes.some((n) => n.node === 'batteryPack') ? legend('battery', 'Batteries') : null,
              RIVALS.filter((r) => m.start.buildings.some((b) => b.faction === r)).map((r) => legend(r, `${ARMIES[r].name} army`)),
              m.ants.waves.length ? legend('ants', 'Expected ants') : null))),
        h('div.parts-bag', null,
          bagSection('In the bag', startingForce(m)),
          fresh.length ? bagSection(campaign ? 'New in this mission' : 'Unlocked', fresh) : null,
          campaign
            ? h('p.fine', null, medalRule(m), ` Difficulty: ${difficulty.name}.`)
            : h('p.fine', null, `Difficulty: ${difficulty.name}. You can change it in Settings. `, best === null ? 'Not won on this level yet.' : `Your best win on this level: ${formatTime(best)}.`)),
        h('div.actions', null,
          campaign ? button('start-mission', 'Start mission', () => handlers.startMission(m.id), 'primary') : button('start-million', 'Start battle', () => handlers.startMillion(), 'primary'),
          button('back', campaign ? 'Mission select' : 'Main menu', back)),
      ],
      { label: `Briefing: ${m.title}`, onEscape: back },
    );
    const draw = () => {
      if (!root.isConnected) return;
      canvas.style.width = canvas.style.height = '0';
      drawDiagram(canvas, m, frame.clientWidth, frame.clientHeight);
    };
    onResize = draw;
    draw();
    withLabelFont(draw);
  }

  /** Map labels need the bundled font; draw once more if it was still loading. */
  function withLabelFont(draw: () => void): void {
    if (document.fonts && !document.fonts.check(`600 14px 'Barlow Condensed'`)) void document.fonts.load(`600 14px 'Barlow Condensed'`).then(draw);
  }

  const bagSection = (title: string, items: string[]) => h('div.bag', null, h('h3', null, title), h('ul', null, items.map((i) => h('li', null, i))));

  function startingForce(m: MissionDef): string[] {
    const counts = new Map<UnitType, number>();
    for (const u of m.start.units) {
      if (u.stranded || !['player', undefined].includes(u.faction) || UNIT_DEFS[u.unit].role === '' || u.unit.startsWith('ant')) continue;
      counts.set(u.unit, (counts.get(u.unit) ?? 0) + (u.count ?? 1));
    }
    const units = [...counts].map(([type, n]) => `${n} ${n === 1 ? UNIT_DEFS[type].name : UNIT_DEFS[type].plural}`);
    const buildings = m.start.buildings.filter((b) => (b.faction ?? 'player') === 'player' && !isAntBuilding(b.building)).map((b) => BUILDING_DEFS[b.building].name);
    const stock = [m.start.plastic ? `${amount(m.start.plastic)} plastic` : '', m.start.power ? `${amount(m.start.power)} power` : ''].filter(Boolean);
    return [...new Set(buildings), ...units, ...stock];
  }

  // --- Battle --------------------------------------------------------------

  function battleSetup(): void {
    const form = battleForm(battles, { commander: true });
    const back = () => handlers.quitToMenu();
    show(
      'battle',
      'sheet-wide sheet-battle',
      [
        h('header.sheet-head', null, h('h2', null, 'Battle'), h('p', null, 'You against the Tan army, on a floor of your choice')),
        form.node,
        h('div.actions', null, button('start-battle', 'Start battle', () => handlers.startBattle(form.setup()), 'primary'), button('back', 'Main menu', back)),
      ],
      { label: 'Battle', onEscape: back, focus: '[data-action="start-battle"]' },
    );
    onResize = form.draw;
    form.draw();
    withLabelFont(form.draw);
  }

  // --- Two players ---------------------------------------------------------

  function lobby(state: Lobby): void {
    const back = () => handlers.quitToMenu();
    const head = h('header.sheet-head', null, h('h2', null, 'Two players'), h('p', null, 'Over your own network'));
    const small = (content: (Node | null)[], actions: HTMLElement[], onEscape = back) => void show('lobby', 'sheet-small sheet-lobby', [head, ...content, h('div.actions', null, actions)], { label: 'Two players', onEscape });

    if (state.step === 'offline') return small([offlineHelp()], [button('back', 'Main menu', back, 'primary')]);
    if (state.step === 'connecting') return small([h('p', null, 'Looking for the server.')], [button('back', 'Main menu', back)]);
    if (state.step === 'lost') return small([h('p', null, 'The server of the game does not answer. Check that it is still running.')], [button('retry-lobby', 'Try again', () => handlers.openLobby(), 'primary'), button('back', 'Main menu', back)]);
    if (state.step === 'waiting') {
      return small(
        [h('p.lead', null, `Waiting for the other player on ${fieldOf(state.setup).name}.`), invitation(state.addresses), h('div.waiting', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'))],
        [button('withdraw', 'Stop waiting', () => handlers.withdraw())],
        () => handlers.withdraw(),
      );
    }
    const list = openGames(state.games, state.note, (id) => handlers.joinBattle(id));
    // Others come and go while somebody is still choosing: change only their list.
    const shown = current?.querySelector('.open-games');
    if (shown) return shown.replaceWith(list);
    // Beside the buttons there is room for it only on a large screen.
    const invite = invitation(state.addresses);
    const form = battleForm(battles, { commander: false, first: h('section', null, h('h3', null, 'Open battles'), list, nameField(battles), device.touch ? invite : null) });
    show(
      'lobby',
      'sheet-wide sheet-battle',
      [
        head,
        form.node,
        h('div.actions', null, button('host-battle', 'Open this battle', () => handlers.hostBattle(form.setup()), 'primary'), button('back', 'Main menu', back), device.touch ? null : invite),
      ],
      { label: 'Two players', onEscape: back, focus: '[data-action="host-battle"]' },
    );
    onResize = form.draw;
    form.draw();
    withLabelFont(form.draw);
  }

  let bannerNode: HTMLElement | null = null;
  function banner(text: string | null): void {
    if (text === null) {
      bannerNode?.remove();
      bannerNode = null;
    } else if (bannerNode) bannerNode.textContent = text;
    else host.append((bannerNode = h('p.banner', { role: 'status' }, text)));
  }

  // --- Saved games ---------------------------------------------------------

  function loadScreen(back: () => void): void {
    const list = gameList('load', saves, missions, { pick: (id) => handlers.loadGame(id!), changed: () => loadScreen(back) });
    show(
      'games',
      'sheet-games',
      [h('header.sheet-head', null, h('h2', null, 'Load game'), h('p', null, list.count ? 'Everything is where you left it' : '')), list.node, h('div.actions', null, button('back', 'Back', back))],
      { label: 'Load game', onEscape: back, focus: '.game-open' },
    );
  }

  function saveScreen(back: () => void): void {
    const pick = (over?: string) => {
      const saved = handlers.saveGame(over);
      if (saved) notice('Game saved', `${playTitle(saved.play, missions)}, after ${formatTime(saved.time)}. You find it under Load game.`, 'Back to the menu', back);
      else notice('Not saved', 'This browser has no room left for the game, or does not allow pages to keep anything. Delete an old saved game and try again.', 'Back', () => saveScreen(back));
    };
    const list = gameList('save', saves, missions, { pick, changed: () => saveScreen(back) });
    show(
      'games',
      'sheet-games',
      [h('header.sheet-head', null, h('h2', null, 'Save game'), h('p', null, 'Kept in this browser')), list.node, h('div.actions', null, button('back', 'Back', back))],
      { label: 'Save game', onEscape: back },
    );
  }

  function notice(title: string, text: string, label = 'Main menu', then: () => void = () => handlers.quitToMenu()): void {
    show('notice', 'sheet-small', [h('h2', null, title), h('p', null, text), h('div.actions', null, button('ok', label, then, 'primary'))], { label: title, onEscape: then });
  }

  /** Called on every frame while a saved game is played back. */
  function loading(title: string, progressed: number): void {
    const bar = current?.querySelector<HTMLElement>('.loading-bar');
    if (bar) {
      bar.style.setProperty('--done', String(progressed));
      bar.setAttribute('aria-valuenow', String(Math.round(progressed * 100)));
      return;
    }
    show(
      'loading',
      'sheet-small',
      [h('h2', null, 'Putting everything back'), h('p', null, title), h('div.loading-bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0 }), h('div.actions', null, button('back', 'Cancel', () => handlers.quitToMenu()))],
      { label: 'Loading', onEscape: () => handlers.quitToMenu() },
    );
  }

  // --- Pause ---------------------------------------------------------------

  const headline = (m: MissionDef) => (m.mode === 'million' ? m.title : m.mode ? `Battle: ${m.title}` : `Mission ${missionNumber(m.id)}: ${m.title}`);

  function pause(m: MissionDef, objectives: readonly ObjectiveView[]): void {
    const again = () => pause(m, objectives);
    if (m.mode === 'versus') {
      show(
        'pause',
        'sheet-pause',
        [
          h('header.sheet-head', null, h('h2', null, 'Menu'), h('p', null, headline(m))),
          h('div.pause-body', null,
            h('div.pause-actions', null,
              button('resume', 'Back to the battle', () => handlers.resume(), 'primary'),
              button('how-to-play', 'How to play', () => howToPlay(again)),
              button('settings', 'Settings', () => settingsScreen(again)),
              button('quit-menu', 'Give up and leave', () => handlers.quitToMenu())),
            h('div.pause-goals', null, h('p.lead', null, 'The battle goes on behind this sheet.'), h('h3', null, 'Objectives'), objectiveList(objectives))),
        ],
        { label: 'Menu', onEscape: () => handlers.resume() },
      );
      return;
    }
    show(
      'pause',
      'sheet-pause',
      [
        h('header.sheet-head', null, h('h2', null, 'Paused'), h('p', null, headline(m))),
        h('div.pause-body', null,
          h('div.pause-actions', null,
            button('resume', 'Resume', () => handlers.resume(), 'primary'),
            button('save-game', 'Save game', () => saveScreen(again)),
            button('load-game', 'Load game', () => loadScreen(again)),
            button('restart', m.mode ? 'Restart battle' : 'Restart mission', () => handlers.restart()),
            button('how-to-play', 'How to play', () => howToPlay(again)),
            button('settings', 'Settings', () => settingsScreen(again)),
            m.mode === 'million' ? null : m.mode ? button('quit-battles', 'Quit to battle setup', () => handlers.quitToBattles()) : button('quit-missions', 'Quit to mission select', () => handlers.quitToMissions()),
            button('quit-menu', 'Quit to main menu', () => handlers.quitToMenu())),
          h('div.pause-goals', null, h('h3', null, 'Objectives'), objectiveList(objectives))),
      ],
      { label: 'Paused', onEscape: () => handlers.resume() },
    );
  }

  function objectiveList(objectives: readonly ObjectiveView[]): HTMLElement {
    return h('ul.goals', null,
      objectives.filter((o) => o.status !== 'hidden').map((o) =>
        h('li', { class: `goal goal-${o.status}` },
          h('span.goal-box', { role: 'img', 'aria-label': o.status === 'complete' ? 'Complete' : o.status === 'failed' ? 'Failed' : 'Open' }),
          h('span', null, o.text, o.optional ? h('em', null, ' (optional)') : null, progressText(o)))));
  }

  function progressText(o: ObjectiveView): HTMLElement | null {
    if (!o.progress || o.status !== 'active' || (o.progress.unit === 'count' && o.progress.target === 1)) return null;
    const { current: n, target, unit } = o.progress;
    const text = unit === 'time' ? `${formatTime(n)} / ${formatTime(target)}` : `${Math.floor(n)} / ${target}${unit === 'count' ? '' : ` ${unit}`}`;
    if (unit === 'percent') return h('span.goal-progress', null, `${Math.floor(n)}%`);
    return h('span.goal-progress', null, text);
  }

  // --- Result --------------------------------------------------------------

  function result(r: MissionResult): void {
    if (r.mission.mode) battleResult(r);
    else if (r.outcome === 'victory') victory(r);
    else defeat(r);
  }

  /** How one of several armies ended: "Out at 12:31, by Red". */
  function fateOf({ out }: MissionResult['rivals'][number]): string {
    if (!out) return 'Still standing';
    return `Out at ${formatTime(out.time)}${out.by === 'player' ? ', by you' : out.by ? `, by ${ARMIES[out.by].name}` : ''}`;
  }

  function statsTable(r: MissionResult): HTMLElement {
    const row = (label: string, value: string | number) => h('div', null, h('dt', null, label), h('dd', null, value));
    const several = r.rivals.length > 1;
    const armies = several
      ? r.rivals.map((a) => row(`${ARMIES[a.army].name} army`, fateOf(a)))
      : r.rivals.flatMap((a) => [row(`${ARMIES[a.army].name} units beaten`, a.stats.unitsLost), row(`${ARMIES[a.army].name} structures destroyed`, a.stats.buildingsLost)]);
    return h('dl.facts', null,
      row('Time', formatTime(r.time)),
      armies,
      !armies.length || r.stats.antsKilled ? row('Ants beaten', r.stats.antsKilled) : null,
      row('Units trained', r.stats.unitsTrained),
      row('Units lost', r.stats.unitsLost),
      row('Structures built', r.stats.buildingsBuilt),
      row('Structures lost', r.stats.buildingsLost),
      several ? [row('Plastic left', amount(Math.floor(r.left.plastic))), row('Power left', amount(Math.floor(r.left.power)))] : null);
  }

  function battleResult(r: MissionResult): void {
    const m = r.mission;
    const won = r.outcome === 'victory';
    const million = m.mode === 'million';
    const played = { ...r.stats, time: r.time };
    show(
      won ? 'victory' : 'defeat',
      'sheet-result',
      [
        h(won ? 'header.sheet-head' : 'header.sheet-head.head-bad', null, h('h2', null, won ? 'Battle won' : 'Battle lost'), h('p', null, r.foe ? `${m.title}, against ${r.foe}` : `${m.title}. ${m.focus}`)),
        h('div.result-body', null,
          h(won ? 'div.result-part' : 'div.result-part.broken', null, million ? millionArt(won) : battleArt(won)),
          h('div.result-text', null,
            h('p.lead', null, won && million ? m.debrief : r.reason || m.debrief),
            won ? null : h('div.advice', null, h('h3', null, 'Next time'), h('p', null, say(million ? millionTips(played, m.rules.unitCap) : battleTips(played, r.rivals[0].stats)))),
            statsTable(r),
            r.newBest ? h('p.note', null, million ? 'New best time on this difficulty.' : 'New best time on this field against this commander.') : null)),
        h('div.actions', null,
          ...(r.foe
            ? [button('two-players', 'Another battle', () => handlers.openLobby(), 'primary')]
            : [
                button('replay', 'Fight again', () => handlers.restart(), 'primary'),
                million ? null : button('battle', 'Change the battle', () => handlers.quitToBattles()),
                million && !won && saves.list().some((s) => s.play.kind === 'million') ? button('load-game', 'Load game', () => loadScreen(() => battleResult(r))) : null,
              ]),
          button('quit-menu', 'Main menu', () => handlers.quitToMenu())),
      ],
      { label: won ? 'Battle won' : 'Battle lost' },
    );
  }

  /** Whether the game that just ended can be picked up at an earlier moment. */
  const hasSave = (m: MissionDef) => saves.list().some((s) => s.play.kind === 'campaign' && s.play.mission === m.id);

  function victory(r: MissionResult): void {
    const m = r.mission;
    const campaign = campaignOf(m.id)!;
    const next = m.id < lastMission(campaign) ? mission(m.id + 1) : undefined;
    const earned = medalsFor(m.id, { time: r.time, par: m.parTime, unitsLost: r.stats.unitsLost });
    const medal = (won: boolean, name: string, rule: string) =>
      h('li', { class: won ? 'medal on' : 'medal' }, h('span.pip', { role: 'img', 'aria-label': won ? 'Earned' : 'Not earned' }), h('span', null, h('strong', null, name), h('br'), rule));
    show(
      'victory',
      'sheet-result',
      [
        h('header.sheet-head', null, h('h2', null, 'Mission complete'), h('p', null, headline(m))),
        h('div.result-body', null,
          h('div.result-part', null,
            partArt(m.id, true),
            h('ul.medals', null,
              medal(earned.won, 'Assembled', 'Mission won'),
              medal(earned.swift, 'Swift', `Within ${formatTime(m.parTime)}`),
              medal(earned.careful, 'Careful', `${carefulLimit(m.id)} units lost or fewer`))),
          h('div.result-text', null,
            h('p.lead', null, m.debrief),
            statsTable(r),
            r.newBest ? h('p.note', null, 'New best time.') : null,
            r.unlocked && next ? h('p.unlock', null, partArt(next.id, false), h('span', null, h('strong', null, `Mission ${missionNumber(next.id)} unlocked: `), next.title)) : null)),
        h('div.actions', null,
          next
            ? button('next-mission', 'Next mission', () => handlers.openMission(next.id), 'primary', next.title)
            : button('next-mission', 'Finish the campaign', () => campaignComplete(campaign.id), 'primary'),
          button('replay', 'Replay', () => handlers.restart()),
          button('mission-select', 'Mission select', () => handlers.quitToMissions())),
      ],
      { label: 'Mission complete' },
    );
  }

  function defeat(r: MissionResult): void {
    const m = r.mission;
    show(
      'defeat',
      'sheet-result',
      [
        h('header.sheet-head.head-bad', null, h('h2', null, 'Mission failed'), h('p', null, headline(m))),
        h('div.result-body', null,
          h('div.result-part.broken', null, partArt(m.id, false)),
          h('div.result-text', null,
            h('p.lead', null, r.reason),
            h('div.advice', null, h('h3', null, 'Next time'), h('p', null, say(defeatTips(m, { ...r.stats, time: r.time })))),
            h('h3', null, 'Where you got to'),
            objectiveList(r.objectives),
            statsTable(r))),
        h('div.actions', null,
          button('retry', 'Retry mission', () => handlers.restart(), 'primary'),
          hasSave(m) ? button('load-game', 'Load game', () => loadScreen(() => defeat(r))) : null,
          button('mission-select', 'Mission select', () => handlers.quitToMissions())),
      ],
      { label: 'Mission failed' },
    );
  }

  // --- Campaign complete ---------------------------------------------------

  const ENDINGS: Record<CampaignId, { title: string; text: string }> = {
    tan: {
      title: 'The box is full again',
      text: 'Every part has found its place. The trucks are unpacked, the batteries are back, and the lid has a hole on the left side, with a view of the garden. Colonel Umber says there is a draught. Colonel Resin says that is the light. The ants came by and carried off the sawdust.',
    },
    ants: {
      title: 'The backyard is ours',
      text: 'Every part has found its place. The ants leave a crumb at the sandbox now and then. Green and tan share one box and one lid. Colonel Umber has the left half. Colonel Resin says it is the smaller half.',
    },
  };

  function campaignComplete(id: CampaignId = progress.data.campaign): void {
    const campaign = campaignInfo(id);
    const other = CAMPAIGNS.find((c) => !progress.isComplete(c.id));
    const time = records(campaign).reduce((n, r) => n + (r.bestTime ?? 0), 0);
    const attempts = records(campaign).reduce((n, r) => n + r.attempts, 0);
    const medals = medalsOf(campaign);
    const open = campaign.count * 3 - medals;
    const row = (label: string, value: string | number) => h('div', null, h('dt', null, label), h('dd', null, value));
    show(
      'campaign-complete',
      'sheet-wide sheet-complete',
      [
        h('header.sheet-head', null, h('h2', null, ENDINGS[id].title), h('p', null, `${campaign.name}: campaign complete`)),
        h('div.complete-body', null,
          h('ol.shelf', { style: `--shelf: ${Math.min(13, campaign.count)}` }, missionsOf(campaign).map((m) => h('li', null, partArt(m.id, true), h('span', null, m.title), medalPips(progress.data.missions[m.id]?.medals ?? 0)))),
          h('div.complete-text', null,
          h('div', null,
            h('p.lead', null, ENDINGS[id].text),
            h('p', null, open === 0
              ? 'Every medal earned. Colonel Resin has asked for a larger shelf.'
              : `Colonel Resin sends his thanks and a small reminder: ${open} ${open === 1 ? 'medal is' : 'medals are'} still in the box. Any mission can be replayed.`)),
          h('dl.facts', null,
            row('Missions won', `${wins(campaign)} of ${campaign.count}`),
            row('Medals', `${medals} of ${campaign.count * 3}`),
            row('Best times, added up', formatTime(time)),
            row('Attempts', attempts)))),
        h('div.actions', null,
          other ? button('next-campaign', other.name, () => handlers.openMission(progress.unlockedIn(other.id)), 'primary', other.text) : null,
          button('mission-select', 'Mission select', () => handlers.quitToMissions(), other ? undefined : 'primary'),
          button('quit-menu', 'Main menu', () => handlers.quitToMenu())),
      ],
      { label: 'Campaign complete', onEscape: () => handlers.quitToMenu() },
    );
  }

  // --- Settings ------------------------------------------------------------

  function settingsScreen(back: () => void): void {
    const s = () => progress.data.settings;
    const apply = (patch: Partial<Settings>) => {
      progress.updateSettings(patch);
      handlers.settingsChanged(s());
    };
    const row = (label: string, control: Node, note?: string) => h('div.setting', null, h('span.setting-label', null, label, note ? h('small', null, note) : null), control);
    const slider = (key: 'cameraSpeed' | 'masterVolume' | 'musicVolume' | 'voiceVolume' | 'effectVolume' | 'ambientVolume', label: string, min = 0, max = 1, step = 0.01) => {
      const format = (v: number) => `${Math.round(v * 100)}%`;
      const out = h('output', null, format(s()[key]));
      const input = h('input', {
        type: 'range', min, max, step, value: s()[key], 'aria-label': label,
        oninput: (e) => {
          const v = Number((e.target as HTMLInputElement).value);
          out.textContent = format(v);
          apply({ [key]: v });
        },
      });
      return row(label, h('span.slider', null, input, out));
    };
    const choice = <K extends 'quality' | 'healthBars' | 'edgeScroll' | 'fullscreen' | 'showTips' | 'muted'>(key: K, label: string, options: [Settings[K], string][], note?: string) => {
      const buttons = options.map(([value, text]) =>
        h('button', { type: 'button', class: 'seg', 'aria-pressed': String(s()[key] === value), onclick: () => {
          apply({ [key]: value } as Partial<Settings>);
          buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === value)));
        } }, text));
      return row(label, h('span.segments', { role: 'group', 'aria-label': label }, buttons), note);
    };
    const cards = DIFFICULTIES.map((d) =>
      h('button', { type: 'button', class: 'difficulty', 'data-difficulty': d.id, 'aria-pressed': String(s().difficulty === d.id), onclick: () => {
        apply({ difficulty: d.id });
        cards.forEach((c, i) => c.setAttribute('aria-pressed', String(DIFFICULTIES[i].id === d.id)));
      } }, h('strong', null, d.name), h('span', null, d.text)));

    show(
      'settings',
      'sheet-settings',
      [
        h('header.sheet-head', null, h('h2', null, 'Settings'), h('p', null, 'Saved as you change them')),
        h('div.settings-body', null,
          h('section.settings-difficulty', null, h('h3', null, 'Difficulty'), h('div.difficulties', { role: 'group', 'aria-label': 'Difficulty' }, cards), h('p.fine', null, 'Takes effect the next time a mission starts. Medals count the same on every level.')),
          h('section', null, ...(device.touch ? [] : [h('h3', null, 'Camera'), slider('cameraSpeed', 'Camera speed', 0.5, 2, 0.1), choice('edgeScroll', 'Move at screen edge', [[true, 'On'], [false, 'Off']])]),
            h('h3', null, 'Display'),
            choice('healthBars', 'Health bars', [['damaged', 'Hurt or selected'], ['always', 'Always']]),
            choice('showTips', 'Tutorial tips', [[true, 'On'], [false, 'Off']]),
            choice('quality', 'Graphics', [['high', 'High'], ['low', 'Low']], device.touch ? 'High adds shadows and grass, and uses more battery.' : 'Choose Low if the picture stutters.'),
            canFillScreen() ? choice('fullscreen', 'Full screen while playing', [[true, 'On'], [false, 'Off']]) : null),
          h('section', null, h('h3', null, 'Audio'),
            choice('muted', 'Sound', [[false, 'On'], [true, 'Off']]),
            slider('masterVolume', 'Master volume'),
            slider('musicVolume', 'Music'),
            slider('voiceVolume', 'Voices'),
            slider('effectVolume', 'Sound effects'),
            slider('ambientVolume', 'Ambience'))),
        h('div.actions', null, button('back', 'Back', back, 'primary')),
      ],
      { label: 'Settings', onEscape: back },
    );
  }

  // --- How to play ---------------------------------------------------------

  function howToPlay(back: () => void, tab: 'basics' | 'controls' | 'kit' | 'ants' = 'basics'): void {
    const keys = (row: ControlRow) =>
      h('li', null,
        h('span.keys', null, row[0].map((k) => (k === '|' ? h('i', null, 'or') : h('kbd', null, k)))),
        h('span', null, row[1]));
    const panel = {
      basics: () => h('ol.basics', null, BASICS.map((b, i) => h('li', null, h('span.step-no', { 'aria-hidden': 'true' }, i + 1), h('div', null, h('h3', null, b.title), h('p', null, say(b.text)))))),
      controls: () => {
        if (device.touch) return h('div.controls.gestures', null, GESTURES.map((g) => h('section', null, h('h3', null, g.title), h('ul.keylist', null, g.rows.map(keys)))));
        const [camera, selecting, orders] = CONTROLS.map((c) => [h('h3', null, c.title), h('ul.keylist', null, c.rows.map(keys))]);
        const building = [h('h3', null, 'Building: B, then'), h('ul.keylist.two', null, buildKeys().map(keys))];
        const training = [h('h3', null, 'Training and upgrades'), ...trainKeys().map((t) => h('div.train', null, h('span', null, t.at), h('ul.keylist.inline', null, t.rows.map(keys))))];
        return h('div.controls', null, h('section', null, camera, building), h('section', null, selecting, training), h('section', null, orders));
      },
      kit: () =>
        h('div.kit', null, kitGuide().map((g) => h('section', null, h('h3', null, g.title), h('ul', null, g.entries.map((e) =>
          h('li', null, h('h4', null, e.name), h('p.kit-role', null, `${e.role} · ${[e.cost.plastic && `${e.cost.plastic} plastic`, e.cost.power && `${e.cost.power} power`].filter(Boolean).join(', ')}`), h('p', null, e.text))))))),
      ants: () => h('div', null,
        h('h3.guide-head', null, 'The Tan army'),
        h('ul.guide', null, TAN_GUIDE.map((g) => h('li.tan', null, h('h3', null, g.title), h('p', null, g.text), h('p.answer', null, g.answer)))),
        h('h3.guide-head', null, 'The colony'),
        h('ul.guide', null, FIELD_GUIDE.map((g) => h('li', null, h('h3', null, UNIT_DEFS[g.ant].name), h('p', null, UNIT_DEFS[g.ant].description), h('p.answer', null, g.answer))))),
    }[tab]();
    const tabButton = (id: typeof tab, label: string) =>
      h('button', { type: 'button', role: 'tab', class: 'tab', 'data-tab': id, 'aria-selected': String(id === tab), onclick: () => howToPlay(back, id) }, label);
    const body = h('div.howto-body', null, panel);
    /** The last lines fade while there is more below them. */
    const fade = () => body.classList.toggle('more', body.scrollTop + body.clientHeight < body.scrollHeight - 6);
    body.addEventListener('scroll', fade, { passive: true });
    show(
      'how-to-play',
      'sheet-wide sheet-howto',
      [
        h('header.sheet-head', null, h('h2', null, 'How to play'), h('div.tabs', { role: 'tablist' }, tabButton('basics', 'Basics'), tabButton('controls', 'Controls'), tabButton('kit', 'Know your kit'), tabButton('ants', 'Know your enemies'))),
        body,
        h('div.actions', null, button('back', 'Back', back, 'primary'), h('p.more-below', { 'aria-hidden': 'true' }, 'More below: scroll')),
      ],
      { label: 'How to play', onEscape: back, focus: `[data-tab="${tab}"]` },
    );
    onResize = fade;
    fade();
  }

  const api: Screens = {
    get visible() {
      return current !== null;
    },
    showMainMenu: mainMenu,
    showMissionSelect: missionSelect,
    showBriefing: briefing,
    showBattleSetup: battleSetup,
    showLobby: lobby,
    setBanner: banner,
    showLoading: loading,
    showNotice: notice,
    showPause: pause,
    showResult: result,
    showCampaignComplete: campaignComplete,
    hide,
  };
  return api;
};
