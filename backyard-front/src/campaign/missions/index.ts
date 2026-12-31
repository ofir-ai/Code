import { campaignInfo, lastMission, type CampaignId } from '../../shared/campaign';
import type { MissionDef } from '../../shared/mission';
import { mission01 } from './m01';
import { mission02 } from './m02';
import { mission03 } from './m03';
import { mission04 } from './m04';
import { mission05 } from './m05';
import { mission06 } from './m06';
import { mission07 } from './m07';
import { mission08 } from './m08';
import { mission09 } from './m09';
import { mission10 } from './m10';
import { mission11 } from './m11';
import { mission12 } from './m12';
import { mission13 } from './m13';
import { mission14 } from './m14';
import { mission15 } from './m15';
import { mission16 } from './m16';
import { mission17 } from './m17';
import { mission18 } from './m18';
import { mission19 } from './m19';
import { mission20 } from './m20';
import { mission21 } from './m21';
import { mission22 } from './m22';
import { mission23 } from './m23';
import { mission24 } from './m24';
import { mission25 } from './m25';
import { mission31 } from './m31';
import { mission32 } from './m32';
import { mission33 } from './m33';
import { mission34 } from './m34';
import { mission35 } from './m35';
import { mission36 } from './m36';
import { mission37 } from './m37';
import { mission38 } from './m38';
import { mission39 } from './m39';
import { mission40 } from './m40';
import { mission41 } from './m41';
import { mission42 } from './m42';

/** The missions of both campaigns by id: the ants from 1, the Tan army from 31. */
export const MISSIONS: readonly MissionDef[] = [
  mission01,
  mission02,
  mission03,
  mission04,
  mission05,
  mission06,
  mission07,
  mission08,
  mission09,
  mission10,
  mission11,
  mission12,
  mission13,
  mission14,
  mission15,
  mission16,
  mission17,
  mission18,
  mission19,
  mission20,
  mission21,
  mission22,
  mission23,
  mission24,
  mission25,
  mission31,
  mission32,
  mission33,
  mission34,
  mission35,
  mission36,
  mission37,
  mission38,
  mission39,
  mission40,
  mission41,
  mission42,
];

/** One campaign in the order it is played. */
export function missionsOf(campaign: CampaignId): readonly MissionDef[] {
  const c = campaignInfo(campaign);
  return MISSIONS.filter((m) => m.id >= c.first && m.id <= lastMission(c));
}
