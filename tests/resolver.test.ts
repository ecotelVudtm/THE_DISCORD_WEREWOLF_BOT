import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkWinCondition, resolveNight } from '../src/engine/resolver.js';
import { createEmptyNightActions, type PlayerState } from '../src/engine/types.js';

function makePlayers(): PlayerState[] {
  return [
    { id: 'w1', displayName: 'Sói A', role: 'werewolf', alive: true, healPotion: false, poisonPotion: false },
    { id: 'g1', displayName: 'Bảo vệ', role: 'guard', alive: true, healPotion: false, poisonPotion: false },
    { id: 'wi', displayName: 'Phù thủy', role: 'witch', alive: true, healPotion: true, poisonPotion: true },
    { id: 'h1', displayName: 'Thợ săn', role: 'hunter', alive: true, healPotion: false, poisonPotion: false },
    { id: 'v1', displayName: 'Dân 1', role: 'villager', alive: true, healPotion: false, poisonPotion: false },
  ];
}

describe('resolver', () => {
  it('kills wolf target when unguarded and unhealed', () => {
    const players = makePlayers();
    const actions = createEmptyNightActions();
    actions.wolfTargetId = 'v1';

    const res = resolveNight(players, actions, null, 1);
    assert.deepEqual(res.deaths, [{ playerId: 'v1', cause: 'werewolf' }]);
    assert.match(res.narrationScript, /Dân 1/);
  });

  it('blocks wolf kill with guard or witch heal and handles double save', () => {
    const players = makePlayers();
    const actions = createEmptyNightActions();
    actions.wolfTargetId = 'v1';
    actions.guardTargetId = 'v1';
    actions.witchHealUsed = true;

    const res = resolveNight(players, actions, null, 1);
    assert.equal(res.deaths.length, 0);
    assert.equal(res.savedByGuard, true);
    assert.equal(res.savedByWitch, true);
    assert.match(res.narrationScript, /bình yên/);
  });

  it('ignores consecutive guard protection on same target', () => {
    const players = makePlayers();
    const actions = createEmptyNightActions();
    actions.wolfTargetId = 'v1';
    actions.guardTargetId = 'v1';

    const res = resolveNight(players, actions, 'v1', 2);
    assert.deepEqual(res.deaths, [{ playerId: 'v1', cause: 'werewolf' }]);
    assert.equal(res.savedByGuard, false);
  });

  it('applies witch poison bypassing guard and triggers hunter', () => {
    const players = makePlayers();
    const actions = createEmptyNightActions();
    actions.wolfTargetId = 'v1';
    actions.guardTargetId = 'h1';
    actions.witchPoisonTargetId = 'h1';

    const res = resolveNight(players, actions, null, 1);
    assert.equal(res.deaths.length, 2);
    assert.equal(res.hunterTriggeredId, 'h1');
  });

  it('deduplicates wolf target and poison target on same player', () => {
    const players = makePlayers();
    const actions = createEmptyNightActions();
    actions.wolfTargetId = 'v1';
    actions.witchPoisonTargetId = 'v1';

    const res = resolveNight(players, actions, null, 1);
    assert.equal(res.deaths.length, 1);
    assert.equal(res.deaths[0]!.playerId, 'v1');
    assert.equal(res.deaths[0]!.cause, 'poison');
  });

  it('evaluates village, werewolf, draw, and ongoing win states', () => {
    const p1 = makePlayers();
    assert.equal(checkWinCondition(p1), null);

    p1[0]!.alive = false;
    assert.equal(checkWinCondition(p1), 'village');

    const p2 = makePlayers();
    p2[2]!.alive = false;
    p2[3]!.alive = false;
    p2[4]!.alive = false;
    assert.equal(checkWinCondition(p2), 'werewolf');

    const p3 = makePlayers().map((p) => ({ ...p, alive: false }));
    assert.equal(checkWinCondition(p3), 'draw');
  });
});
