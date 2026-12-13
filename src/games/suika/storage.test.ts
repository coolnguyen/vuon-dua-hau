import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_TIER } from './constants';
import { loadSuikaRecord, saveSuikaRecord } from './storage';

test('reads existing Suika records and never lowers the saved best', () => {
  const key = 'vuon_dua_hau_record_v1';
  const data = new Map([[key, JSON.stringify({
    bestScore: 1234, bestTier: 7, gamesPlayed: 3, watermelonsCreated: 0,
  })]]);
  const localStorage = {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => data.set(name, value),
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } });
  try {
    assert.equal(loadSuikaRecord().bestScore, 1234);
    saveSuikaRecord({ bestScore: 20, bestTier: 1, gamesPlayed: 4 });
    assert.deepEqual(JSON.parse(data.get(key)!), {
      bestScore: 1234, bestTier: 7, gamesPlayed: 4, watermelonsCreated: 0,
    });
    saveSuikaRecord({ bestScore: 2000, bestTier: 99 });
    assert.equal(loadSuikaRecord().bestTier, MAX_TIER);
    data.set(key, 'malformed');
    assert.equal(loadSuikaRecord().bestScore, 2000);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});
