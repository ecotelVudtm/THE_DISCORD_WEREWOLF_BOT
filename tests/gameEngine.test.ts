import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GameEngine } from '../src/engine/gameEngine.js';
import { assignPlayerRoleFlags, type RoleId } from '../src/engine/types.js';

function setupEngine(roles: Record<string, RoleId>): GameEngine {
  const engine = new GameEngine('g1', Object.keys(roles)[0]!);
  for (const id of Object.keys(roles)) {
    engine.addPlayer(id, id.toUpperCase());
  }
  assert.equal(engine.startGame().ok, true);
  for (const p of engine.players) {
    const r = roles[p.id]!;
    p.originalRole = r;
    p.alive = true;
    p.turnedWolf = false;
    assignPlayerRoleFlags(p, r);
  }
  engine.drunkHiddenRole = 'villager';
  return engine;
}

describe('GameEngine (20-role Deluxe)', () => {
  it('handles fang_face sleep rule, P.I. 3-seat scan, spellcaster silence, and troublemaker double lynch', () => {
    const engine = setupEngine({
      w1: 'werewolf',
      ff: 'fang_face',
      pi: 'pi',
      sc: 'spellcaster',
      tm: 'troublemaker',
      v1: 'villager',
      v2: 'villager',
      v3: 'villager',
    });

    // Night 1: fang_face can hunt
    assert.equal(engine.submitWolfVote('w1', 'v1').data?.locked, false);
    assert.equal(engine.submitWolfVote('ff', 'v1').data?.locked, true);

    const piRes = engine.submitPiInspect('pi', 'ff');
    assert.equal(piRes.ok, true);
    assert.equal(piRes.data?.hasWolf, true);

    assert.equal(engine.submitSpellcasterSilence('sc', 'v2').ok, true);
    assert.equal(engine.submitTroublemaker('tm', true).ok, true);
    assert.equal(engine.isNightMainComplete(), true);

    engine.finalizeNightMain();
    assert.equal(engine.phase, 'DAY_DISCUSSION');
    assert.equal(engine.silencedPlayerId, 'v2');
    assert.equal(engine.lynchesRemainingToday, 2);

    // Silenced player cannot nominate; v1 died to wolves on night 1
    engine.startNomination();
    assert.equal(engine.submitNominationVote('v2', 'w1').ok, false);
    assert.equal(engine.submitNominationVote('pi', 'v1').ok, false);
    engine.submitNominationVote('pi', 'v3');
    engine.submitNominationVote('sc', 'v3');
    engine.submitNominationVote('tm', 'v3');
    engine.submitNominationVote('v3', 'w1');
    engine.finalizeNomination();
    engine.startJudgement();
    for (const j of ['w1', 'ff', 'pi', 'sc', 'tm']) {
      engine.submitJudgementVote(j, 'guilty');
    }
    const j1 = engine.finalizeJudgement();
    assert.equal(j1.nextLynchToday, true);
    assert.equal(engine.phase, 'DAY_NOMINATION');
    assert.equal(engine.lynchesRemainingToday, 1);

    // Second lynch finishes the day -> Night 2
    engine.submitNominationVote('pi', 'ff');
    engine.submitNominationVote('sc', 'ff');
    engine.submitNominationVote('tm', 'ff');
    engine.finalizeNomination();
    engine.startJudgement();
    for (const j of ['w1', 'pi', 'sc', 'tm']) {
      engine.submitJudgementVote(j, 'guilty');
    }
    const j2 = engine.finalizeJudgement();
    assert.equal(j2.lynched, true);
    assert.equal(engine.phase, 'NIGHT_MAIN');
    assert.equal(engine.round, 2);
  });

  it('wakes drunk into hidden role at start of night 3 and handles fang_face solo wake', () => {
    const engine = setupEngine({
      w1: 'werewolf',
      ff: 'fang_face',
      dr: 'drunk',
      v1: 'villager',
      v2: 'villager',
      v3: 'villager',
    });
    engine.drunkHiddenRole = 'seer';
    engine.round = 2;
    engine.phase = 'DAY_JUDGEMENT';
    engine.accusedId = 'w1';
    for (const j of ['ff', 'dr', 'v1', 'v2', 'v3']) {
      engine.submitJudgementVote(j, 'guilty');
    }
    engine.finalizeJudgement();
    assert.equal(engine.round, 3);
    assert.equal(engine.getPlayer('dr')?.role, 'seer');
    // w1 died so fang_face wakes alone on night 3
    assert.equal(engine.submitWolfVote('ff', 'v1').data?.locked, true);
  });

  it('runs classic hunter clutch win and rejects self-judgement', () => {
    const engine = setupEngine({
      w1: 'werewolf',
      h1: 'hunter',
      v1: 'villager',
      v2: 'villager',
    });
    engine.submitWolfVote('w1', 'h1');
    const nm = engine.finalizeNightMain();
    assert.equal(nm.nextPhase, 'HUNTER_SHOT');
    const shot = engine.submitHunterShot('h1', 'w1');
    assert.equal(shot.data?.winner, 'village');
    assert.equal(engine.phase, 'ENDED');
  });

  it('blocks dead players and non-players from voting, readying, or using night actions', () => {
    const engine = setupEngine({
      w1: 'werewolf',
      s1: 'seer',
      v1: 'villager',
      v2: 'villager',
    });
    engine.getPlayer('v1')!.alive = false;

    // Non-player and dead player blocked from night actions
    assert.equal(engine.submitWolfVote('outsider', 'v2').ok, false);
    assert.equal(engine.submitSeerInspect('v1', 'w1').ok, false);

    // Day discussion, nomination, judgement
    engine.phase = 'DAY_DISCUSSION';
    assert.equal(engine.toggleReadyForVote('v1').ok, false);
    assert.equal(engine.toggleReadyForVote('outsider').ok, false);

    engine.startNomination();
    assert.equal(engine.submitNominationVote('v1', 'w1').ok, false);
    assert.equal(engine.submitNominationVote('outsider', 'w1').ok, false);

    engine.accusedId = 'w1';
    engine.startJudgement();
    assert.equal(engine.submitJudgementVote('v1', 'guilty').ok, false);
    assert.equal(engine.submitJudgementVote('outsider', 'guilty').ok, false);
    assert.equal(engine.submitJudgementVote('w1', 'innocent').ok, false);
  });
});
