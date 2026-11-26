import { ITEM_IDS, type Inventory, type IslandKind, type ItemId, type StationKind } from './types';

export interface FoodValue {
  hunger: number;
  thirst: number;
}

export const FOOD: Partial<Record<ItemId, FoodValue>> = {
  eau: { hunger: 0, thirst: 40 },
  coco: { hunger: 18, thirst: 16 },
  poisson_grille: { hunger: 38, thirst: 0 },
  baie: { hunger: 10, thirst: 6 },
  poisson: { hunger: 12, thirst: -6 },
};

/** Ordre de préférence quand on mange. */
export const FOOD_ORDER: readonly ItemId[] = ['poisson_grille', 'coco', 'baie', 'poisson'];
export const DRINK_ORDER: readonly ItemId[] = ['eau', 'coco'];

/** Offrandes à déposer sur l'autel de chaque île avant d'activer les dalles. */
export const OFFERINGS: Record<IslandKind, Partial<Inventory>> = {
  palmes: { coco: 2, fibre: 2 },
  recifs: { poisson: 3, bois: 2 },
  braise: { pierre: 4, ferraille: 2 },
  phare: { coco: 3, fibre: 2 },
};

export type RecipeId = 'plancher' | StationKind;

export interface Recipe {
  id: RecipeId;
  cost: Partial<Inventory>;
  /** 'adjacent' : nouvelle case devant le joueur ; 'here' : station sur la case occupée. */
  place: 'adjacent' | 'here';
  unique?: boolean;
}

export const RECIPES: readonly Recipe[] = [
  { id: 'plancher', cost: { bois: 2, fibre: 1 }, place: 'adjacent' },
  { id: 'collecteur', cost: { bois: 4, fibre: 2 }, place: 'here' },
  { id: 'voile', cost: { bois: 6, fibre: 4, ferraille: 1 }, place: 'here', unique: true },
  { id: 'brasero', cost: { bois: 3, ferraille: 2 }, place: 'here' },
  { id: 'filet', cost: { bois: 3, fibre: 3 }, place: 'here' },
  { id: 'lanterne', cost: { bois: 2, fibre: 1, ferraille: 1 }, place: 'here' },
];

export function emptyInventory(): Inventory {
  const inv = {} as Inventory;
  for (const id of ITEM_IDS) inv[id] = 0;
  return inv;
}

export function canAfford(inv: Inventory, cost: Partial<Inventory>): boolean {
  return (Object.keys(cost) as ItemId[]).every((k) => inv[k] >= (cost[k] ?? 0));
}

export function pay(inv: Inventory, cost: Partial<Inventory>): boolean {
  if (!canAfford(inv, cost)) return false;
  for (const k of Object.keys(cost) as ItemId[]) inv[k] -= cost[k] ?? 0;
  return true;
}

export function addItems(inv: Inventory, items: Partial<Inventory>): void {
  for (const k of Object.keys(items) as ItemId[]) inv[k] += items[k] ?? 0;
}

export function recipeById(id: RecipeId): Recipe {
  const r = RECIPES.find((x) => x.id === id);
  if (!r) throw new Error(`Recette inconnue : ${id}`);
  return r;
}
