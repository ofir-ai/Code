import type { FailDef } from '../shared/mission';
import { isRival } from '../shared/types';
import type { Ledger } from './ledger';

/** Compiles one defeat rule into a check polled every tick. */
export function compileFail(def: FailDef, ledger: Ledger): () => boolean {
  switch (def.kind) {
    case 'noHq':
      // In the campaign one under construction still counts: relocating is allowed.
      return () => ledger.hqSeen && ledger.time >= (def.after ?? 0) && ledger.countHqs('player', def.finished) === 0;
    case 'tagLost':
      return () => {
        if (ledger.seenCount(def.tag) < def.minAlive) return false; // not on the map yet
        const alive = new Set(ledger.living(def.tag).map((e) => e.id));
        // Trucks that arrived are safe even if the simulation removes them.
        for (const id of ledger.arrived.get(def.tag) ?? []) alive.add(id);
        return alive.size < def.minAlive;
      };
    case 'noUnits':
      return () => {
        for (const u of ledger.state.units.values()) if (u.faction === 'player') return false;
        // Reinforcements already on the bench keep the mission alive.
        for (const b of ledger.state.buildings.values()) if (b.faction === 'player' && b.queue.length > 0) return false;
        return true;
      };
    case 'buildingLost':
      return () => ledger.tagWipedOut(def.tag);
    case 'escaped':
      return () => (ledger.arrived.get(def.tag)?.size ?? 0) >= def.count;
    case 'timeout':
      return () => {
        const from = def.after === undefined ? 0 : ledger.objectiveDoneAt.get(def.after);
        return from !== undefined && ledger.time >= from + def.seconds;
      };
    case 'zoneLost': {
      // Any one of the zones in enemy hands for `seconds` without interruption.
      const since = new Map<string, number>();
      return () => {
        let lost = false;
        for (const id of def.zones) {
          const owner = ledger.state.zones.get(id)?.owner;
          if (!owner || (owner !== 'ants' && !isRival(owner))) since.delete(id);
          else if (!since.has(id)) since.set(id, ledger.time);
          if (since.has(id) && ledger.time - since.get(id)! >= def.seconds) lost = true;
        }
        return lost;
      };
    }
  }
}
