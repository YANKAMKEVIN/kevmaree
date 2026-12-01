import { describe, expect, it } from 'vitest';
import { fmtTime, nextGoal, performanceLine, WIN_TITLES, winTitle } from '../../src/app/praise';
import { t } from '../../src/i18n/fr';
import { createGame } from '../../src/sim/world';

function won(seed: number, time = 754) {
  const s = createGame(seed, false);
  s.mode = 'won';
  s.time = time;
  s.day = 3;
  s.stats.hooked = 41;
  s.stats.built = 9;
  return s;
}

describe('fin de traversée (module pur)', () => {
  it('6 à 8 titres de victoire, tous différents, qui varient d’une partie à l’autre', () => {
    expect(WIN_TITLES.length).toBeGreaterThanOrEqual(6);
    expect(WIN_TITLES.length).toBeLessThanOrEqual(8);
    expect(new Set(WIN_TITLES).size).toBe(WIN_TITLES.length);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) seen.add(winTitle(won(seed, 600 + seed * 13)));
    expect(seen.size).toBeGreaterThanOrEqual(5);
    for (const title of seen) expect(WIN_TITLES).toContain(title);
  });

  it('la phrase nomme la performance : durée, jour, débris et constructions', () => {
    const line = performanceLine(won(4));
    expect(line).toContain('12 min 34');
    expect(line).toContain('jour 3');
    expect(line).toContain('41 débris repêchés');
    expect(line).toContain('9 constructions');
    const s = won(4);
    s.stats.built = 0;
    s.stats.hooked = 1;
    expect(performanceLine(s)).toContain('1 débris repêché');
    expect(performanceLine(s)).not.toContain('construction');
  });

  it('l’échec est court et dit pourquoi', () => {
    const s = createGame(2, true);
    s.mode = 'lost';
    s.loseReason = 'lose.downed';
    expect(performanceLine(s)).toBe(t('lose.downed'));
    s.loseReason = null;
    expect(performanceLine(s)).toBe(t('lose.both'));
  });

  it('la prochaine récompense : record, record à battre, ou prochain cap après un échec', () => {
    const s = won(5);
    expect(nextGoal(s, null)).toMatch(/plus vite/);
    expect(nextGoal(s, { record: true, best: 754, wins: 1 })).toBe('Nouveau record : 12 min 34. Saurez-vous faire mieux ?');
    expect(nextGoal(s, { record: false, best: 600, wins: 3 })).toBe('Record à battre : 10 min 00. 3ᵉ traversée réussie.');
    const lost = createGame(5, false);
    lost.mode = 'lost';
    expect(nextGoal(lost, null)).toBe('Prochain cap : l’île des Palmes.');
    lost.islands.find((i) => i.id === 'palmes')!.done = true;
    lost.fragments = ['palmes'];
    expect(nextGoal(lost, null)).toBe('Prochain cap : l’île aux Récifs. Vous aviez 1 fragment sur 3.');
    for (const i of lost.islands) i.done = true;
    expect(nextGoal(lost, null)).toContain('le Phare d’Aube');
  });

  it('format des durées', () => {
    expect(fmtTime(0)).toBe('0 min 00');
    expect(fmtTime(125.9)).toBe('2 min 05');
  });
});
