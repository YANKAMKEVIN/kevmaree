import { describe, expect, it } from 'vitest';
import { runBot } from '../../src/ai/autoplay';
import { createMemory, think, type AiMemory } from '../../src/ai/brain';
import { nextBuild } from '../../src/ai/build';
import { idleIntent, type Intent } from '../../src/sim/intent';
import { knockDown } from '../../src/sim/players';
import { step } from '../../src/sim/step';
import type { GameState } from '../../src/sim/types';
import { game } from './helpers';

/** Fait jouer `who` par l'IA pendant `seconds` ; l'autre joueur reste immobile. */
function drive(s: GameState, who: 0 | 1, mem: AiMemory, seconds: number, until?: (s: GameState) => boolean): void {
  const idle = idleIntent();
  for (let i = 0; i < seconds * 60 && !until?.(s); i++) {
    const it = think(s, s.players[who], mem);
    const intents: [Intent, Intent] = who === 0 ? [it, idle] : [idle, it];
    step(s, intents);
  }
}

describe('IA coéquipière', () => {
  it('ne fait rien quand elle est à terre ou que la partie est finie', () => {
    const s = game();
    knockDown(s, s.players[0]);
    expect(think(s, s.players[0], createMemory('lead'))).toEqual(idleIntent());
    const w = game();
    w.mode = 'won';
    expect(think(w, w.players[1], createMemory('help'))).toEqual(idleIntent());
  });

  it('en mer, elle relève l’équipier à terre', () => {
    const s = game();
    s.players[1].pos = { x: 60, y: 0 };
    knockDown(s, s.players[1]);
    drive(s, 0, createMemory('lead'), 15, (st) => st.players[1].state !== 'down');
    expect(s.players[1].state).not.toBe('down');
    expect(s.stats.revives).toBe(1);
  });

  it('tombée à l’eau, elle regagne le radeau', () => {
    const s = game();
    s.players[0].pos = { x: 260, y: 0 };
    s.players[0].state = 'swim';
    drive(s, 0, createMemory('lead'), 20, (st) => st.players[0].state === 'ok');
    expect(s.players[0].state).toBe('ok');
  });

  it('elle mange ou boit quand elle a faim et soif', () => {
    const s = game();
    s.players[1].thirst = 20;
    s.players[1].hunger = 20;
    const before = s.stats.eaten;
    drive(s, 1, createMemory('help'), 3, (st) => st.stats.eaten > before);
    expect(s.stats.eaten).toBeGreaterThan(before);
  });

  it('anti-blocage : si elle veut avancer sans bouger, elle contourne', () => {
    const s = game();
    const m = createMemory('lead');
    s.players[0].thirst = 100;
    s.players[0].hunger = 100;
    let wanted = false;
    for (let i = 0; i < 120; i++) {
      const it = think(s, s.players[0], m); // aucun pas de simulation : la position ne change pas
      if (Math.hypot(it.move.x, it.move.y) > 0.5) wanted = true;
    }
    if (wanted) expect(m.sideStep + m.stuckT).toBeGreaterThan(0);
    expect(m.lastPos).toEqual(s.players[0].pos);
    expect(m.lastPos).not.toBe(s.players[0].pos);
  });

  it('suit le plan de construction : collecteur d’eau puis voile', () => {
    const s = game();
    expect(nextBuild(s)).toBe('collecteur');
    const k = Object.keys(s.raft.tiles).find((t) => !s.raft.tiles[t]!.station)!;
    s.raft.tiles[k]!.station = { kind: 'collecteur', timer: 0, ready: 0, cooking: 0, caught: [] };
    expect(nextBuild(s)).toBe('voile');
  });

  it('sur une île, elle relève l’équipier à terre', () => {
    const s = runBot(3, { stopWhen: (st) => st.mode === 'island' }).state;
    expect(s.mode).toBe('island');
    s.players[1].pos = { x: s.players[0].pos.x + 40, y: s.players[0].pos.y };
    knockDown(s, s.players[1]);
    drive(s, 0, createMemory('lead'), 15, (st) => st.players[1].state !== 'down');
    expect(s.players[1].state).toBe('ok');
  });

  it('sur une île avec un humain, l’IA prend la dalle libre', () => {
    const s = runBot(1, { stopWhen: (st) => st.mode === 'island' && !!st.scene?.offered && !st.scene.solved }).state;
    const sc = s.scene!;
    expect(sc.offered).toBe(true);
    s.players[0].ai = false; // Lio devient humain et se tient sur la dalle 0
    s.players[0].pos = { ...sc.plates[0]! };
    const mem = createMemory('help');
    drive(s, 1, mem, 20, (st) => !!st.scene?.solved);
    const d1 = Math.hypot(s.players[1].pos.x - sc.plates[1]!.x, s.players[1].pos.y - sc.plates[1]!.y);
    expect(sc.solved || d1 < 30).toBe(true);
    expect(sc.solved).toBe(true); // les deux dalles tenues ensemble résolvent l'énigme
  });
});
