import { ARMIES, BUILDING_DEFS, MAX_QUEUE, NODE_DEFS, UNIT_DEFS, UPGRADE_DEFS, buildingName, buildingWeapon, unitName, type WeaponDef } from '../../shared/catalog';
import { isRival, type BuildingState, type Faction, type NodeState, type RivalId, type UnitActivity, type UnitState, type UnitType } from '../../shared/types';
import { say } from '../../shared/touch-text';
import { isEnemy } from '../input/selection';
import { el, escapeHtml, setClass, setStyle, setText } from './dom';
import type { HudContext } from './hud';
import { svg, type IconKey } from './icons';

const DOING: Record<UnitActivity, string> = {
  idle: 'Waiting for orders', moving: 'On the move', attacking: 'Fighting', gathering: 'Gathering', returning: 'Hauling cargo home',
  building: 'Building', repairing: 'Repairing', healing: 'Healing', stranded: 'Stranded: send someone over',
  clearing: 'Clearing dirt', laying: 'Laying a sticker pad', sweeping: 'Taking a mine apart', digging: 'Digging', retreating: 'Too damaged: flying home',
};
const CARGO = { plastic: 'plastic', power: 'power', food: 'crumbs' } as const;

/** What a weapon can hit, when it is not simply the ground. */
const REACH: Record<NonNullable<WeaponDef['targets']>, string | null> = { ground: null, air: 'Air only', both: 'Ground, air' };

const armyOf = (f: Faction): RivalId | undefined => (isRival(f) ? f : undefined);
/** 'Tan army. ' in front of what is said about their things. */
const whose = (f: Faction): string => (isRival(f) ? `${ARMIES[f].name} army. ` : '');

/** Middle panel: one entity in detail, or a mixed group by type. */
export class SelectionPanel {
  readonly root = el('section', 'h-part h-pick');
  private signature = '';
  private readonly refs = new Map<string, HTMLElement>();

  constructor(private readonly ctx: HudContext, private readonly icon: (k: IconKey, army?: RivalId) => string) {
    this.root.setAttribute('aria-label', 'Selection');
    this.root.addEventListener('click', (e) => this.click(e));
  }

  private click(e: MouseEvent): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-queue-index],[data-upgrade],[data-type],[data-focus]');
    if (!t) return;
    const { actions, selection, session, rig } = this.ctx;
    if (t.dataset.queueIndex !== undefined) actions.cancelTrain(Number(t.dataset.queueIndex));
    else if (t.dataset.upgrade) actions.cancelUpgrade();
    else if (t.dataset.type) actions.select(selection.commandable(session.state).filter((u) => u.type === t.dataset.type).map((u) => u.id));
    else {
      const id = selection.ids[0];
      const s = session.state;
      const at = s.units.get(id) ?? s.buildings.get(id) ?? s.nodes.get(id);
      if (at) rig.lookAt(at.x, at.y);
    }
  }

  private ref(name: string): HTMLElement {
    let e = this.refs.get(name);
    if (!e) {
      e = this.root.querySelector<HTMLElement>(`[data-r="${name}"]`) ?? el('i');
      this.refs.set(name, e);
    }
    return e;
  }

  private rebuild(sig: string, html: () => string): boolean {
    if (sig === this.signature) return false;
    this.signature = sig;
    this.root.innerHTML = html();
    setClass(this.root, 'slim', sig === 'none');
    this.refs.clear();
    return true;
  }

  /** Writes everything anew, for a player who has just picked up a mouse or put it down. */
  refresh(): void {
    this.signature = '';
  }

  update(): void {
    const { session, selection } = this.ctx;
    const { state } = session;
    const units = selection.units(state);
    if (units.length > 1) this.group(units);
    else if (units.length === 1) this.unit(units[0]);
    else {
      const b = selection.building(state);
      const n = selection.node(state);
      if (b) this.building(b);
      else if (n) this.node(n);
      else
        this.rebuild('none', () => `<div class="pick-none"><span>${say('Click a soldier, or drag a box around several.')}</span></div>`);
    }
  }

  private head(icon: IconKey, name: string, role: string, extra = '', army?: RivalId): string {
    return `<button class="h-portrait" data-focus tabindex="-1" aria-label="Centre on ${escapeHtml(name)}"><img src="${this.icon(icon, army)}" alt=""></button>
      <div class="pick-main"><h2>${escapeHtml(name)}</h2><p class="h-role" data-r="role">${escapeHtml(role)}</p>
      <div class="h-hp"><i data-r="hp"></i><b data-r="hptext"></b></div>${extra}</div>`;
  }

  private health(hp: number, max: number): void {
    const f = Math.max(0, hp / max);
    setStyle(this.ref('hp'), 'width', `${(f * 100).toFixed(1)}%`);
    setStyle(this.ref('hp'), 'background-color', f > 0.6 ? 'var(--good)' : f > 0.3 ? 'var(--yellow)' : 'var(--red)');
    setText(this.ref('hptext'), `${Math.max(1, Math.ceil(hp))} / ${max}`);
  }

  private stats(rows: [string, string][]): string {
    return `<dl class="h-stats">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
  }

  private unit(u: UnitState): void {
    const def = UNIT_DEFS[u.type];
    const rows: [string, string][] = [];
    if (def.heal) rows.push(['Heals', `${def.heal.perSecond}/s`], ['Range', `${def.heal.range}`]);
    else if (def.weapon) rows.push(['Damage', `${def.weapon.damage}`], ['Range', def.weapon.range < 1.5 ? 'Melee' : def.weapon.minRange ? `${def.weapon.minRange}-${def.weapon.range}` : `${def.weapon.range}`]);
    const reach = def.weapon && REACH[def.weapon.targets ?? 'ground'];
    if (reach) rows.push(['Hits', reach]);
    if (def.carry && u.faction === 'player') rows.push(['Load', `${def.carry}`]);
    rows.push(['Armour', `${def.armor}`], ['Speed', def.speed.toFixed(1)], ['Sight', `${def.vision}`]);
    this.rebuild(`u${u.id}${u.faction}`, () => this.head(`u:${u.type}`, unitName(u.type, u.faction), def.role, '<p class="h-doing" data-r="doing"></p><div class="h-chips" data-r="chips"></div>', armyOf(u.faction)) + this.stats(rows));
    this.health(u.hp, u.maxHp);
    const side = u.faction === 'ants' ? 'Enemy. ' : u.faction === 'ally' ? 'Friendly convoy. ' : whose(u.faction);
    const order = u.orders[0]?.kind;
    const doing = u.faction === 'player' && u.activity === 'moving' && order === 'patrol' ? 'On patrol' : u.faction === 'player' && u.activity === 'idle' && order === 'hold' ? 'Holding ground' : DOING[u.activity];
    setText(this.ref('doing'), side + (isEnemy(u) ? def.description : doing));
    const chips: string[] = [];
    if (u.carrying && u.carrying.amount > 0) chips.push(`<span class="h-chip h-load">Carrying ${Math.floor(u.carrying.amount)} ${CARGO[u.carrying.resource]}</span>`);
    if (u.charges && !isEnemy(u)) chips.push(`<span class="h-chip h-load">${def.mines ? 'Mines' : 'Pads'}: ${u.charges.left} / ${u.charges.max}</span>`);
    if (def.hero) chips.push('<span class="h-chip">Recovers out of a fight</span>');
    if (def.rally) chips.push(`<span class="h-chip">Soldiers nearby: +${Math.round((def.rally.damage - 1) * 100)}% damage</span>`);
    if (def.detects) chips.push('<span class="h-chip">Finds mines</span>');
    if (def.air) chips.push('<span class="h-chip">Flying</span>');
    if (u.skyward) chips.push('<span class="h-chip">Spits at flyers</span>');
    if (u.slowed) chips.push('<span class="h-chip">Stuck to a pad</span>');
    if (u.empowered) chips.push('<span class="h-chip">Strengthened by the Queen</span>');
    if (u.inCover) chips.push('<span class="h-chip">In cover</span>');
    if (u.concealed) chips.push('<span class="h-chip">Hidden in tall grass</span>');
    const html = chips.join('');
    const c = this.ref('chips');
    if (c.dataset.v !== html) {
      c.dataset.v = html;
      c.innerHTML = html;
    }
  }

  private node(n: NodeState): void {
    const def = NODE_DEFS[n.type];
    this.rebuild(`n${n.id}`, () => this.head(`n:${n.type}`, def.name, def.description));
    const f = n.amount / n.maxAmount;
    setStyle(this.ref('hp'), 'width', `${(f * 100).toFixed(1)}%`);
    setStyle(this.ref('hp'), 'background-color', n.resource === 'power' ? 'var(--blue)' : 'var(--yellow)');
    setText(this.ref('hptext'), `${Math.ceil(n.amount)} ${CARGO[n.resource]} left`);
  }

  private building(b: BuildingState): void {
    const def = BUILDING_DEFS[b.type];
    const own = b.faction === 'player';
    const trains = own && b.complete && def.trains.length > 0;
    const name = buildingName(b);
    const weapon = buildingWeapon(b);
    const refit = b.upgrades.map((id) => UPGRADE_DEFS[id]).find((d) => d.renames);
    const kit = b.upgrading ? UPGRADE_DEFS[b.upgrading.id] : null;
    const rows: [string, string][] = [];
    if (weapon) rows.push(['Damage', `${weapon.damage}`], ['Range', `${weapon.range}`]);
    if (weapon && REACH[weapon.targets ?? 'ground']) rows.push(['Hits', REACH[weapon.targets ?? 'ground']!]);
    if (def.powerPerMinute) rows.push(['Power', `+${def.powerPerMinute}/min`]);
    if (def.dropOff && own) rows.push(['Drop-off', 'Yes']);
    rows.push(['Armour', `${def.armor}`], ['Sight', `${def.vision}`]);
    const queueSig = trains ? b.queue.map((q) => q.unit).join(',') : '';
    this.rebuild(`b${b.id}${b.complete}${b.faction}|${queueSig}|${b.upgrades.join()}|${b.upgrading?.id ?? ''}`, () => {
      const fitting = kit ? `<button class="h-slot fit" data-upgrade="${b.upgrading!.id}" tabindex="-1" aria-label="Cancel ${escapeHtml(kit.name)}"><img src="${this.icon(`g:${b.upgrading!.id}`)}" alt=""><i data-r="fit"></i><em>${svg('cross')}</em></button>` : '';
      let extra = '';
      if (!b.complete && own) extra = `<div class="h-work"><i data-r="work"></i><b data-r="worktext"></b></div><p class="h-doing" data-r="doing"></p>`;
      else if (trains) {
        const slots: string[] = [];
        for (let i = 0; i < MAX_QUEUE; i++) {
          const q = b.queue[i];
          slots.push(
            q
              ? `<button class="h-slot${i ? '' : ' first'}" data-queue-index="${i}" tabindex="-1" aria-label="Cancel ${UNIT_DEFS[q.unit].name}"><img src="${this.icon(`u:${q.unit}`)}" alt="">${i ? '' : '<i data-r="train"></i>'}<em>${svg('cross')}</em></button>`
              : '<span class="h-slot empty"></span>',
          );
        }
        extra = `<p class="h-doing" data-r="doing"></p><div class="h-queue">${slots.join('')}${fitting}</div>`;
      } else if (kit) extra = `<p class="h-doing" data-r="doing"></p><div class="h-queue">${fitting}</div>`;
      else extra = `<p class="h-doing">${whose(b.faction)}${escapeHtml(refit?.description ?? def.description)}</p>`;
      const fitted = b.upgrades.filter((id) => !UPGRADE_DEFS[id].renames).map((id) => UPGRADE_DEFS[id].name);
      return this.head(b.upgrades.length ? `b:${b.type}+${b.upgrades.join('+')}` : `b:${b.type}`, name, refit?.role ?? (fitted.length ? `With ${fitted.join(' and ')}` : def.role), extra, armyOf(b.faction)) + this.stats(rows);
    });
    this.health(b.hp, b.maxHp);
    const fitText = kit ? `Fitting ${kit.name}: ${Math.ceil(kit.time * (1 - b.upgrading!.progress))} s` : '';
    if (kit) setStyle(this.ref('fit'), 'height', `${(b.upgrading!.progress * 100).toFixed(1)}%`);
    if (!b.complete) {
      setStyle(this.ref('work'), 'width', `${(b.progress * 100).toFixed(1)}%`);
      setText(this.ref('worktext'), `${Math.floor(b.progress * 100)}% built`);
      const busy = [...this.ctx.session.state.units.values()].some((u) => u.activity === 'building' && u.target === b.id);
      setText(this.ref('doing'), busy ? 'Work is under way.' : say('Right-click it with a Hauler or a Toy Dozer to continue.'));
    } else if (trains) {
      const q = b.queue[0];
      if (q) {
        setStyle(this.ref('train'), 'height', `${(q.progress * 100).toFixed(1)}%`);
        const left = Math.ceil(UNIT_DEFS[q.unit].buildTime * (1 - q.progress));
        setText(this.ref('doing'), q.blocked ? `${UNIT_DEFS[q.unit].name} is waiting: unit limit reached or exit blocked.` : `Training ${UNIT_DEFS[q.unit].name}: ${left} s`);
      } else if (kit) setText(this.ref('doing'), fitText);
      else setText(this.ref('doing'), b.rally ? 'Ready. Rally point set.' : say('Ready. Right-click the ground to set a rally point.'));
      setClass(this.ref('doing'), 'warn', !!q?.blocked);
    } else if (kit) setText(this.ref('doing'), fitText);
  }

  private group(units: UnitState[]): void {
    const types = new Map<UnitType, { n: number; hp: number; max: number }>();
    for (const u of units) {
      const t = types.get(u.type) ?? { n: 0, hp: 0, max: 0 };
      t.n++;
      t.hp += u.hp;
      t.max += u.maxHp;
      types.set(u.type, t);
    }
    const sig = `g${[...types].map(([t, v]) => t + v.n).join()}`;
    this.rebuild(sig, () => {
      const cards = [...types].map(
        ([t, v]) => `<button class="h-kind" data-type="${t}" tabindex="-1" aria-label="Select only ${UNIT_DEFS[t].plural}"><img src="${this.icon(`u:${t}`)}" alt=""><b>${v.n}</b><span>${v.n > 1 ? UNIT_DEFS[t].plural : UNIT_DEFS[t].name}</span><i class="h-mini"><i data-r="k-${t}"></i></i></button>`,
      );
      return `<div class="pick-group"><h2>${units.length} units</h2><div class="h-kinds">${cards.join('')}</div></div>`;
    });
    for (const [t, v] of types) {
      const f = v.hp / v.max;
      const e = this.ref(`k-${t}`);
      setStyle(e, 'width', `${(f * 100).toFixed(0)}%`);
      setStyle(e, 'background-color', f > 0.6 ? 'var(--good)' : f > 0.3 ? 'var(--yellow)' : 'var(--red)');
    }
  }
}
