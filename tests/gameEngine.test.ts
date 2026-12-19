import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GameEngine } from '../src/engine/gameEngine.js';

function createConfiguredEngine(): GameEngine {
  const engine = new GameEngine('g1', 'u1');
  for (const [id, name] of [
    ['u1', 'An'],
    ['u2', 'Bình'],
    ['u3', 'Chi'],
    ['u4', 'Dũng'],
    ['u5', 'Em'],
    ['u6', 'Giang'],
  ] as const) {
    assert.equal(engine.addPlayer(id, name).ok, true);
  }
  assert.equal(engine.startGame().ok, true);
  return engine;
}

function assignDeterministicRoles(engine: GameEngine): void {
  const map: Record<string, 'werewolf' | 'seer' | 'guard' | 'witch' | 'hunter' | 'villager'> = {
    u1: 'werewolf',
    u2: 'werewolf',
    u3: 'seer',
    u4: 'guard',
    u5: 'witch',
    u6: 'hunter',
  };
  for (const p of engine.players) {
    const r = map[p.id]!;
    p.role = r;
    p.alive = true;
    p.healPotion = r === 'witch';
    p.poisonPotion = r === 'witch';
  }
}

describe('GameEngine', () => {
  it('runs full online loop with wolf consensus, guard repeat block, seer, witch, defense, and judgement', () => {
    const engine = createConfiguredEngine();
    assignDeterministicRoles(engine);

    // Split wolf vote does not lock
    assert.equal(engine.submitWolfVote('u1', 'u3').data?.locked, false);
    // Unanimous locks
    assert.equal(engine.submitWolfVote('u2', 'u3').data?.locked, true);
    assert.equal(engine.isNightMainComplete(), false);

    assert.equal(engine.submitGuardProtect('u4', 'u3').ok, true);
    const seerRes = engine.submitSeerInspect('u3', 'u1');
    assert.equal(seerRes.ok, true);
    assert.equal(seerRes.data?.aura, 'werewolf');
    assert.equal(engine.isNightMainComplete(), true);

    const nm = engine.finalizeNightMain();
    assert.equal(nm.nextPhase, 'NIGHT_WITCH');

    // Witch skips heal and poisons u2 (wolf)
    assert.equal(engine.submitWitchDecision('u5', false, 'u2').ok, true);
    const nightRes = engine.finalizeNight();
    assert.equal(nightRes.savedByGuard, true);
    assert.equal(nightRes.poisonedTargetId, 'u2');
    assert.equal(engine.getPlayer('u2')?.alive, false);
    assert.equal(engine.getPlayer('u5')?.poisonPotion, false);
    assert.equal(engine.phase, 'DAY_DISCUSSION');

    // Nomination -> Defense -> Judgement
    engine.startNomination();
    for (const voter of ['u3', 'u4', 'u5', 'u6']) {
      assert.equal(engine.submitNominationVote(voter, 'u1').ok, true);
    }
    assert.equal(engine.submitNominationVote('u1', 'u3').ok, true);
    const nom = engine.finalizeNomination();
    assert.equal(nom.accusedId, 'u1');
    assert.equal(engine.phase, 'DAY_DEFENSE');

    engine.startJudgement();
    // Accused cannot judge self
    assert.equal(engine.submitJudgementVote('u1', 'innocent').ok, false);
    for (const judge of ['u3', 'u4', 'u5', 'u6']) {
      assert.equal(engine.submitJudgementVote(judge, 'guilty').ok, true);
    }
    const judgeRes = engine.finalizeJudgement();
    assert.equal(judgeRes.lynched, true);
    assert.equal(judgeRes.winner, 'village');
    assert.equal(engine.phase, 'ENDED');
  });

  it('rejects consecutive guard target and handles hunter clutch shot', () => {
    const engine = createConfiguredEngine();
    assignDeterministicRoles(engine);
    engine.getPlayer('u2')!.alive = false;
    engine.getPlayer('u5')!.alive = false;

    engine.submitWolfVote('u1', 'u6');
    engine.submitGuardProtect('u4', 'u3');
    engine.submitSeerInspect('u3', 'u4');
    const nm = engine.finalizeNightMain();
    assert.equal(nm.nextPhase, 'HUNTER_SHOT');
    assert.equal(engine.hunterPendingId, 'u6');

    // Hunter kills last wolf -> village wins
    const shot = engine.submitHunterShot('u6', 'u1');
    assert.equal(shot.ok, true);
    assert.equal(shot.data?.winner, 'village');
    assert.equal(engine.phase, 'ENDED');
  });

  it('skips to night on nomination tie', () => {
    const engine = createConfiguredEngine();
    assignDeterministicRoles(engine);
    engine.phase = 'DAY_NOMINATION';
    engine.round = 1;
    engine.submitNominationVote('u1', 'u3');
    engine.submitNominationVote('u2', 'u3');
    engine.submitNominationVote('u3', 'u1');
    engine.submitNominationVote('u4', 'u1');
    const summary = engine.finalizeNomination();
    assert.equal(summary.tie, true);
    assert.equal(summary.accusedId, null);
    assert.equal(engine.phase, 'NIGHT_MAIN');
    assert.equal(engine.round, 2);
  });
});
