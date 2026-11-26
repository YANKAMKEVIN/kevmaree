import { CFG } from '../config';
import { add, dist, lerp, norm, scale, sub } from '../core/vec';
import { collectDebris } from './debris';
import { hurtPredator, predatorHead } from './predator';
import type { GameState, Player } from './types';

export function heavy(kind: string): boolean {
  return kind === 'coffre';
}

/**
 * Gestion du grappin : maintenir pour charger (portée), relâcher pour lancer.
 * Le grappin accroche le premier débris rencontré et le ramène vers le joueur.
 */
export function updateHook(s: GameState, p: Player, held: boolean, dt: number): void {
  p.hookCd = Math.max(0, p.hookCd - dt);
  if (s.mode !== 'sea' || p.state === 'down' || p.state === 'swim') {
    releaseHook(s, p);
    p.hookCharge = 0;
    return;
  }
  if (!p.hook) {
    if (held && p.hookCd === 0 && p.buildSel === null) {
      p.hookCharge = Math.min(CFG.hook.chargeTime, p.hookCharge + dt);
    } else if (p.hookCharge > 0) {
      const k = p.hookCharge / CFG.hook.chargeTime;
      p.hook = {
        pos: { ...p.pos },
        dir: norm(p.facing),
        range: lerp(CFG.hook.minRange, CFG.hook.maxRange, k),
        travelled: 0,
        phase: 'out',
        debrisId: null,
      };
      p.hookCharge = 0;
      p.task = null;
      s.events.push({ type: 'hookThrow', p: p.id });
    }
    return;
  }
  const h = p.hook;
  if (h.phase === 'out') {
    const stepLen = CFG.hook.speedOut * dt;
    h.pos = add(h.pos, scale(h.dir, stepLen));
    h.travelled += stepLen;
    // Prédateur ?
    const pr = s.predator;
    if (pr.mode !== 'absent' && pr.mode !== 'flee' && dist(predatorHead(pr), h.pos) < 40) {
      hurtPredator(s, CFG.hook.predatorDamage);
      h.phase = 'back';
      return;
    }
    for (const d of s.debris) {
      if (dist(d.pos, h.pos) < CFG.hook.catchRadius) {
        h.debrisId = d.id;
        if (!d.hookedBy.includes(p.id)) d.hookedBy.push(p.id);
        h.phase = 'back';
        s.events.push({ type: 'hookCatch', p: p.id, kind: d.kind });
        break;
      }
    }
    if (h.travelled >= h.range) h.phase = 'back';
    return;
  }
  // Retour
  const d = h.debrisId !== null ? s.debris.find((x) => x.id === h.debrisId) : undefined;
  if (h.debrisId !== null && !d) {
    h.debrisId = null; // ramassé par l'autre joueur
  }
  if (d && d.hookedBy[0] !== p.id) {
    // Grappin secondaire : il aide à tirer mais suit le débris.
    h.pos = { ...d.pos };
    return;
  }
  let speed: number = CFG.hook.speedBack;
  if (d && heavy(d.kind)) speed = d.hookedBy.length >= 2 ? CFG.hook.heavyBackDuo : CFG.hook.heavyBackSolo;
  const toP = sub(p.pos, h.pos);
  const l = Math.hypot(toP.x, toP.y);
  const stepLen = Math.min(l, speed * dt);
  h.pos = add(h.pos, scale(norm(toP), stepLen));
  if (d) {
    d.pos = { ...h.pos };
    // Un coffre tiré par deux grappins : les deux crochets suivent le coffre.
    for (const other of s.players) {
      if (other !== p && other.hook && other.hook.debrisId === d.id) other.hook.pos = { ...d.pos };
    }
  }
  if (l < 26) {
    if (d) collectDebris(s, d, p.id);
    for (const other of s.players) if (other.hook && d && other.hook.debrisId === d.id) other.hook.debrisId = null;
    p.hook = null;
    p.hookCd = CFG.hook.cooldown;
  }
}

export function releaseHook(s: GameState, p: Player): void {
  if (!p.hook) return;
  const id = p.hook.debrisId;
  if (id !== null) {
    const d = s.debris.find((x) => x.id === id);
    if (d) d.hookedBy = d.hookedBy.filter((x) => x !== p.id);
  }
  p.hook = null;
}
