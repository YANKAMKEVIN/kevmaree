import { CFG } from '../config';
import { weighted } from '../core/rng';
import type { GameState, ItemId, Station } from './types';

export function updateStations(s: GameState, dt: number): void {
  const rain = s.weather.kind === 'pluie' || s.weather.kind === 'orage';
  for (const t of Object.values(s.raft.tiles)) {
    const st = t.station;
    if (!st) continue;
    switch (st.kind) {
      case 'collecteur':
        if (st.ready < CFG.stations.collectorMax) {
          st.timer += dt * (rain ? CFG.stations.collectorRainMult : 1);
          if (st.timer >= CFG.stations.collectorEvery) {
            st.timer = 0;
            st.ready++;
          }
        }
        break;
      case 'brasero':
        if (st.cooking > 0) {
          st.timer += dt;
          if (st.timer >= CFG.stations.cookTime) {
            st.timer = 0;
            st.cooking--;
            st.ready++;
          }
        }
        break;
      case 'filet':
        if (s.mode === 'sea' && st.caught.length < CFG.stations.netMax) {
          st.timer += dt;
          if (st.timer >= CFG.stations.netEvery) {
            st.timer = 0;
            st.caught.push(
              weighted<ItemId>(s.rng, [
                ['bois', 4],
                ['fibre', 4],
                ['poisson', 3],
                ['ferraille', 1],
                ['coco', 1],
              ]),
            );
          }
        }
        break;
      default:
        break;
    }
  }
}

/** Récupère le contenu d'une station ; renvoie les objets obtenus. */
export function harvestStation(s: GameState, st: Station): Partial<Record<ItemId, number>> {
  const got: Partial<Record<ItemId, number>> = {};
  if (st.kind === 'collecteur' && st.ready > 0) {
    got.eau = st.ready;
    st.ready = 0;
  } else if (st.kind === 'brasero' && st.ready > 0) {
    got.poisson_grille = st.ready;
    st.ready = 0;
  } else if (st.kind === 'filet' && st.caught.length > 0) {
    for (const it of st.caught) got[it] = (got[it] ?? 0) + 1;
    st.caught = [];
  }
  for (const k of Object.keys(got) as ItemId[]) s.inv[k] += got[k]!;
  return got;
}

export function canCook(s: GameState, st: Station): boolean {
  return st.kind === 'brasero' && s.inv.poisson > 0 && st.cooking + st.ready < CFG.stations.brazierMax;
}

export function startCooking(s: GameState, st: Station): number {
  let n = 0;
  while (canCook(s, st)) {
    s.inv.poisson--;
    st.cooking++;
    n++;
  }
  return n;
}
