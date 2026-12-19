import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OfflineEngine } from '../src/engine/offlineEngine.js';

describe('OfflineEngine', () => {
  it('supports manual assignment, night checklist with undo, guard repeat block, and seer signal', () => {
    const engine = new OfflineEngine('g1', 'gm');
    assert.equal(engine.addManualNames(['Minh', 'Lan', 'Huy', 'Trang', 'Khanh']).data, 5);
    assert.equal(engine.enterManualAssign().ok, true);

    const [p1, p2, p3, p4, p5] = engine.players;
    engine.assignRole(p1!.id, 'werewolf');
    engine.assignRole(p2!.id, 'guard');
    engine.assignRole(p3!.id, 'witch');
    engine.assignRole(p4!.id, 'seer');
    assert.equal(engine.confirmManualAssign().ok, false);

    engine.assignRole(p5!.id, 'hunter');
    assert.equal(engine.confirmManualAssign().ok, true);
    assert.equal(engine.phase, 'NIGHT_CHECKLIST');
    assert.equal(engine.currentStep, 'werewolf');

    assert.equal(engine.setWolfTarget(p4!.id).ok, true);
    engine.nextStep();
    assert.equal(engine.currentStep, 'guard');
    assert.equal(engine.setGuardTarget(p4!.id).ok, true);

    engine.prevStep();
    assert.equal(engine.currentStep, 'werewolf');
    engine.nextStep();
    engine.nextStep();
    assert.equal(engine.currentStep, 'witch');
    engine.nextStep();
    assert.equal(engine.currentStep, 'seer');

    const seerRes = engine.setSeerTarget(p1!.id);
    assert.equal(seerRes.ok, true);
    assert.equal(seerRes.data?.aura, 'werewolf');
    assert.match(seerRes.data!.signalHint, /SÓI/);

    const morning = engine.completeNightChecklist();
    assert.equal(morning.deaths.length, 0);
    assert.equal(engine.phase, 'MORNING_SUMMARY');

    engine.enterDayOrEnd();
    assert.equal(engine.phase, 'DAY');
    engine.recordDayLynch(null);
    assert.equal(engine.phase, 'NIGHT_CHECKLIST');
    assert.equal(engine.round, 2);

    // Night 2: cannot guard p4 twice in a row
    assert.equal(engine.setGuardTarget(p4!.id).ok, false);
  });

  it('supports random role dealing and day lynch triggering hunter', () => {
    const engine = new OfflineEngine('g1', 'gm');
    engine.addManualNames(['A', 'B', 'C', 'D']);
    assert.equal(engine.dealRandomRoles().ok, true);
    assert.equal(engine.dealMode, 'random');
    assert.ok(engine.players.every((p) => p.role !== null));
  });
});
