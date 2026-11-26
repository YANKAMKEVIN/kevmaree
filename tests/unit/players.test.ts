import { describe, expect, it } from 'vitest';
import { CFG } from '../../src/config';
import { chooseConsumable, consume, damagePlayer, knockDown, separatePlayers } from '../../src/sim/players';
import { key, tileAt } from '../../src/sim/raft';
import { game, run, stepOnce } from './helpers';

describe('joueurs', () => {
  it('se déplacent sur le radeau', () => {
    const s = game();
    const x0 = s.players[0].pos.x;
    run(s, 0.3, { move: { x: 1, y: 0 } });
    expect(s.players[0].pos.x).toBeGreaterThan(x0 + 10);
  });
  it('ne quittent pas le radeau en marchant', () => {
    const s = game();
    run(s, 3, { move: { x: 1, y: 0 } });
    expect(s.players[0].state).toBe('ok');
    expect(s.players[0].pos.x).toBeLessThan(CFG.tile * 1.5 + 1);
  });
  it('tombent à l’eau si la case disparaît, puis remontent', () => {
    const s = game();
    const p = s.players[0];
    p.pos = { x: 64, y: 0 };
    delete s.raft.tiles[key(1, 0)];
    stepOnce(s);
    expect(p.state).toBe('swim');
    run(s, 1.5, { move: { x: -1, y: 0 } });
    expect(p.state).toBe('ok');
  });
  it('faim et soif diminuent avec le temps', () => {
    const s = game();
    const h = s.players[0].hunger;
    const t = s.players[0].thirst;
    run(s, 10);
    expect(s.players[0].hunger).toBeLessThan(h);
    expect(s.players[0].thirst).toBeLessThan(t);
  });
  it('la soif baisse moins vite sous la pluie', () => {
    const a = game();
    const b = game();
    b.weather.kind = 'pluie';
    b.weather.duration = 1e9;
    a.weather.duration = 1e9;
    run(a, 20);
    run(b, 20);
    expect(b.players[0].thirst).toBeGreaterThan(a.players[0].thirst);
  });
  it('sans eau ni nourriture la santé chute', () => {
    const s = game();
    s.players[0].hunger = 0;
    s.players[0].thirst = 0;
    run(s, 5);
    expect(s.players[0].health).toBeLessThan(100);
  });
  it('choisit de boire quand la soif est plus forte', () => {
    const s = game();
    const p = s.players[0];
    p.thirst = 10;
    p.hunger = 80;
    expect(chooseConsumable(s, p)).toBe('eau');
    p.thirst = 80;
    p.hunger = 10;
    expect(chooseConsumable(s, p)).toBe('coco');
  });
  it('consommer applique les effets et décompte', () => {
    const s = game();
    const p = s.players[0];
    p.thirst = 10;
    expect(consume(s, p)).toBe('eau');
    expect(p.thirst).toBe(50);
    expect(s.inv.eau).toBe(0);
  });
  it('rien à manger : message', () => {
    const s = game();
    s.inv.coco = 0;
    s.inv.eau = 0;
    expect(consume(s, s.players[0])).toBeNull();
    expect(s.events.some((e) => e.type === 'toast')).toBe(true);
  });
  it('touche consommer via l’intention', () => {
    const s = game();
    s.players[0].thirst = 20;
    stepOnce(s, { consume: true });
    expect(s.inv.eau).toBe(0);
  });
  it('à terre puis relevé par l’équipier', () => {
    const s = game();
    const [a, b] = s.players;
    knockDown(s, a);
    b.pos = { x: a.pos.x + 30, y: a.pos.y };
    stepOnce(s, {}, { action: true });
    expect(b.task?.kind).toBe('revive');
    run(s, CFG.player.reviveTime + 0.2);
    expect(a.state).toBe('ok');
    expect(s.stats.revives).toBe(1);
  });
  it('les deux à terre : défaite', () => {
    const s = game();
    knockDown(s, s.players[0]);
    knockDown(s, s.players[1]);
    stepOnce(s);
    expect(s.mode).toBe('lost');
    expect(s.loseReason).toBe('lose.both');
  });
  it('à terre trop longtemps : défaite', () => {
    const s = game();
    knockDown(s, s.players[0]);
    s.players[1].pos = { x: 60, y: 60 };
    run(s, CFG.player.downedLimit + 1);
    expect(s.mode).toBe('lost');
  });
  it('les dégâts mettent à terre à zéro', () => {
    const s = game();
    damagePlayer(s, s.players[1], 200);
    expect(s.players[1].state).toBe('down');
  });
  it('bouger annule la pêche', () => {
    const s = game();
    const p = s.players[0];
    p.task = { kind: 'fish', t: 0 };
    stepOnce(s, { move: { x: 1, y: 0 } });
    expect(p.task).toBeNull();
  });
});

describe('séparation des joueurs', () => {
  it('deux naufragés au même endroit sont écartés sans quitter le radeau', () => {
    const s = game();
    s.players[0].pos = { x: 10, y: 10 };
    s.players[1].pos = { x: 10, y: 10 };
    for (let i = 0; i < 30; i++) separatePlayers(s);
    const d = Math.hypot(s.players[0].pos.x - s.players[1].pos.x, s.players[0].pos.y - s.players[1].pos.y);
    expect(d).toBeGreaterThan(CFG.player.radius * 1.5);
    for (const p of s.players) expect(tileAt(s.raft.tiles, p.pos)).not.toBeNull();
  });
});
