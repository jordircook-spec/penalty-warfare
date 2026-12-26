import type { Appearance, HairStyle, Kit, KitPattern, KeeperPersonality, PlayerDef, TakerStyle, TeamDef } from './types';
import { seeded } from '../utils/math';
import { makeKeeperAttrs, overall, rollAge } from './keepers';

export const SKIN_TONES = ['#f5d0b5', '#e8b896', '#d29f7a', '#b47c57', '#8d5a3b', '#6b3f26', '#4a2a18'];
export const HAIR_COLORS = ['#141010', '#2b1d14', '#4a3020', '#7a5230', '#b58a52', '#d8bc84', '#8a2c14', '#c8c8c8'];
export const HAIR_STYLES: HairStyle[] = ['buzz', 'short', 'quiff', 'afro', 'bun', 'mohawk', 'long', 'bald', 'curly', 'fade', 'cornrows', 'dreads', 'braids'];
const BOOTS = ['#111111', '#f2f2f2', '#ff4d00', '#00e0ff', '#ffe600', '#e6007e', '#39ff14', '#c9a227'];
const STYLES: TakerStyle[] = ['power', 'placement', 'chipper', 'curler', 'unpredictable'];

function look(r: () => number): Appearance {
  const p = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  return {
    skin: p(SKIN_TONES), hair: p(HAIR_STYLES), hairColor: p(HAIR_COLORS.slice(0, 7)), beard: r() < 0.35,
    boots: p(BOOTS), gloves: '#e8e8e8', height: 0.96 + r() * 0.1, build: 0.92 + r() * 0.16,
  };
}

/** Name pools: every player is fictional (random first + last name combinations). */
const NAMES: Record<string, [string[], string[]]> = {
  en: [['Jack', 'Harry', 'Callum', 'Oliver', 'Ryan', 'Ben', 'Lewis', 'Tom', 'Sam', 'Josh', 'Connor', 'Kieran', 'Liam', 'Jamie', 'Owen', 'Rhys'], ['Whitlock', 'Ashby', 'Thornton', 'Fairley', 'Booth', 'Calloway', 'Hendry', 'Marlow', 'Prescott', 'Rowntree', 'Gaskell', 'Holloway', 'Kenning', 'Ainsworth', 'Fenwick', 'Lyle']],
  ga: [['Cian', 'Darragh', 'Ewan', 'Fraser', 'Callum', 'Rory', 'Seán', 'Conor', 'Niall', 'Ross', 'Kyle', 'Finlay'], ['McAllister', 'Doherty', 'Kerrigan', 'Ferguson', 'Gallagher', 'Brannigan', 'McLeod', 'Quinlan', 'Duffy', 'Calder', 'Moffat', 'Rafferty']],
  fr: [['Hugo', 'Théo', 'Lucas', 'Mathis', 'Enzo', 'Bastien', 'Yanis', 'Rémi', 'Clément', 'Maxime', 'Adrien', 'Romain'], ['Lefèvre', 'Morel', 'Garnier', 'Rousseau', 'Chevalier', 'Fournier', 'Mercier', 'Blanchard', 'Vasseur', 'Delorme', 'Picard', 'Lambert']],
  de: [['Lukas', 'Jonas', 'Felix', 'Niklas', 'Tobias', 'Moritz', 'Jannik', 'Fabian', 'Henrik', 'Paul', 'Leon', 'Julian'], ['Bergmann', 'Hoffstadt', 'Lindner', 'Brandauer', 'Seidel', 'Vogt', 'Kessler', 'Ostermann', 'Reinholz', 'Falkner', 'Weidner', 'Albrecht']],
  es: [['Pablo', 'Álvaro', 'Diego', 'Javier', 'Iker', 'Sergio', 'Mateo', 'Joaquín', 'Nicolás', 'Andrés', 'Tomás', 'Santiago', 'Emiliano', 'Facundo'], ['Ortega', 'Navarro', 'Salcedo', 'Herrera', 'Montoya', 'Aguirre', 'Cabrera', 'Villalba', 'Robles', 'Quiroga', 'Ledesma', 'Escobar', 'Pizarro', 'Arriaga']],
  pt: [['João', 'Tiago', 'Rafael', 'Gonçalo', 'Diogo', 'Rodrigo', 'Vinícius', 'Gabriel', 'Matheus', 'Caio', 'Thiago', 'Lucas'], ['Carvalho', 'Moreira', 'Ferraz', 'Pacheco', 'Almeida', 'Teixeira', 'Barbosa', 'Cardoso', 'Nogueira', 'Rocha', 'Siqueira', 'Lacerda']],
  it: [['Matteo', 'Lorenzo', 'Federico', 'Alessandro', 'Riccardo', 'Davide', 'Gianluca', 'Tommaso', 'Stefano', 'Andrea', 'Simone', 'Nicolò'], ['Bellandi', 'Ferrante', 'Galli', 'Moretti', 'Colombo', 'Rinaldi', 'Santoro', 'Marchetti', 'Vitale', 'Lombardi', 'Caruso', 'Pellegrini']],
  nl: [['Daan', 'Jesse', 'Sem', 'Bram', 'Thijs', 'Ruben', 'Milan', 'Luuk', 'Stijn', 'Wout', 'Jens', 'Sander'], ['de Vries', 'Bakker', 'Visser', 'Janssens', 'Peeters', 'van Leeuwen', 'Smits', 'Hendriks', 'Claes', 'Brouwer', 'Verhoeven', 'Maes']],
  no: [['Mads', 'Emil', 'Oskar', 'Viktor', 'Anders', 'Magnus', 'Sander', 'Jonas', 'Elias', 'Rasmus', 'Henrik', 'Sindre'], ['Lindqvist', 'Sørensen', 'Halvorsen', 'Nyström', 'Berglund', 'Dahl', 'Holmgren', 'Strand', 'Lund', 'Aasen', 'Kjeldsen', 'Moberg']],
  sl: [['Ivan', 'Marko', 'Petar', 'Kamil', 'Jakub', 'Bartosz', 'Andriy', 'Oleksandr', 'Dmytro', 'Filip', 'Mateusz', 'Tomislav'], ['Horvat', 'Babić', 'Jurić', 'Kowalczyk', 'Wiśniewski', 'Bondarenko', 'Tkachenko', 'Kravets', 'Marić', 'Pavlović', 'Sobczak', 'Grabowski']],
  tr: [['Emre', 'Burak', 'Can', 'Kerem', 'Mert', 'Yusuf', 'Ozan', 'Baran', 'Efe', 'Alper', 'Onur', 'Serkan'], ['Yıldız', 'Kaya', 'Aydın', 'Öztürk', 'Çelik', 'Arslan', 'Doğan', 'Kılıç', 'Aksoy', 'Polat', 'Erdem', 'Kurt']],
  af: [['Kwame', 'Chidi', 'Ibrahima', 'Moussa', 'Emeka', 'Kofi', 'Samuel', 'Yaw', 'Cheikh', 'Ousmane', 'Tunde', 'Yannick', 'Serge', 'Abdoulaye'], ['Okonkwo', 'Diallo', 'Ndiaye', 'Asante', 'Eze', 'Adebayo', 'Sow', 'Owusu', 'Kouassi', 'Mbarga', 'Fofana', 'Ogunleye', 'Tchami', 'Amoah']],
  ar: [['Youssef', 'Hamza', 'Amine', 'Karim', 'Omar', 'Mahmoud', 'Ayoub', 'Tarek', 'Ziyad', 'Bilal', 'Mostafa', 'Ilyas'], ['El Idrissi', 'Benali', 'Haddad', 'Mansour', 'Ziani', 'Fathi', 'Saleh', 'Amrani', 'Naciri', 'Hassan', 'Kamal', 'Lahlou']],
  jp: [['Haruto', 'Ren', 'Sota', 'Yuto', 'Kaito', 'Riku', 'Daiki', 'Takumi', 'Shota', 'Kenta', 'Hiroki', 'Yuma'], ['Nakamura', 'Takeda', 'Fujimoto', 'Ishikawa', 'Matsuda', 'Kobayashi', 'Hayashi', 'Ogawa', 'Morita', 'Shimizu', 'Kondo', 'Sakamoto']],
  kr: [['Min-jun', 'Seo-jun', 'Ji-ho', 'Hyun-woo', 'Do-yun', 'Jae-won', 'Sung-min', 'Tae-yang', 'Woo-jin', 'Dong-hyun'], ['Kim', 'Lee', 'Park', 'Choi', 'Jung', 'Kang', 'Yoon', 'Jang', 'Lim', 'Han']],
};

type K = [string, string, KitPattern?, string?, string?];
interface Nation { id: string; name: string; short: string; region: string; names: string; rating: number; home: K; away: K; gk: K; gkp: KeeperPersonality; trim?: string; }
const N: Nation[] = [
  { id: 'fra', name: 'France', short: 'FRA', region: 'Europe', names: 'fr', rating: 90, home: ['#1d2a6b', '#ffffff', 'plain', '#ffffff', '#c8102e'], away: ['#f4f4f4', '#1d2a6b'], gk: ['#28d17c', '#0b3d24'], gkp: 'technical' },
  { id: 'bra', name: 'Brazil', short: 'BRA', region: 'South America', names: 'pt', rating: 90, home: ['#ffd400', '#00843d', 'plain', '#1546a0', '#ffffff'], away: ['#1546a0', '#ffd400'], gk: ['#111111', '#ffd400'], gkp: 'reflex' },
  { id: 'arg', name: 'Argentina', short: 'ARG', region: 'South America', names: 'es', rating: 90, home: ['#ffffff', '#75aadb', 'stripes', '#111111', '#ffffff'], away: ['#1b1f4b', '#75aadb'], gk: ['#ff6a00', '#222222'], gkp: 'unpredictable' },
  { id: 'esp', name: 'Spain', short: 'ESP', region: 'Europe', names: 'es', rating: 89, home: ['#c8102e', '#f1bf00', 'plain', '#1d2a6b', '#1d2a6b'], away: ['#f4f4f4', '#c8102e'], gk: ['#7b2ff7', '#ffffff'], gkp: 'technical' },
  { id: 'eng', name: 'England', short: 'ENG', region: 'Europe', names: 'en', rating: 88, home: ['#f7f7f7', '#1d2a6b', 'plain', '#1d2a6b', '#f7f7f7'], away: ['#c8102e', '#ffffff'], gk: ['#ffd400', '#111111'], gkp: 'reflex' },
  { id: 'ger', name: 'Germany', short: 'GER', region: 'Europe', names: 'de', rating: 87, home: ['#f7f7f7', '#111111', 'plain', '#111111', '#f7f7f7'], away: ['#111111', '#dd0000', 'chevron'], gk: ['#00d4ff', '#002a40'], gkp: 'technical' },
  { id: 'por', name: 'Portugal', short: 'POR', region: 'Europe', names: 'pt', rating: 87, home: ['#b5121b', '#0b6b3a', 'plain', '#0b6b3a', '#b5121b'], away: ['#f4f4f4', '#b5121b'], gk: ['#d5ff3f', '#1c1c1c'], gkp: 'aggressive' },
  { id: 'ned', name: 'Netherlands', short: 'NED', region: 'Europe', names: 'nl', rating: 86, home: ['#ff6c00', '#111111', 'plain', '#ff6c00', '#ff6c00'], away: ['#1d2a6b', '#ff6c00'], gk: ['#28d17c', '#111111'], gkp: 'reflex' },
  { id: 'ita', name: 'Italy', short: 'ITA', region: 'Europe', names: 'it', rating: 85, home: ['#1f5fb8', '#ffffff', 'plain', '#ffffff', '#1f5fb8'], away: ['#f4f4f4', '#1f5fb8'], gk: ['#111111', '#ff9f1c'], gkp: 'technical' },
  { id: 'bel', name: 'Belgium', short: 'BEL', region: 'Europe', names: 'nl', rating: 84, home: ['#c8102e', '#111111', 'plain', '#c8102e', '#c8102e'], away: ['#fdda24', '#111111'], gk: ['#7b2ff7', '#111111'], gkp: 'aggressive' },
  { id: 'cro', name: 'Croatia', short: 'CRO', region: 'Europe', names: 'sl', rating: 84, home: ['#ffffff', '#e2001a', 'stripes', '#ffffff', '#1d2a6b'], away: ['#1d2a6b', '#e2001a', 'pinstripe'], gk: ['#ffd400', '#111111'], gkp: 'reflex' },
  { id: 'uru', name: 'Uruguay', short: 'URU', region: 'South America', names: 'es', rating: 83, home: ['#75aadb', '#111111', 'plain', '#111111', '#111111'], away: ['#f4f4f4', '#75aadb'], gk: ['#ff4d6d', '#111111'], gkp: 'aggressive' },
  { id: 'mar', name: 'Morocco', short: 'MAR', region: 'Africa', names: 'ar', rating: 83, home: ['#c1272d', '#006233', 'plain', '#006233', '#c1272d'], away: ['#f4f4f4', '#c1272d'], gk: ['#111111', '#d5ff3f'], gkp: 'reflex' },
  { id: 'col', name: 'Colombia', short: 'COL', region: 'South America', names: 'es', rating: 82, home: ['#fcd116', '#003893', 'plain', '#003893', '#ffffff'], away: ['#003893', '#fcd116'], gk: ['#28d17c', '#0b3d24'], gkp: 'unpredictable' },
  { id: 'jpn', name: 'Japan', short: 'JPN', region: 'Asia', names: 'jp', rating: 81, home: ['#1a2b8c', '#ffffff', 'pinstripe', '#ffffff', '#1a2b8c'], away: ['#f4f4f4', '#1a2b8c'], gk: ['#ffd400', '#111111'], gkp: 'technical' },
  { id: 'den', name: 'Denmark', short: 'DEN', region: 'Europe', names: 'no', rating: 81, home: ['#c60c30', '#ffffff', 'plain', '#ffffff', '#c60c30'], away: ['#f4f4f4', '#c60c30'], gk: ['#111111', '#00d4ff'], gkp: 'technical' },
  { id: 'sui', name: 'Switzerland', short: 'SUI', region: 'Europe', names: 'de', rating: 80, home: ['#da291c', '#ffffff', 'plain', '#da291c', '#da291c'], away: ['#f4f4f4', '#da291c'], gk: ['#ffd400', '#222222'], gkp: 'technical' },
  { id: 'usa', name: 'United States', short: 'USA', region: 'North America', names: 'en', rating: 80, home: ['#f7f7f7', '#0a3161', 'plain', '#0a3161', '#f7f7f7'], away: ['#0a3161', '#b31942', 'hoops'], gk: ['#ff6a00', '#222222'], gkp: 'aggressive' },
  { id: 'mex', name: 'Mexico', short: 'MEX', region: 'North America', names: 'es', rating: 80, home: ['#006847', '#ffffff', 'plain', '#ffffff', '#ce1126'], away: ['#f4f4f4', '#006847'], gk: ['#ff2d55', '#111111'], gkp: 'unpredictable' },
  { id: 'sen', name: 'Senegal', short: 'SEN', region: 'Africa', names: 'af', rating: 80, home: ['#f7f7f7', '#00853f', 'plain', '#f7f7f7', '#f7f7f7'], away: ['#00853f', '#fdef42'], gk: ['#ffd400', '#111111'], gkp: 'reflex' },
  { id: 'aut', name: 'Austria', short: 'AUT', region: 'Europe', names: 'de', rating: 79, home: ['#ed2939', '#ffffff', 'plain', '#ffffff', '#ed2939'], away: ['#111111', '#ed2939'], gk: ['#28d17c', '#111111'], gkp: 'aggressive' },
  { id: 'kor', name: 'South Korea', short: 'KOR', region: 'Asia', names: 'kr', rating: 78, home: ['#cd2e3a', '#111111', 'plain', '#111111', '#cd2e3a'], away: ['#f4f4f4', '#0047a0'], gk: ['#ffd400', '#111111'], gkp: 'reflex' },
  { id: 'pol', name: 'Poland', short: 'POL', region: 'Europe', names: 'sl', rating: 78, home: ['#f7f7f7', '#dc143c', 'plain', '#dc143c', '#f7f7f7'], away: ['#dc143c', '#ffffff'], gk: ['#111111', '#43ff64'], gkp: 'technical' },
  { id: 'nor', name: 'Norway', short: 'NOR', region: 'Europe', names: 'no', rating: 78, home: ['#ba0c2f', '#00205b', 'plain', '#ffffff', '#00205b'], away: ['#f4f4f4', '#00205b'], gk: ['#ffd400', '#111111'], gkp: 'aggressive' },
  { id: 'tur', name: 'Türkiye', short: 'TUR', region: 'Europe', names: 'tr', rating: 78, home: ['#e30a17', '#ffffff', 'plain', '#e30a17', '#e30a17'], away: ['#f4f4f4', '#e30a17'], gk: ['#00d4ff', '#111111'], gkp: 'unpredictable' },
  { id: 'nga', name: 'Nigeria', short: 'NGA', region: 'Africa', names: 'af', rating: 78, home: ['#008751', '#ffffff', 'chevron', '#008751', '#008751'], away: ['#f4f4f4', '#008751'], gk: ['#ff9f1c', '#111111'], gkp: 'aggressive' },
  { id: 'civ', name: 'Ivory Coast', short: 'CIV', region: 'Africa', names: 'af', rating: 78, home: ['#f77f00', '#009e60', 'plain', '#ffffff', '#009e60'], away: ['#f4f4f4', '#f77f00'], gk: ['#111111', '#d5ff3f'], gkp: 'reflex' },
  { id: 'swe', name: 'Sweden', short: 'SWE', region: 'Europe', names: 'no', rating: 77, home: ['#fecc00', '#006aa7', 'plain', '#006aa7', '#fecc00'], away: ['#006aa7', '#fecc00'], gk: ['#111111', '#ff4d6d'], gkp: 'technical' },
  { id: 'ukr', name: 'Ukraine', short: 'UKR', region: 'Europe', names: 'sl', rating: 77, home: ['#ffd700', '#0057b7', 'plain', '#ffd700', '#ffd700'], away: ['#0057b7', '#ffd700'], gk: ['#28d17c', '#111111'], gkp: 'reflex' },
  { id: 'can', name: 'Canada', short: 'CAN', region: 'North America', names: 'en', rating: 77, home: ['#d52b1e', '#ffffff', 'plain', '#d52b1e', '#d52b1e'], away: ['#f4f4f4', '#d52b1e'], gk: ['#111111', '#ffd400'], gkp: 'aggressive' },
  { id: 'chi', name: 'Chile', short: 'CHI', region: 'South America', names: 'es', rating: 76, home: ['#d52b1e', '#0039a6', 'plain', '#0039a6', '#f7f7f7'], away: ['#f4f4f4', '#d52b1e'], gk: ['#ffd400', '#111111'], gkp: 'unpredictable' },
  { id: 'egy', name: 'Egypt', short: 'EGY', region: 'Africa', names: 'ar', rating: 76, home: ['#ce1126', '#ffffff', 'plain', '#f7f7f7', '#111111'], away: ['#f4f4f4', '#ce1126'], gk: ['#28d17c', '#111111'], gkp: 'technical' },
  { id: 'cmr', name: 'Cameroon', short: 'CMR', region: 'Africa', names: 'af', rating: 76, home: ['#007a5e', '#fcd116', 'plain', '#ce1126', '#fcd116'], away: ['#fcd116', '#007a5e'], gk: ['#111111', '#00d4ff'], gkp: 'aggressive' },
  { id: 'sco', name: 'Scotland', short: 'SCO', region: 'Europe', names: 'ga', rating: 75, home: ['#0a1f44', '#ffffff', 'plain', '#ffffff', '#0a1f44'], away: ['#f4f4f4', '#6a3a8c'], gk: ['#ffd400', '#111111'], gkp: 'reflex' },
  { id: 'gha', name: 'Ghana', short: 'GHA', region: 'Africa', names: 'af', rating: 75, home: ['#f7f7f7', '#111111', 'plain', '#f7f7f7', '#f7f7f7'], away: ['#ce1126', '#fcd116'], gk: ['#7b2ff7', '#111111'], gkp: 'unpredictable' },
  { id: 'aus', name: 'Australia', short: 'AUS', region: 'Oceania', names: 'en', rating: 75, home: ['#ffcd00', '#00843d', 'plain', '#00843d', '#ffcd00'], away: ['#00843d', '#ffcd00'], gk: ['#111111', '#ff4d6d'], gkp: 'technical' },
  { id: 'irl', name: 'Ireland', short: 'IRL', region: 'Europe', names: 'ga', rating: 73, home: ['#169b62', '#ffffff', 'plain', '#ffffff', '#169b62'], away: ['#f4f4f4', '#ff883e'], gk: ['#111111', '#ffd400'], gkp: 'aggressive' },
];

const kit = (k: K): Kit => ({ primary: k[0], secondary: k[1], pattern: k[2] ?? 'plain', shorts: k[3] ?? k[0], socks: k[4] ?? k[0] });

function build(s: Nation, i: number): TeamDef {
  const r = seeded(1000 + i * 77);
  const used = new Set<string>();
  const [F, L] = NAMES[s.names];
  const nm = () => {
    let n = '';
    do n = `${F[Math.floor(r() * F.length)]} ${L[Math.floor(r() * L.length)]}`; while (used.has(n));
    used.add(n);
    return n;
  };
  const nums = [9, 10, 7, 11, 8, 4, 6];
  const takers: PlayerDef[] = Array.from({ length: 5 }, (_, k) => ({
    name: nm(), number: nums[k], style: STYLES[Math.floor(r() * STYLES.length)],
    skill: Math.min(99, Math.round(s.rating - 6 + r() * 12)), look: look(r),
  }));
  const kl = look(r); kl.height = 1.04;
  const home = kit(s.home);
  // keeper: name first, then his level (same draws, in the same order, as before attributes existed);
  // age and attributes come from their own seed so no existing name or look changes
  const kName = nm();
  const level = Math.min(99, Math.round(s.rating - 3 + r() * 8));
  const age = rollAge(seeded(9000 + i * 131));
  const attrs = makeKeeperAttrs(level, s.gkp, age, 9500 + i * 131);
  return {
    id: s.id, name: s.name, short: s.short, city: s.region, rating: s.rating, nation: s.id,
    kit: home, away: kit(s.away), gkKit: kit(s.gk),
    badge: { shape: 'shield', pattern: 'plain', emblem: 'star', c1: home.primary, c2: home.secondary, c3: '#ffffff', flag: s.id },
    takers,
    keeper: { name: kName, number: 1, personality: s.gkp, skill: overall(attrs), look: kl, age, attrs },
  };
}

/** The national teams (sorted by rating). */
export const BASE_TEAMS: TeamDef[] = N.map(build);
export const nationById = (id: string) => BASE_TEAMS.find((t) => t.id === id);
