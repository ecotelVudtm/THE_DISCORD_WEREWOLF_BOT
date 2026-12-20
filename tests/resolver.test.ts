import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyDeathCascade, checkWinCondition, resolveNight } from '../src/engine/resolver.js';
import {
  assignPlayerRoleFlags,
  createEmptyNightActions,
  createPlayerState,
  type PlayerState,
  type RoleId,
} from '../src/engine/types.js';

function mk(id: string, name: string, role: RoleId): PlayerState {
  const p = createPlayerState(id, name);
  p.originalRole = role;
  assignPlayerRoleFlags(p, role);
  return p;
}

describe('resolver', () => {
  it('blocks both wolf kill and witch poison when priest blesses target', () => {
    const players = [
      mk('w1', 'Sói', 'werewolf'),
      mk('pr', 'Tu sĩ', 'priest'),
      mk('wi', 'Phù thủy', 'witch'),
      mk('v1', 'Dân', 'villager'),
    ];
    const actions = createEmptyNightActions();
    actions.wolfTargetId = 'v1';
    actions.priestTargetId = 'v1';
    actions.witchPoisonTargetId = 'v1';

    const res = resolveNight({
      players,
      actions,
      lastNightGuardTargetId: null,
      wolvesBlockedTonight: false,
      round: 1,
    });
    assert.equal(res.deaths.length, 0);
    assert.equal(res.savedByPriest, true);
    assert.equal(res.poisonedTargetId, null);
  });

  it('converts cursed instead of killing when bitten by wolves', () => {
    const players = [
      mk('w1', 'Sói', 'werewolf'),
      mk('c1', 'Bị nguyền', 'cursed'),
      mk('v1', 'Dân', 'villager'),
    ];
    const actions = createEmptyNightActions();
    actions.wolfTargetId = 'c1';

    const res = resolveNight({
      players,
      actions,
      lastNightGuardTargetId: null,
      wolvesBlockedTonight: false,
      round: 1,
    });
    assert.equal(res.deaths.length, 0);
    assert.equal(res.cursedConvertedId, 'c1');
  });

  it('blocks wolves next night when diseased dies to wolves', () => {
    const players = [
      mk('w1', 'Sói', 'werewolf'),
      mk('d1', 'Người bệnh', 'diseased'),
      mk('v1', 'Dân', 'villager'),
    ];
    const actions = createEmptyNightActions();
    actions.wolfTargetId = 'd1';

    const res1 = resolveNight({
      players,
      actions,
      lastNightGuardTargetId: null,
      wolvesBlockedTonight: false,
      round: 1,
    });
    assert.equal(res1.wolvesBlockedNextNight, true);

    actions.wolfTargetId = 'v1';
    const res2 = resolveNight({
      players,
      actions,
      lastNightGuardTargetId: null,
      wolvesBlockedTonight: true,
      round: 2,
    });
    assert.equal(res2.deaths.length, 0);
  });

  it('cascades lovers, dire wolf companion, apprentice seer, and doppelganger', () => {
    const players = [
      mk('s1', 'Tiên tri', 'seer'),
      mk('as', 'Tập sự', 'apprentice_seer'),
      mk('dw', 'Sói tuyết', 'dire_wolf'),
      mk('dp', 'Nhân bản', 'doppelganger'),
      mk('v1', 'Dân', 'villager'),
    ];
    const cascade = applyDeathCascade(
      players,
      [{ playerId: 's1', cause: 'werewolf' }],
      { lovers: ['s1', 'v1'], direWolfCompanionId: 'v1', doppelgangerTargetId: 's1' },
      1,
    );
    assert.deepEqual(
      cascade.allDeaths.map((d) => d.playerId).sort(),
      ['dw', 's1', 'v1'],
    );
    assert.equal(cascade.promotedApprenticeId, 'as');
    assert.equal(players.find((p) => p.id === 'as')?.role, 'seer');
    assert.equal(cascade.doppelgangerCopied?.newRole, 'seer');
    assert.equal(players.find((p) => p.id === 'dp')?.role, 'seer');
  });

  it('evaluates tanner, mixed lovers, hoodlum co-win, village, and werewolf', () => {
    const p = [
      mk('w1', 'Sói', 'werewolf'),
      mk('v1', 'Dân', 'villager'),
      mk('h1', 'Du côn', 'hoodlum'),
      mk('t1', 'Chán đời', 'tanner'),
    ];
    assert.equal(checkWinCondition(p, { tannerKilled: true }).winner, 'tanner');

    p[0]!.alive = true;
    p[1]!.alive = true;
    p[2]!.alive = false;
    p[3]!.alive = false;
    assert.equal(checkWinCondition(p, { lovers: ['w1', 'v1'] }).winner, 'lovers');

    // Hoodlum co-wins when alive and both targets dead
    p[0]!.alive = false;
    p[1]!.alive = false;
    p[2]!.alive = true;
    p[3]!.alive = true;
    const hw = checkWinCondition(p, { hoodlumTargets: ['w1', 'v1'] });
    assert.equal(hw.winner, 'village');
    assert.equal(hw.hoodlumWon, true);
  });
});
