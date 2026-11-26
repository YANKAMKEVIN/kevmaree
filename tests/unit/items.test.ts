import { describe, expect, it } from 'vitest';
import { addItems, canAfford, emptyInventory, FOOD, OFFERINGS, pay, RECIPES, recipeById } from '../../src/sim/items';
import { ITEM_IDS, STATION_KINDS } from '../../src/sim/types';

describe('objets et recettes', () => {
  it('inventaire vide complet', () => {
    const inv = emptyInventory();
    for (const id of ITEM_IDS) expect(inv[id]).toBe(0);
  });
  it('payer retire le coût seulement si abordable', () => {
    const inv = emptyInventory();
    inv.bois = 2;
    inv.fibre = 1;
    expect(canAfford(inv, { bois: 2, fibre: 1 })).toBe(true);
    expect(pay(inv, { bois: 3 })).toBe(false);
    expect(inv.bois).toBe(2);
    expect(pay(inv, { bois: 2, fibre: 1 })).toBe(true);
    expect(inv.bois).toBe(0);
  });
  it('addItems additionne', () => {
    const inv = emptyInventory();
    addItems(inv, { coco: 2, eau: 1 });
    addItems(inv, { coco: 1 });
    expect(inv.coco).toBe(3);
  });
  it('chaque station a une recette', () => {
    for (const k of STATION_KINDS) expect(recipeById(k).place).toBe('here');
    expect(recipeById('plancher').place).toBe('adjacent');
    expect(() => recipeById('inconnu' as never)).toThrow();
  });
  it('les recettes coûtent quelque chose', () => {
    for (const r of RECIPES) expect(Object.values(r.cost).reduce((a, b) => a + (b ?? 0), 0)).toBeGreaterThan(0);
  });
  it('la nourriture nourrit ou désaltère', () => {
    for (const f of Object.values(FOOD)) expect(f!.hunger + f!.thirst).toBeGreaterThan(0);
  });
  it('chaque île a une offrande', () => {
    for (const k of ['palmes', 'recifs', 'braise', 'phare'] as const) expect(Object.keys(OFFERINGS[k]).length).toBeGreaterThan(0);
  });
});
