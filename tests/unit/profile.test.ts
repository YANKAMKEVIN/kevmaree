import { describe, expect, it } from 'vitest';
import { loadProfile, migrateProfile, PROFILE_KEY, PROFILE_VERSION, recordWin, saveProfile } from '../../src/save/profile';
import { MemoryStore } from '../../src/save/save';

describe('profil de l’appareil (versionné)', () => {
  it('version 0 (aucun profil) : un nouveau joueur sera guidé, un joueur qui a une partie ne l’est pas', () => {
    expect(migrateProfile(null, false)).toEqual({ version: PROFILE_VERSION, guideDone: false, wins: 0, bestWin: null });
    expect(migrateProfile(null, true).guideDone).toBe(true);
    expect(migrateProfile([1, 2], false).guideDone).toBe(false);
  });

  it('un profil existant garde son drapeau, quelle que soit la sauvegarde ; les valeurs abîmées sont réparées', () => {
    expect(migrateProfile({ version: 1, guideDone: false }, true).guideDone).toBe(false);
    expect(migrateProfile({ version: 1, guideDone: true, wins: 2.7, bestWin: 640 }, false)).toEqual({ version: 1, guideDone: true, wins: 2, bestWin: 640 });
    expect(migrateProfile({ guideDone: 'oui', wins: -3, bestWin: Number.NaN }, false)).toEqual({ version: 1, guideDone: false, wins: 0, bestWin: null });
  });

  it('lecture et écriture, stockage illisible ou qui refuse toléré', () => {
    const store = new MemoryStore();
    const p = loadProfile(store, false);
    p.guideDone = true;
    expect(saveProfile(store, p)).toBe(true);
    expect(loadProfile(store, false).guideDone).toBe(true);
    store.setItem(PROFILE_KEY, '{abîmé');
    expect(loadProfile(store, false).guideDone).toBe(false);
    const full = { getItem: () => null, setItem: () => { throw new Error('plein'); }, removeItem: () => undefined };
    expect(saveProfile(full, p)).toBe(false);
  });

  it('victoires et record de durée', () => {
    const p = migrateProfile(null, false);
    expect(recordWin(p, 800)).toBe(true);
    expect(recordWin(p, 900)).toBe(false);
    expect(recordWin(p, 700)).toBe(true);
    expect(p).toMatchObject({ wins: 3, bestWin: 700 });
  });
});
