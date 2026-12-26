import type { StadiumId } from './types';
export interface StadiumDef {
  id: StadiumId; name: string; subtitle: string; capacity: string;
  time: 'day' | 'night' | 'dusk'; kind: 'bowl' | 'street' | 'international';
  tiers: number; accent: string; unlockLevel: number;
}
export const STADIUMS: StadiumDef[] = [
  { id: 'grand', name: 'Grand Arena', subtitle: 'European super-stadium', capacity: '60,000', time: 'dusk', kind: 'bowl', tiers: 3, accent: '#c8102e', unlockLevel: 1 },
  { id: 'night', name: 'Night Lights', subtitle: 'Modern arena under dramatic floodlights', capacity: '42,000', time: 'night', kind: 'bowl', tiers: 2, accent: '#00c2ff', unlockLevel: 1 },
  { id: 'street', name: 'The Street Pitch', subtitle: 'Urban cage arena', capacity: '1,200', time: 'night', kind: 'street', tiers: 0, accent: '#ff3cac', unlockLevel: 3 },
  { id: 'international', name: 'International Stadium', subtitle: 'National stadium, flags and a huge crowd', capacity: '80,000', time: 'day', kind: 'international', tiers: 3, accent: '#ffd400', unlockLevel: 5 },
];
export const stadium = (id: StadiumId) => STADIUMS.find((s) => s.id === id)!;
