import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, type Deficiency, deltaE, hex, simulate } from '../support/vision';

const css = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');
const token = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1]!);
};
const rule = (sel: string): string => {
  const i = css.indexOf(`${sel} {`);
  if (i < 0) throw new Error(`règle introuvable : ${sel}`);
  return css.slice(i, css.indexOf('}', i));
};
const firstHex = (sel: string): ReturnType<typeof hex> => hex(rule(sel).match(/#[0-9a-fA-F]{6}/)![0]);
const WHITE = hex('#ffffff');

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('une seule couleur d’action, assez sombre pour son texte blanc', () => {
    for (const k of ['action', 'action-deep']) expect(contrast(WHITE, token(k)), k).toBeGreaterThanOrEqual(4.5);
    expect(rule('.btn.primary')).toContain('var(--action)');
    expect(rule('.btn.big')).toMatch(/font-size: (2\d|[3-9]\d)px/);
  });

  it('brun-bleu sur papier crème, jamais noir sur blanc pur', () => {
    for (const bg of ['paper', 'paper-2', 'foam']) {
      for (const fg of ['ink', 'ocean', 'coral-ink']) expect(contrast(token(fg), token(bg)), `${fg} sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(css).not.toMatch(/--paper:\s*#fff(fff)?\b/i);
    expect(css).not.toMatch(/--ink:\s*#000(000)?\b/i);
  });

  it('textes clairs sur la nuit et flèche du vent lisibles', () => {
    for (const fg of ['foam', 'gold']) expect(contrast(token(fg), token('deep')), fg).toBeGreaterThanOrEqual(4.5);
    expect(contrast(firstHex('.wind'), token('paper'))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('palette : jamais la couleur seule', () => {
  const bars = { santé: firstHex('.bar-health i'), faim: hex(rule('.bar-hunger i').match(/linear-gradient\(90deg, (#[0-9a-fA-F]{6})/)![1]!), soif: hex(rule('.bar-thirst i').match(/linear-gradient\(90deg, (#[0-9a-fA-F]{6})/)![1]!) };

  it('les trois jauges restent distinctes dans chaque daltonisme (ΔE ≥ 10)', () => {
    const pairs = [['santé', 'faim'], ['santé', 'soif'], ['faim', 'soif']] as const;
    for (const d of ['protanopie', 'deutéranopie', 'tritanopie'] as Deficiency[]) {
      for (const [a, b] of pairs) expect(deltaE(simulate(bars[a], d), simulate(bars[b], d)), `${a} / ${b} en ${d}`).toBeGreaterThanOrEqual(10);
    }
  });

  it('chaque jauge a aussi son motif, une ressource manquante est barrée', () => {
    expect(rule('.bar-hunger i')).toContain('repeating-linear-gradient(135deg');
    expect(rule('.bar-thirst i')).toContain('repeating-linear-gradient(90deg');
    expect(rule('.bar-health i')).not.toContain('repeating');
    expect(rule('.cost.miss')).toContain('line-through');
  });
});
