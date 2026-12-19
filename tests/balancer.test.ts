import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildRoleDeck,
  clampWolfCount,
  computeDefaultWolfCount,
  MIN_PLAYERS,
} from '../src/engine/balancer.js';
import { createDefaultRoleConfig } from '../src/engine/types.js';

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
    assert.throws(() => buildRoleDeck(MIN_PLAYERS - 1, createDefaultRoleConfig()));
  });

  it('builds balanced deck respecting toggles and wolf override', () => {
    const cfg = createDefaultRoleConfig();
    const deck8 = buildRoleDeck(8, cfg);
    assert.equal(deck8.length, 8);
    assert.equal(deck8.filter((r) => r === 'werewolf').length, 2);
    assert.equal(deck8.filter((r) => r === 'seer').length, 1);
    assert.equal(deck8.filter((r) => r === 'guard').length, 1);
    assert.equal(deck8.filter((r) => r === 'witch').length, 1);
    assert.equal(deck8.filter((r) => r === 'hunter').length, 1);
    assert.equal(deck8.filter((r) => r === 'villager').length, 2);

    const noSpecials = buildRoleDeck(6, { ...cfg, seer: false, guard: false, witch: false, hunter: false });
    assert.equal(noSpecials.filter((r) => r === 'werewolf').length, 2);
    assert.equal(noSpecials.filter((r) => r === 'villager').length, 4);

    assert.equal(clampWolfCount(6, 10), 2);
    assert.equal(clampWolfCount(6, 0), 1);
  });

  it('caps special roles when village slots are smaller than enabled specials', () => {
    const deck4 = buildRoleDeck(4, createDefaultRoleConfig());
    assert.equal(deck4.length, 4);
    assert.equal(deck4.filter((r) => r === 'werewolf').length, 1);
    assert.deepEqual(
      deck4.filter((r) => r !== 'werewolf'),
      ['seer', 'guard', 'witch'],
    );
  });
});
