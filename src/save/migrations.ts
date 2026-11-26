import { STATE_VERSION } from '../sim/world';

type Json = Record<string, unknown>;

/**
 * Chaque migration transforme une sauvegarde de version N en version N+1.
 * La version 0 correspond aux sauvegardes du prototype (inventaire sous forme de liste).
 */
export const MIGRATIONS: Record<number, (d: Json) => Json> = {
  0: (d) => {
    const out: Json = { ...d, version: 1 };
    if (Array.isArray(d.inv)) {
      const inv: Record<string, number> = {};
      for (const entry of d.inv as [string, number][]) inv[entry[0]] = entry[1];
      out.inv = inv;
    }
    if (!out.stats) out.stats = { hooked: 0, fish: 0, repelled: 0, built: 0, eaten: 0, revives: 0 };
    if (!Array.isArray(out.fragments)) out.fragments = [];
    return out;
  },
};

export class SaveVersionError extends Error {}

export function migrate(data: Json): Json {
  let d = data;
  let v = typeof d.version === 'number' ? d.version : 0;
  if (v > STATE_VERSION) throw new SaveVersionError(`Sauvegarde d'une version plus récente (${v})`);
  while (v < STATE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) throw new SaveVersionError(`Aucune migration depuis la version ${v}`);
    d = m(d);
    v = d.version as number;
  }
  return d;
}
