import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildRoleDeck,
  calculateBalanceScore,
  clampWolfCount,
  computeDefaultWolfCount,
  createConfigForPreset,
  MIN_PLAYERS,
} from '../src/engine/balancer.js';

describe('balancer', () => {
  it('computes standard wolf counts across player sizes', () => {
    assert.equal(computeDefaultWolfCount(4), 1);
    assert.equal(computeDefaultWolfCount(5), 1);
    assert.equal(computeDefaultWolfCount(6), 2);
    assert.equal(computeDefaultWolfCount(8), 2);
    assert.equal(computeDefaultWolfCount(9), 3);
    assert.equal(computeDefaultWolfCount(12), 4);
    assert.equal(computeDefaultWolfCount(16), 4);
  });

  it('rejects fewer than minimum players', () => {
    assert.throws(() => buildRoleDeck(MIN_PLAYERS - 1, createConfigForPreset('classic')));
  });

  it('builds balanced decks for classic, deluxe, and chaos presets', () => {
    const classic = buildRoleDeck(8, createConfigForPreset('classic'));
    assert.equal(classic.length, 8);
    assert.equal(classic.filter((r) => r === 'werewolf').length, 2);
    assert.equal(classic.filter((r) => r === 'villager').length, 2);

    const deluxe = buildRoleDeck(10, createConfigForPreset('deluxe'));
    assert.equal(deluxe.length, 10);
    assert.ok(deluxe.includes('seer'));
    assert.ok(deluxe.includes('diseased'));

    const chaos = buildRoleDeck(12, createConfigForPreset('chaos'));
    assert.equal(chaos.length, 12);
    assert.ok(chaos.includes('dire_wolf'));
    assert.ok(chaos.includes('fang_face'));
    assert.equal(typeof calculateBalanceScore(chaos), 'number');

    assert.equal(clampWolfCount(6, 10), 2);
    assert.equal(clampWolfCount(6, 0), 1);
  });

  it('supports turning off all optional roles', () => {
    const cfg = createConfigForPreset('classic');
    for (const key of Object.keys(cfg.enabledRoles) as Array<keyof typeof cfg.enabledRoles>) {
      cfg.enabledRoles[key] = false;
    }
    const deck = buildRoleDeck(6, cfg);
    assert.equal(deck.filter((r) => r === 'werewolf').length, 2);
    assert.equal(deck.filter((r) => r === 'villager').length, 4);
  });
});
