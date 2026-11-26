import { CFG } from '../config';
import { contextAction, updateTask } from './actions';
import { updateDebris } from './debris';
import { updateHook } from './hook';
import type { Intent } from './intent';
import { updateDiscovery, updateSailing } from './islands';
import { RECIPES } from './items';
import { checkFooting, consume, movePlayer, separatePlayers, updateNeeds } from './players';
import { updatePredator } from './predator';
import { updatePlates } from './scenes';
import { updateStations } from './stations';
import type { GameState, Player } from './types';
import { updateWeather } from './weather';

function handleBuildKey(s: GameState, p: Player): void {
  if (s.mode !== 'sea' || p.state !== 'ok') return;
  if (p.buildSel === null) p.buildSel = 0;
  else if (p.buildSel >= RECIPES.length - 1) p.buildSel = null;
  else p.buildSel++;
}

function lose(s: GameState, reason: string): void {
  s.mode = 'lost';
  s.loseReason = reason;
  s.events.push({ type: 'lose', reason });
}

/** Un pas de simulation déterministe. `intents[i]` pilote le joueur i. */
export function step(s: GameState, intents: readonly [Intent, Intent], dt: number = CFG.step): void {
  s.events = [];
  if (s.mode === 'won' || s.mode === 'lost') return;
  s.time += dt;
  s.dayTime += dt / CFG.day.length;
  if (s.dayTime >= 1) {
    s.dayTime -= 1;
    s.day++;
  }
  s.raft.bob += dt;

  updateWeather(s, dt);
  updateSailing(s, dt);

  for (const p of s.players) {
    const it = intents[p.id];
    p.attackCd = Math.max(0, p.attackCd - dt);
    if (p.state !== 'down') {
      if (it.build) handleBuildKey(s, p);
      if (it.consume) {
        if (p.buildSel !== null) p.buildSel = null;
        else consume(s, p);
      }
    }
    movePlayer(s, p, it, dt);
    updateHook(s, p, it.hook, dt);
    const ctx = contextAction(s, p);
    p.hint = ctx?.hint ?? null;
    if (it.action && ctx?.run && !p.task) ctx.run();
    updateTask(s, p, dt);
    updateNeeds(s, p, dt);
  }

  separatePlayers(s);
  updateStations(s, dt);
  updateDebris(s, dt);
  updatePredator(s, dt);
  for (const p of s.players) checkFooting(s, p);
  updatePlates(s, dt);
  updateDiscovery(s);

  const [a, b] = s.players;
  if (s.mode === 'island' || s.mode === 'sea') {
    if (a.state === 'down' && b.state === 'down') lose(s, 'lose.both');
    else if (a.downedT > CFG.player.downedLimit || b.downedT > CFG.player.downedLimit) lose(s, 'lose.downed');
  }
}
