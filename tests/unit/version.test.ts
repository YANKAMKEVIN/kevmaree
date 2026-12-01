import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n/fr';
import { VERSION } from '../../src/native/version';

const json = (f: string) => JSON.parse(readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')) as { version: string; packages: Record<string, { version: string }> };

describe('version', () => {
  it('une seule version partout : package.json, package-lock.json et écran titre', () => {
    const v = json('package.json').version;
    expect(v).toBe('1.2.0');
    const lock = json('package-lock.json');
    expect(lock.version).toBe(v);
    expect(lock.packages['']!.version).toBe(v);
    expect(VERSION).toBe(v);
    expect(t('game.version', { v: VERSION })).toBe(`Kevmarée v${v}`);
  });
});
