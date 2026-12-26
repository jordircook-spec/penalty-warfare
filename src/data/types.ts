export type KitPattern = 'plain' | 'stripes' | 'hoops' | 'sash' | 'halves' | 'pinstripe' | 'chevron';
export interface Kit {
  primary: string; secondary: string; pattern: KitPattern;
  shorts: string; socks: string; number?: string;
}
export type BadgeShape = 'shield' | 'circle' | 'crest' | 'hex' | 'diamond';
export type BadgePattern = 'plain' | 'stripes' | 'halves' | 'sash' | 'chevron' | 'quarters';
export type BadgeEmblem = 'star' | 'crown' | 'bolt' | 'ball' | 'tower' | 'wave' | 'lion' | 'eagle' | 'anchor' | 'flame';
export interface Badge { shape: BadgeShape; pattern: BadgePattern; emblem: BadgeEmblem; c1: string; c2: string; c3: string; /** national flag code: the badge shows the flag */ flag?: string; }

export type HairStyle = 'buzz' | 'short' | 'quiff' | 'afro' | 'bun' | 'mohawk' | 'long' | 'bald' | 'curly' | 'fade' | 'cornrows' | 'dreads' | 'braids';
export interface Appearance {
  skin: string; hair: HairStyle; hairColor: string; beard: boolean;
  boots: string; gloves: string; height: number; build: number;
  /** detailed player model: 0 = the reference face as modelled; any other value (or none) = a face varied from the look */
  face?: number;
  /**
   * player creator: the face's feature sliders, replacing the preset's shape when set. 0..1, except the paired
   * features, named after their first shape: jawWide (+ wide, − narrow) and cheeksFull (+ full, − sharp cheekbones)
   */
  sculpt?: Record<string, number>;
  /** facial hair; overrides `beard` when set (unset: a beard if `beard`, otherwise stubble varies per player) */
  facial?: 'none' | 'stubble' | 'beard';
  /** compression leggings or high socks (unset: varies per player) */
  legs?: 'leggings' | 'socks';
}

export type TakerStyle = 'power' | 'placement' | 'chipper' | 'curler' | 'unpredictable';
export type KeeperPersonality = 'aggressive' | 'technical' | 'reflex' | 'unpredictable';

/** Goalkeeper attributes, 1–99 (see data/keepers.ts for what each one does). */
export interface KeeperAttrs { reaction: number; reflexes: number; anticipation: number; diving: number; positioning: number; composure: number; experience: number; }
/** skill = overall rating (the average of attrs when present). age and attrs are optional so older saved teams still load. */
export interface KeeperDef { name: string; number: number; personality: KeeperPersonality; skill: number; look: Appearance; age?: number; attrs?: KeeperAttrs; }
export interface PlayerDef { name: string; number: number; style: TakerStyle; skill: number; look: Appearance; /** the player's own created footballer */ you?: boolean; }
export interface TeamDef {
  id: string; name: string; short: string; city: string;
  rating: number; kit: Kit; away: Kit; gkKit: Kit; badge: Badge;
  takers: PlayerDef[]; keeper: KeeperDef;
  custom?: boolean;
  /** national team: flag code */
  nation?: string;
}

export type ShotStyle = 'normal' | 'power' | 'placed' | 'chip' | 'panenka';
export type Difficulty = 'beginner' | 'amateur' | 'professional' | 'worldclass' | 'legendary';
export type StadiumId = 'grand' | 'night' | 'street' | 'international';
