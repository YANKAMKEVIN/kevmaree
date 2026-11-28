import { describe, expect, it } from 'vitest';
import { runBot } from '../../src/ai/autoplay';
import { checksum } from '../../src/save/checksum';
import { migrate } from '../../src/save/migrations';
import { BACKUP, deserialize, isIntact, MemoryStore, SaveManager, serialize, SLOT, type KVStore } from '../../src/save/save';
import { validate } from '../../src/save/validate';
import { STATE_VERSION } from '../../src/sim/world';
import { game, run } from './helpers';

/** Emballe des données arbitraires dans une enveloppe valide (somme de contrôle correcte). */
function wrap(data: unknown): string {
  const txt = JSON.stringify(data);
  return JSON.stringify({ format: 'kevmaree', savedAt: 0, sum: checksum(txt), data: txt });
}

function plain(seed = 1): Record<string, unknown> {
  const { events: _e, ...rest } = game(seed);
  return JSON.parse(JSON.stringify(rest)) as Record<string, unknown>;
}

/** Stockage qui lève une exception sur l'opération choisie (navigation privée, quota, iframe…). */
class FlakyStore extends MemoryStore {
  failGet = false;
  failSet: (k: string) => boolean = () => false;
  override getItem(k: string) {
    if (this.failGet) throw new Error('SecurityError');
    return super.getItem(k);
  }
  override setItem(k: string, v: string) {
    if (this.failSet(k)) throw new Error('QuotaExceededError');
    super.setItem(k, v);
  }
}

describe('sauvegarde : enveloppes et corruption', () => {
  it.each([
    ['null', 'null'],
    ['nombre', '42'],
    ['tableau', '[]'],
    ['chaîne vide', ''],
    ['JSON tronqué', serialize(game()).slice(0, 80)],
  ])('refuse une enveloppe « %s »', (_n, txt) => {
    expect(() => deserialize(txt)).toThrow();
    expect(isIntact(txt)).toBe(false);
  });

  it('refuse des données qui ne sont pas un objet', () => {
    expect(() => deserialize(wrap(null))).toThrow();
    expect(() => deserialize(wrap([1, 2]))).toThrow();
    expect(() => deserialize(wrap('texte'))).toThrow();
  });

  it('isIntact accepte une vraie sauvegarde et rejette null', () => {
    expect(isIntact(serialize(game()))).toBe(true);
    expect(isIntact(null)).toBe(false);
  });

  it('les événements du pas en cours ne sont pas sauvegardés', () => {
    const s = game();
    s.events.push({ type: 'thunder' } as never);
    const back = deserialize(serialize(s));
    expect(back.events).toEqual([]);
    expect(JSON.parse(JSON.parse(serialize(s)).data).events).toBeUndefined();
  });
});

describe('sauvegarde : validation structurelle', () => {
  it('une partie neuve est valide', () => {
    expect(validate(plain())).toBe(true);
  });

  const breakers: [string, (d: Record<string, unknown>) => void][] = [
    ['graine manquante', (d) => delete d.seed],
    ['temps NaN devenu null', (d) => (d.time = null)],
    ['mode inconnu', (d) => (d.mode = 'espace')],
    ['inventaire négatif', (d) => ((d.inv as Record<string, number>).bois = -1)],
    ['inventaire incomplet', (d) => delete (d.inv as Record<string, number>).eau],
    ['un seul joueur', (d) => (d.players as unknown[]).pop()],
    ['joueur sans position', (d) => delete (d.players as Record<string, unknown>[])[0]!.pos],
    ['santé non finie', (d) => ((d.players as Record<string, unknown>[])[1]!.health = null)],
    ['joueurs inversés', (d) => (d.players as unknown[]).reverse()],
    ['radeau vide', (d) => ((d.raft as Record<string, unknown>).tiles = {})],
    ['îles absentes', (d) => delete d.islands],
    ['météo absente', (d) => delete d.weather],
    ['sur une île sans scène', (d) => ((d.mode = 'island'), (d.scene = null))],
    ['générateur aléatoire absent', (d) => delete d.rng],
  ];
  it.each(breakers)('rejette : %s', (_n, breakIt) => {
    const d = plain();
    breakIt(d);
    expect(validate(d)).toBe(false);
    expect(() => deserialize(wrap(d))).toThrow();
  });

  it('une sauvegarde prise sur une île se recharge', () => {
    const r = runBot(2, { maxMinutes: 90, stopWhen: (s) => s.mode === 'island' });
    expect(r.state.mode).toBe('island');
    const back = deserialize(serialize(r.state));
    expect(back.scene).not.toBeNull();
    run(back, 2);
  });
});

describe('sauvegarde : migrations', () => {
  it('v0 sans fragments ni statistiques reçoit des valeurs par défaut', () => {
    const d = plain();
    delete d.fragments;
    delete d.stats;
    d.version = 0;
    const m = migrate(d);
    expect(m.fragments).toEqual([]);
    expect(m.stats).toMatchObject({ hooked: 0, built: 0 });
    expect(m.version).toBe(STATE_VERSION);
  });

  it('v0 avec un inventaire déjà sous forme d’objet est conservé', () => {
    const d = plain();
    d.version = 0;
    const m = migrate(d);
    expect(m.inv).toEqual(d.inv);
    expect(validate(m)).toBe(true);
  });

  it('une sauvegarde v0 complète se charge de bout en bout', () => {
    const d = plain();
    d.version = 0;
    d.inv = Object.entries(d.inv as Record<string, number>);
    const s = deserialize(wrap(d));
    expect(s.version).toBe(STATE_VERSION);
    expect(s.inv.bois).toBe(2);
  });

  it('sans numéro de version, la sauvegarde est traitée comme v0', () => {
    const d = plain();
    delete d.version;
    expect(migrate(d).version).toBe(STATE_VERSION);
  });
});

describe('sauvegarde : stockage capricieux', () => {
  it('une sauvegarde principale abîmée n’écrase pas la bonne copie de secours', () => {
    const store = new MemoryStore();
    const sm = new SaveManager(store);
    const s = game();
    s.inv.bois = 7;
    sm.save(s);
    sm.save(s); // la copie de secours contient bois = 7
    store.setItem(SLOT, '{abîmé');
    s.inv.bois = 9;
    expect(sm.save(s)).toBe(true);
    expect(isIntact(store.getItem(BACKUP))).toBe(true);
    store.setItem(SLOT, 'encore abîmé');
    const r = sm.load();
    expect(r.ok && r.fromBackup && r.state.inv.bois).toBe(7);
  });

  it('stockage plein : libère la copie de secours puis réessaie', () => {
    const store = new FlakyStore();
    const sm = new SaveManager(store);
    sm.save(game());
    sm.save(game());
    let first = true;
    store.failSet = (k) => {
      if (k === SLOT && first) {
        first = false;
        return true;
      }
      return k === BACKUP;
    };
    const s = game();
    s.inv.bois = 33;
    expect(sm.save(s)).toBe(true);
    expect(store.getItem(BACKUP)).toBeNull();
    const r = sm.load();
    expect(r.ok && r.state.inv.bois).toBe(33);
  });

  it('lecture impossible : load, hasSave et clear ne lèvent rien', () => {
    const store = new FlakyStore();
    const sm = new SaveManager(store);
    store.failGet = true;
    expect(sm.load()).toEqual({ ok: false, reason: 'empty' });
    expect(sm.hasSave()).toBe(false);
    expect(() => sm.clear()).not.toThrow();
  });

  it('la copie de secours illisible ne fait pas planter le chargement', () => {
    const store = new MemoryStore();
    store.setItem(SLOT, 'abîmé');
    let reads = 0;
    const sneaky: KVStore = {
      getItem: (k) => {
        if (k === BACKUP || reads++ > 0) throw new Error('SecurityError');
        return store.getItem(k);
      },
      setItem: () => {},
      removeItem: () => {},
    };
    expect(new SaveManager(sneaky).load()).toEqual({ ok: false, reason: 'corrupt' });
  });

  it('une rotation impossible n’empêche pas l’écriture principale', () => {
    const store = new FlakyStore();
    const sm = new SaveManager(store);
    sm.save(game());
    store.failSet = (k) => k === BACKUP;
    expect(sm.save(game())).toBe(true);
  });

  it('suppression impossible : clear ne lève rien', () => {
    const sm = new SaveManager({
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {
        throw new Error('nope');
      },
    });
    expect(() => sm.clear()).not.toThrow();
  });

  it('un état impossible à sérialiser renvoie false au lieu de planter', () => {
    const s = game();
    (s as unknown as { loop: unknown }).loop = s;
    expect(new SaveManager(new MemoryStore()).save(s)).toBe(false);
  });
});
