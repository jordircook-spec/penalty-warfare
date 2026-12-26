export type ItemKind = 'boots' | 'gloves' | 'stadium' | 'kit' | 'runup' | 'celebration';
export interface ShopItem { id: string; kind: ItemKind; name: string; desc: string; price: number; level: number; value: string; }

export const ITEMS: ShopItem[] = [
  { id: 'boots_black', kind: 'boots', name: 'Classic Blackout', desc: 'Timeless leather finish.', price: 0, level: 1, value: '#111111' },
  { id: 'boots_sand', kind: 'boots', name: 'Sandstorm', desc: 'Cream knit with a tan sole.', price: 0, level: 1, value: '#dccfb2' },
  { id: 'boots_white', kind: 'boots', name: 'Arctic Strike', desc: 'Clean white speed boot.', price: 150, level: 1, value: '#f2f2f2' },
  { id: 'boots_volt', kind: 'boots', name: 'Volt Surge', desc: 'High-visibility neon.', price: 300, level: 2, value: '#39ff14' },
  { id: 'boots_inferno', kind: 'boots', name: 'Inferno', desc: 'Blazing orange laceless.', price: 450, level: 4, value: '#ff4d00' },
  { id: 'boots_cyan', kind: 'boots', name: 'Hyperwave', desc: 'Electric cyan knit.', price: 600, level: 6, value: '#00e0ff' },
  { id: 'boots_gold', kind: 'boots', name: 'Gold Standard', desc: 'For penalty royalty only.', price: 1500, level: 10, value: '#d4af37' },
  { id: 'gloves_white', kind: 'gloves', name: 'Pro Grip White', desc: 'Standard issue.', price: 0, level: 1, value: '#e8e8e8' },
  { id: 'gloves_lime', kind: 'gloves', name: 'Lime Latex', desc: 'Sticky contact palm.', price: 250, level: 3, value: '#b6ff3b' },
  { id: 'gloves_black', kind: 'gloves', name: 'Shadow Grip', desc: 'Stealth negative cut.', price: 400, level: 5, value: '#1a1a1a' },
  { id: 'gloves_pink', kind: 'gloves', name: 'Flamingo', desc: 'Loud, proud, unbeatable.', price: 550, level: 7, value: '#ff4fa3' },
  { id: 'st_street', kind: 'stadium', name: 'The Street Pitch', desc: 'Unlock the urban cage.', price: 400, level: 3, value: 'street' },
  { id: 'st_intl', kind: 'stadium', name: 'International Stadium', desc: 'Unlock the national stadium.', price: 700, level: 5, value: 'international' },
  { id: 'kit_hoops', kind: 'kit', name: 'Heritage Hoops', desc: 'Retro hooped shirt design.', price: 200, level: 2, value: 'hoops' },
  { id: 'kit_sash', kind: 'kit', name: 'Diagonal Sash', desc: 'Bold sash design.', price: 350, level: 4, value: 'sash' },
  { id: 'kit_chevron', kind: 'kit', name: 'Chevron', desc: 'Modern chevron chest.', price: 500, level: 6, value: 'chevron' },
  { id: 'kit_halves', kind: 'kit', name: 'Harlequin Halves', desc: 'Split-colour shirt.', price: 650, level: 9, value: 'halves' },
  { id: 'run_standard', kind: 'runup', name: 'Standard Run-up', desc: 'Balanced five-step approach.', price: 0, level: 1, value: 'standard' },
  { id: 'run_stutter', kind: 'runup', name: 'Stutter Step', desc: 'Pause mid run-up to freeze the keeper. Reduces keeper anticipation.', price: 500, level: 4, value: 'stutter' },
  { id: 'run_long', kind: 'runup', name: 'Long Run-up', desc: 'Long approach: +power stability.', price: 400, level: 3, value: 'long' },
  { id: 'run_hop', kind: 'runup', name: 'Skip & Hop', desc: 'Hop before the strike. Disguises shot direction.', price: 800, level: 7, value: 'hop' },
  { id: 'cel_fist', kind: 'celebration', name: 'Fist Pump', desc: 'The classic.', price: 0, level: 1, value: 'fist' },
  { id: 'cel_slide', kind: 'celebration', name: 'Knee Slide', desc: 'Slide on the turf.', price: 300, level: 2, value: 'slide' },
  { id: 'cel_arms', kind: 'celebration', name: 'Aeroplane', desc: 'Arms out, flying away.', price: 450, level: 5, value: 'arms' },
  { id: 'cel_shush', kind: 'celebration', name: 'Silence', desc: 'Finger to lips. Silence the away end.', price: 700, level: 8, value: 'shush' },
];
export const item = (id: string) => ITEMS.find((i) => i.id === id);
