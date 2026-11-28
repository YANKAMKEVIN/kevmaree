import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const MAX_LINES = 400;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('structure du code', () => {
  it(`aucun fichier source ne dépasse ${MAX_LINES} lignes (pas de fichier-dieu)`, () => {
    const big = files('src')
      .map((f) => ({ f, n: readFileSync(f, 'utf8').split('\n').length }))
      .filter((x) => x.n > MAX_LINES);
    expect(big).toEqual([]);
  });

  it('la simulation ne dépend ni du DOM ni du rendu', () => {
    for (const f of files('src/sim')) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/from '\.\.\/(render|ui|audio|input|app)\//);
      expect(src, f).not.toMatch(/\b(document|window|localStorage|requestAnimationFrame)\./);
    }
  });
});
