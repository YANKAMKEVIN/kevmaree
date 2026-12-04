import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast, type Deficiency, deltaE, hex, simulate } from '../support/vision';

/** Toutes les feuilles de l'habillage « Bois flotté et cordages », dans l'ordre de `src/styles.css`. */
const DIR = new URL('../../src/ui/habillage/', import.meta.url);
const css = readdirSync(DIR)
  .filter((f) => f.endsWith('.css'))
  .map((f) => readFileSync(new URL(f, DIR), 'utf8'))
  .join('\n');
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

describe('palette de la planche', () => {
  it('reprend les quatre couleurs de la direction « Bois flotté et cordages »', () => {
    expect(token('mer')).toEqual(hex('#27445C'));
    expect(token('gilet')).toEqual(hex('#F47A20'));
    expect(token('bois')).toEqual(hex('#A9A59C'));
    expect(token('toile')).toEqual(hex('#EDE6D6'));
  });
});

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('une seule couleur d’action, l’orange gilet, lettrée à l’encre', () => {
    expect(contrast(token('encre'), token('gilet'))).toBeGreaterThanOrEqual(4.5);
    expect(rule('.btn.primary')).toContain('--teinte: var(--gilet)');
    expect(rule('.btn.big')).toMatch(/font-size: (2\d|[3-9]\d)px/);
  });

  it('encre sur bois, bois blanchi, toile et gilet ; jamais noir sur blanc pur', () => {
    for (const bg of ['bois', 'bois-clair', 'toile', 'gilet']) expect(contrast(token('encre'), token(bg)), `encre sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    for (const bg of ['toile', 'bois-clair']) expect(contrast(token('rouille'), token(bg)), `rouille sur ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(css).not.toMatch(/--toile:\s*#fff(fff)?\b/i);
    expect(css).not.toMatch(/--encre:\s*#000(000)?\b/i);
  });

  it('titre peint sur l’enseigne goudronnée et flèche du vent lisibles', () => {
    for (const fg of ['toile', 'gilet']) expect(contrast(token(fg), token('coque')), `${fg} sur coque`).toBeGreaterThanOrEqual(4.5);
    expect(rule('.wind')).toContain('color: var(--encre)');
  });
});

describe('palette : jamais la couleur seule', () => {
  const bars = { santé: token('jauge-sante'), faim: token('jauge-faim'), soif: token('jauge-soif') };

  it('les trois cordes restent distinctes dans chaque daltonisme (ΔE ≥ 10)', () => {
    const pairs = [['santé', 'faim'], ['santé', 'soif'], ['faim', 'soif']] as const;
    for (const d of ['protanopie', 'deutéranopie', 'tritanopie'] as Deficiency[]) {
      for (const [a, b] of pairs) expect(deltaE(simulate(bars[a], d), simulate(bars[b], d)), `${a} / ${b} en ${d}`).toBeGreaterThanOrEqual(10);
    }
  });

  it('chaque corde a aussi son tressage, une ressource manquante est barrée', () => {
    const angles = (sel: string) => [...rule(sel).matchAll(/repeating-linear-gradient\((\d+)deg/g)].map((m) => m[1]);
    expect(angles('.bar-health i')).toEqual(['118']);
    expect(angles('.bar-hunger i')).toEqual(['45', '135']);
    expect(angles('.bar-thirst i')).toEqual(['90']);
    expect(rule('.cost.miss')).toContain('line-through');
  });
});
