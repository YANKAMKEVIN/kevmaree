import { describe, expect, it } from 'vitest';
import { checksum } from '../../src/save/checksum';
import { migrate, SaveVersionError } from '../../src/save/migrations';
import { BACKUP, deserialize, MemoryStore, SaveManager, serialize, SLOT } from '../../src/save/save';
import { STATE_VERSION } from '../../src/sim/world';
import { game, run } from './helpers';

describe('sauvegarde', () => {
  it('aller-retour fidèle', () => {
    const s = game(5);
    run(s, 20, { move: { x: 1, y: 0 } });
    const back = deserialize(serialize(s));
    const { events: _a, ...x } = s;
    const { events: _b, ...y } = back;
    expect(y).toEqual(x);
  });
  it('la partie reprend de façon identique après rechargement', () => {
    const a = game(8);
    run(a, 5);
    const b = deserialize(serialize(a));
    run(a, 30);
    run(b, 30);
    expect(b.rng).toEqual(a.rng);
    expect(b.players[0].thirst).toBeCloseTo(a.players[0].thirst);
  });
  it('détecte une sauvegarde altérée', () => {
    const txt = serialize(game());
    const env = JSON.parse(txt);
    env.data = env.data.replace('"bois":2', '"bois":999');
    expect(() => deserialize(JSON.stringify(env))).toThrow();
  });
  it('refuse un JSON invalide', () => {
    expect(() => deserialize('{pas du json')).toThrow();
    expect(() => deserialize(JSON.stringify({ format: 'autre' }))).toThrow();
  });
  it('migre une sauvegarde de prototype (v0)', () => {
    const s = game();
    const { events: _e, ...rest } = s;
    const v0: Record<string, unknown> = { ...JSON.parse(JSON.stringify(rest)), version: 0, inv: Object.entries(s.inv) };
    delete v0.stats;
    const m = migrate(v0);
    expect(m.version).toBe(STATE_VERSION);
    expect((m.inv as Record<string, number>).bois).toBe(2);
    expect(m.stats).toBeDefined();
  });
  it('refuse une version future', () => {
    expect(() => migrate({ version: STATE_VERSION + 1 })).toThrow(SaveVersionError);
  });
  it('gestionnaire : sauvegarde, sauvegarde de secours et chargement', () => {
    const store = new MemoryStore();
    const sm = new SaveManager(store);
    expect(sm.load()).toEqual({ ok: false, reason: 'empty' });
    const s = game();
    sm.save(s);
    s.inv.bois = 42;
    sm.save(s);
    expect(store.getItem(BACKUP)).not.toBeNull();
    const r = sm.load();
    expect(r.ok && r.state.inv.bois).toBe(42);
  });
  it('se replie sur la sauvegarde de secours si la principale est abîmée', () => {
    const store = new MemoryStore();
    const sm = new SaveManager(store);
    const s = game();
    sm.save(s);
    sm.save(s);
    store.setItem(SLOT, 'abîmé');
    const r = sm.load();
    expect(r.ok).toBe(true);
    expect(r.ok && r.fromBackup).toBe(true);
  });
  it('signale une sauvegarde irrécupérable', () => {
    const store = new MemoryStore();
    store.setItem(SLOT, 'x');
    expect(new SaveManager(store).load()).toEqual({ ok: false, reason: 'corrupt' });
  });
  it('signale une version trop récente sans planter', () => {
    const store = new MemoryStore();
    const data = JSON.stringify({ version: 99 });
    store.setItem(SLOT, JSON.stringify({ format: 'kevmaree', savedAt: 0, sum: checksum(data), data }));
    expect(new SaveManager(store).load()).toEqual({ ok: false, reason: 'version' });
  });
  it('un stockage plein ne fait pas planter', () => {
    const sm = new SaveManager({
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
      removeItem: () => {},
    });
    expect(sm.save(game())).toBe(false);
  });
  it('clear efface les deux emplacements', () => {
    const store = new MemoryStore();
    const sm = new SaveManager(store);
    sm.save(game());
    sm.save(game());
    sm.clear();
    expect(sm.hasSave()).toBe(false);
    expect(store.getItem(BACKUP)).toBeNull();
  });
  it('checksum stable', () => {
    expect(checksum('abc')).toBe(checksum('abc'));
    expect(checksum('abc')).not.toBe(checksum('abd'));
    expect(checksum('')).toHaveLength(8);
  });
});
