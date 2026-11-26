import type { RngState } from '../core/rng';
import type { Vec } from '../core/vec';

export const ITEM_IDS = [
  'bois',
  'fibre',
  'ferraille',
  'coco',
  'poisson',
  'poisson_grille',
  'eau',
  'pierre',
  'baie',
] as const;
export type ItemId = (typeof ITEM_IDS)[number];
export type Inventory = Record<ItemId, number>;

export const STATION_KINDS = ['collecteur', 'brasero', 'filet', 'voile', 'lanterne'] as const;
export type StationKind = (typeof STATION_KINDS)[number];

export interface Station {
  kind: StationKind;
  /** Minuterie générique (production, cuisson). */
  timer: number;
  /** Stock produit prêt à récupérer (eau, objets du filet, poissons cuits). */
  ready: number;
  /** Poissons crus en cuisson (brasero). */
  cooking: number;
  /** Objets attrapés par le filet. */
  caught: ItemId[];
}

export interface Tile {
  hp: number;
  station: Station | null;
}

export type PlayerState = 'ok' | 'swim' | 'down';

export interface Hook {
  pos: Vec;
  dir: Vec;
  range: number;
  travelled: number;
  phase: 'out' | 'back';
  debrisId: number | null;
}

export type PlayerTask =
  | { kind: 'fish'; t: number; node?: number }
  | { kind: 'revive'; t: number }
  | null;

export interface Player {
  id: 0 | 1;
  pos: Vec;
  vel: Vec;
  facing: Vec;
  hunger: number;
  thirst: number;
  health: number;
  state: PlayerState;
  downedT: number;
  hook: Hook | null;
  hookCharge: number;
  hookCd: number;
  attackCd: number;
  task: PlayerTask;
  /** Index de recette sélectionné quand le menu de construction est ouvert, sinon null. */
  buildSel: number | null;
  /** Bulle de contexte calculée à chaque pas (pour l'interface). */
  hint: string | null;
  ai: boolean;
}

export type DebrisKind = 'bois' | 'fibre' | 'ferraille' | 'coco' | 'baril' | 'coffre';

export interface Debris {
  id: number;
  kind: DebrisKind;
  pos: Vec;
  vel: Vec;
  bob: number;
  hookedBy: number[];
}

export type PredatorMode = 'absent' | 'approach' | 'circle' | 'bite' | 'flee';

export interface Predator {
  mode: PredatorMode;
  pos: Vec;
  heading: number;
  hp: number;
  timer: number;
  orbit: number;
  target: string | null; // clé de case ou "p0"/"p1"
  hurtT: number;
}

export type WeatherKind = 'calme' | 'brise' | 'pluie' | 'orage' | 'brume';

export interface Weather {
  kind: WeatherKind;
  prev: WeatherKind;
  /** 0..1 : progression de la transition depuis `prev`. */
  blend: number;
  t: number;
  duration: number;
  windDir: number;
  windTarget: number;
  wind: number;
  waveT: number;
  flash: number;
}

export type IslandKind = 'palmes' | 'recifs' | 'braise' | 'phare';

export interface Island {
  id: IslandKind;
  pos: Vec;
  radius: number;
  discovered: boolean;
  visited: boolean;
  done: boolean;
}

export type NodeKind = 'palmier' | 'rocher' | 'buisson' | 'coffre' | 'mare';

export interface ResourceNode {
  id: number;
  kind: NodeKind;
  pos: Vec;
  uses: number;
  cd: number;
}

export type Ground = 0 | 1 | 2 | 3 | 4; // 0 eau, 1 sable, 2 herbe, 3 roche, 4 lave

export interface IslandScene {
  islandId: IslandKind;
  w: number;
  h: number;
  ground: Ground[];
  nodes: ResourceNode[];
  plates: [Vec, Vec];
  altar: Vec;
  dock: Vec;
  plateT: number;
  offered: boolean;
  solved: boolean;
}

export type Mode = 'sea' | 'island' | 'won' | 'lost';

export type GameEvent =
  | { type: 'hookThrow'; p: number }
  | { type: 'hookCatch'; p: number; kind: DebrisKind }
  | { type: 'collect'; p: number; items: Partial<Inventory>; pos?: Vec }
  | { type: 'build'; what: string; pos: Vec }
  | { type: 'splash'; pos: Vec }
  | { type: 'eat'; p: number; item: ItemId }
  | { type: 'hit'; pos: Vec }
  | { type: 'predatorAppear' }
  | { type: 'predatorFlee' }
  | { type: 'tileBroken'; pos: Vec }
  | { type: 'wave'; dir: Vec }
  | { type: 'thunder' }
  | { type: 'weather'; kind: WeatherKind }
  | { type: 'fish'; p: number; ok: boolean }
  | { type: 'down'; p: number }
  | { type: 'revive'; p: number }
  | { type: 'discover'; island: IslandKind }
  | { type: 'dock'; island: IslandKind }
  | { type: 'undock' }
  | { type: 'fragment'; island: IslandKind }
  | { type: 'toast'; text: string }
  | { type: 'openMap'; p: number }
  | { type: 'offer'; island: IslandKind }
  | { type: 'harvest'; p: number; node: NodeKind; pos: Vec }
  | { type: 'win' }
  | { type: 'lose'; reason: string };

export interface Stats {
  hooked: number;
  fish: number;
  repelled: number;
  built: number;
  eaten: number;
  revives: number;
}

export interface GameState {
  version: number;
  seed: number;
  rng: RngState;
  time: number;
  dayTime: number; // 0..1
  day: number;
  mode: Mode;
  coop: boolean;
  raft: {
    tiles: Record<string, Tile>;
    world: Vec;
    vel: Vec;
    target: IslandKind | null;
    bob: number;
  };
  players: [Player, Player];
  debris: Debris[];
  debrisT: number;
  predator: Predator;
  weather: Weather;
  islands: Island[];
  scene: IslandScene | null;
  inv: Inventory;
  fragments: IslandKind[];
  stats: Stats;
  nextId: number;
  loseReason: string | null;
  /** Événements produits pendant le dernier pas (rendu, audio) : non sauvegardés. */
  events: GameEvent[];
}
