import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OfflineEngine } from '../src/engine/offlineEngine.js';

describe('OfflineEngine', () => {
  it('supports manual assignment, dynamic deluxe steps, guard repeat block, and seer/pi signals', () => {
    const engine = new OfflineEngine('g1', 'gm');
    assert.equal(engine.addManualNames(['Minh', 'Lan', 'Huy', 'Trang', 'Khanh', 'An']).data, 6);
    assert.equal(engine.enterManualAssign().ok, true);

    const [p1, p2, p3, p4, p5, p6] = engine.players;
    engine.assignRole(p1!.id, 'werewolf');
    engine.assignRole(p2!.id, 'guard');
    engine.assignRole(p3!.id, 'witch');
    engine.assignRole(p4!.id, 'seer');
    engine.assignRole(p5!.id, 'pi');
    assert.equal(engine.confirmManualAssign().ok, false);

    engine.assignRole(p6!.id, 'hunter');
    assert.equal(engine.confirmManualAssign().ok, true);
    assert.equal(engine.phase, 'NIGHT_CHECKLIST');
    assert.deepEqual(engine.getActiveNightSteps(), ['werewolf', 'guard', 'witch', 'seer', 'pi']);

    assert.equal(engine.setWolfTarget(p4!.id).ok, true);
    engine.nextStep();
    assert.equal(engine.setGuardTarget(p4!.id).ok, true);
    engine.nextStep();
    engine.nextStep();
    const seerRes = engine.setSeerTarget(p1!.id);
    assert.equal(seerRes.data?.aura, 'werewolf');
    engine.nextStep();
    const piRes = engine.setPiTarget(p1!.id);
    assert.equal(piRes.data?.hasWolf, true);

    const morning = engine.completeNightChecklist();
    assert.equal(morning.deaths.length, 0);
    assert.equal(engine.phase, 'MORNING_SUMMARY');

    engine.enterDayOrEnd();
    engine.recordDayLynch(null);
    assert.equal(engine.round, 2);
    assert.equal(engine.setGuardTarget(p4!.id).ok, false);
  });

  it('supports random role dealing with deluxe preset', () => {
    const engine = new OfflineEngine('g1', 'gm');
    engine.setPreset('deluxe');
    engine.addManualNames(['A', 'B', 'C', 'D', 'E', 'F']);
    assert.equal(engine.dealRandomRoles().ok, true);
    assert.equal(engine.dealMode, 'random');
    assert.ok(engine.players.every((p) => p.role !== null));
  });
});
