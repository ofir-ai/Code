import type { BuildingType, NodeType, UnitType, UpgradeId } from '../../shared/types';
import type { PropDef } from '../../shared/terrain';
import type { Model } from './geo';
import { skySpitter } from './models-ants';
import { UPGRADE_MODELS } from './models-defences';
import { BUILDING_MODELS, NODE_MODELS, scaffoldModel } from './models-buildings';
import { buildProp, propKey } from './models-props';
import { UNIT_MODELS } from './models-units';

/** Models are built once per page and shared by every view and icon. */
const models = new Map<string, Model>();

export function cachedModel(key: string, make: () => Model): Model {
  let m = models.get(key);
  if (!m) models.set(key, (m = make()));
  return m;
}

export const unitModel = (t: UnitType): Model => cachedModel(`u:${t}`, UNIT_MODELS[t]);
export const skySpitterModel = (): Model => cachedModel('u:antSpitter:sky', skySpitter);
export const upgradeModel = (id: UpgradeId): Model => cachedModel(`k:${id}`, UPGRADE_MODELS[id]);
export const buildingModel = (t: BuildingType): Model => cachedModel(`b:${t}`, BUILDING_MODELS[t]);
export const nodeModel = (t: NodeType): Model => cachedModel(`n:${t}`, NODE_MODELS[t]);
export const scaffold = (size: number): Model => cachedModel(`s:${size}`, () => scaffoldModel(size));
export const propModel = (p: PropDef): Model => cachedModel(`p:${propKey(p)}`, () => buildProp(p));
