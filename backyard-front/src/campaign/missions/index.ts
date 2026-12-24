import type { MissionDef } from '../../shared/mission';
import { mission01 } from './m01';
import { mission02 } from './m02';
import { mission03 } from './m03';
import { mission04 } from './m04';
import { mission05 } from './m05';

/** All campaign missions in order. */
export const MISSIONS: readonly MissionDef[] = [mission01, mission02, mission03, mission04, mission05];
