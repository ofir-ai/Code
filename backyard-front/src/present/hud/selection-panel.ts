import { BUILDING_DEFS, MAX_QUEUE, NODE_DEFS, UNIT_DEFS } from '../../shared/catalog';
import type { BuildingState, NodeState, UnitActivity, UnitState, UnitType } from '../../shared/types';
import { el, escapeHtml, setClass, setStyle, setText } from './dom';
import type { HudContext } from './hud';
import { svg, type IconKey } from './icons';

const DOING: Record<UnitActivity, string> = {
  idle: 'Waiting for orders', moving: 'On the move', attacking: 'Fighting', gathering: 'Gathering', returning: 'Hauling cargo home',
  building: 'Building', repairing: 'Repairing', healing: 'Healing', stranded: 'Stranded: send someone over',
};
const CARGO = { plastic: 'plastic', power: 'power', food: 'crumbs' } as const;

/** Middle panel: one entity in detail, or a mixed group by type. */
export class SelectionPanel {
  readonly root = el('section', 'h-part h-pick');
  private signature = '';
  private readonly refs = new Map<string, HTMLElement>();

  constructor(private readonly ctx: HudContext, private readonly icon: (k: IconKey) => string) {
    this.root.setAttribute('aria-label', 'Selection');
    this.root.addEventListener('click', (e) => this.click(e));
  }

  private click(e: MouseEvent): void {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-queue-index],[data-type],[data-focus]');
    if (!t) return;
    const { actions, selection, session, rig } = this.ctx;
    if (t.dataset.queueIndex !== undefined) actions.cancelTrain(Number(t.dataset.queueIndex));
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
        this.rebuild('none', () => `<div class="pick-none"><span>Click a soldier, or drag a box around several.</span></div>`);
    }
  }

  private head(icon: IconKey, name: string, role: string, extra = ''): string {
    return `<button class="h-portrait" data-focus tabindex="-1" aria-label="Centre on ${escapeHtml(name)}"><img src="${this.icon(icon)}" alt=""></button>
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
    else if (def.weapon) rows.push(['Damage', `${def.weapon.damage}`], ['Range', def.weapon.range < 1.5 ? 'Melee' : `${def.weapon.range}`]);
    if (def.carry && u.faction === 'player') rows.push(['Load', `${def.carry}`]);
    rows.push(['Armour', `${def.armor}`], ['Speed', def.speed.toFixed(1)], ['Sight', `${def.vision}`]);
    this.rebuild(`u${u.id}${u.faction}`, () => this.head(`u:${u.type}`, def.name, def.role, '<p class="h-doing" data-r="doing"></p><div class="h-chips" data-r="chips"></div>') + this.stats(rows));
    this.health(u.hp, u.maxHp);
    const side = u.faction === 'ants' ? 'Enemy. ' : u.faction === 'ally' ? 'Friendly convoy. ' : '';
    const order = u.orders[0]?.kind;
    const doing = u.faction === 'player' && u.activity === 'moving' && order === 'patrol' ? 'On patrol' : u.faction === 'player' && u.activity === 'idle' && order === 'hold' ? 'Holding ground' : DOING[u.activity];
    setText(this.ref('doing'), side + (u.faction === 'ants' ? def.description : doing));
    const chips: string[] = [];
    if (u.carrying && u.carrying.amount > 0) chips.push(`<span class="h-chip h-load">Carrying ${Math.floor(u.carrying.amount)} ${CARGO[u.carrying.resource]}</span>`);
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
    const rows: [string, string][] = [];
    if (def.weapon) rows.push(['Damage', `${def.weapon.damage}`], ['Range', `${def.weapon.range}`]);
    if (def.powerPerMinute) rows.push(['Power', `+${def.powerPerMinute}/min`]);
    if (def.dropOff && own) rows.push(['Drop-off', 'Yes']);
    rows.push(['Armour', `${def.armor}`], ['Sight', `${def.vision}`]);
    const queueSig = trains ? b.queue.map((q) => q.unit).join(',') : '';
    this.rebuild(`b${b.id}${b.complete}${b.faction}|${queueSig}`, () => {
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
        extra = `<p class="h-doing" data-r="doing"></p><div class="h-queue">${slots.join('')}</div>`;
      } else extra = `<p class="h-doing">${escapeHtml(def.description)}</p>`;
      return this.head(`b:${b.type}`, def.name, def.role, extra) + this.stats(rows);
    });
    this.health(b.hp, b.maxHp);
    if (!b.complete) {
      setStyle(this.ref('work'), 'width', `${(b.progress * 100).toFixed(1)}%`);
      setText(this.ref('worktext'), `${Math.floor(b.progress * 100)}% built`);
      const busy = [...this.ctx.session.state.units.values()].some((u) => u.activity === 'building' && u.target === b.id);
      setText(this.ref('doing'), busy ? 'Haulers are putting it up.' : 'Right-click it with a Hauler to continue.');
    } else if (trains) {
      const q = b.queue[0];
      if (q) {
        setStyle(this.ref('train'), 'height', `${(q.progress * 100).toFixed(1)}%`);
        const left = Math.ceil(UNIT_DEFS[q.unit].buildTime * (1 - q.progress));
        setText(this.ref('doing'), q.blocked ? `${UNIT_DEFS[q.unit].name} is waiting: unit limit reached or exit blocked.` : `Training ${UNIT_DEFS[q.unit].name}: ${left} s`);
      } else setText(this.ref('doing'), b.rally ? 'Ready. Rally point set.' : 'Ready. Right-click the ground to set a rally point.');
      setClass(this.ref('doing'), 'warn', !!q?.blocked);
    }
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
