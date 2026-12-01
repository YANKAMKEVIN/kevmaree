import { describe, expect, it } from 'vitest';
import { guideLearned, guideStep, HAND_PATH } from '../../src/app/guide';
import { createGame } from '../../src/sim/world';
import { run, stepOnce } from './helpers';

describe('premier geste guidé (module pur)', () => {
  it('désigne le grappin au début d’une partie solo, tant que le geste n’est pas appris', () => {
    const s = createGame(1, false);
    expect(guideStep(s, false)).toBe('hook');
    expect(guideStep(s, true)).toBeNull();
    expect(guideStep(null, false)).toBeNull();
  });

  it('se tait à terre, sur une île, en construction ou pendant la charge', () => {
    const s = createGame(1, false);
    s.players[0].state = 'down';
    expect(guideStep(s, false)).toBeNull();
    s.players[0].state = 'ok';
    s.players[0].buildSel = 0;
    expect(guideStep(s, false)).toBeNull();
    s.players[0].buildSel = null;
    s.players[0].hookCharge = 0.1;
    expect(guideStep(s, false)).toBeNull();
    s.players[0].hookCharge = 0;
    s.mode = 'island';
    expect(guideStep(s, false)).toBeNull();
    s.mode = 'sea';
    s.players[0].ai = true;
    expect(guideStep(s, false)).toBeNull();
  });

  it('un toucher bref sur Grappin (un seul pas appuyé) lance le grappin : le geste est appris', () => {
    const s = createGame(1, false);
    s.predator.timer = 1e9;
    expect(guideLearned(s)).toBe(false);
    stepOnce(s, { hook: true });
    expect(guideLearned(s)).toBe(false);
    stepOnce(s);
    expect(s.players[0].hook).not.toBeNull();
    expect(guideLearned(s)).toBe(true);
    expect(guideStep(s, false)).toBeNull();
    expect(guideLearned(null)).toBe(false);
  });

  it('les prises de Maëlle (IA) ne comptent pas : seul le lancer de Lio apprend le geste', () => {
    const s = createGame(1, false);
    s.predator.timer = 1e9;
    s.stats.hooked = 5; // compteur d'équipe : ce que Maëlle a repêché
    run(s, 2);
    expect(guideLearned(s)).toBe(false);
    expect(guideStep(s, false)).toBe('hook');
  });

  it('la main est un chemin SVG fermé', () => {
    expect(HAND_PATH.startsWith('M')).toBe(true);
    expect(HAND_PATH.endsWith('z')).toBe(true);
  });
});
