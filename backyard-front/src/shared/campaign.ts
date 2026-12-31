/**
 * The two campaigns. A mission keeps one id for good, since saves and records
 * use it; what the player reads is its number within the campaign.
 */
export type CampaignId = 'tan' | 'ants';

export interface CampaignInfo {
  id: CampaignId;
  name: string;
  /** Who it is about, in a few words. */
  text: string;
  /** Mission ids run from `first` to `first + count - 1`. */
  first: number;
  count: number;
}

/** In the order the menu shows them; the first one is what a new player starts with. */
export const CAMPAIGNS: readonly CampaignInfo[] = [
  { id: 'tan', name: 'The Tan Front', text: 'The second summer, against a rival army', first: 31, count: 12 },
  { id: 'ants', name: 'The Ant War', text: 'The first summer, against the ants', first: 1, count: 25 },
];

export const campaignInfo = (id: CampaignId): CampaignInfo => CAMPAIGNS.find((c) => c.id === id)!;

/** The campaign a mission belongs to; null for battles. */
export const campaignOf = (mission: number): CampaignInfo | null => CAMPAIGNS.find((c) => mission >= c.first && mission < c.first + c.count) ?? null;

/** The number on the mission's card, from 1. */
export const missionNumber = (mission: number): number => mission - (campaignOf(mission)?.first ?? 1) + 1;

export const lastMission = (c: CampaignInfo): number => c.first + c.count - 1;
