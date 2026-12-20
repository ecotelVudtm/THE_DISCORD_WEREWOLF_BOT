import {
  buildRoleDeck,
  clampWolfCount,
  createConfigForPreset,
  createDefaultRoleConfig,
  MIN_PLAYERS,
  pickDrunkHiddenRole,
  shuffleArray,
} from './balancer.js';
import { applyDeathCascade, checkWinCondition, resolveNight } from './resolver.js';
import { getEffectiveAura, isWolfPackMember } from './roles.js';
import {
  assignPlayerRoleFlags,
  createEmptyNightActions,
  createPlayerState,
  type ActionResult,
  type DeckPreset,
  type NightActionState,
  type NightResolution,
  type OptionalRoleId,
  type PlayerState,
  type RoleId,
  type RoleToggleConfig,
  type SeerAura,
  type WinResult,
} from './types.js';

export type OfflinePhase =
  | 'SETUP'
  | 'MANUAL_ASSIGN'
  | 'NIGHT_CHECKLIST'
  | 'MORNING_SUMMARY'
  | 'HUNTER_SHOT'
  | 'DAY'
  | 'ENDED';

export type OfflineDealMode = 'random' | 'manual' | null;

export type OfflineNightStep =
  | 'cupid'
  | 'doppelganger'
  | 'hoodlum'
  | 'dire_wolf'
  | 'werewolf'
  | 'guard'
  | 'priest'
  | 'witch'
  | 'seer'
  | 'pi'
  | 'spellcaster'
  | 'troublemaker';

export interface SeerCheckResult {
  targetId: string;
  targetName: string;
  aura: SeerAura;
  signalHint: string;
}

export interface PiCheckResult {
  checkedNames: string[];
  hasWolf: boolean;
  signalHint: string;
}

export class OfflineEngine {
  readonly guildId: string;
  readonly gmId: string;
  phase: OfflinePhase = 'SETUP';
  dealMode: OfflineDealMode = null;
  round = 0;
  players: PlayerState[] = [];
  roleConfig: RoleToggleConfig = createDefaultRoleConfig();
  currentStepIndex = 0;
  nightActions: NightActionState = createEmptyNightActions();
  lastNightGuardTargetId: string | null = null;
  wolvesBlockedTonight = false;
  wolvesBlockedNextNight = false;
  lovers: [string, string] | null = null;
  doppelgangerTargetId: string | null = null;
  hoodlumTargets: [string, string] | null = null;
  direWolfCompanionId: string | null = null;
  drunkHiddenRole: RoleId | null = null;
  tannerKilled = false;
  lastResolution: NightResolution | null = null;
  lastSeerCheck: SeerCheckResult | null = null;
  lastPiCheck: PiCheckResult | null = null;
  hunterQueue: string[] = [];
  hunterReturnPhase: 'MORNING_SUMMARY' | 'NEXT_NIGHT' = 'MORNING_SUMMARY';
  lastLynchName: string | null = null;
  discussionEndsAt: number | null = null;
  winner: WinResult = null;
  hoodlumWon = false;
  private manualCounter = 1;
  private pendingDrunkAwakening: { playerId: string; newRole: RoleId } | null = null;

  constructor(guildId: string, gmId: string) {
    this.guildId = guildId;
    this.gmId = gmId;
  }

  get hunterPendingId(): string | null {
    return this.hunterQueue[0] ?? null;
  }

  getActiveNightSteps(): OfflineNightStep[] {
    const hasRole = (r: RoleId) => this.players.some((p) => p.role === r);
    const steps: OfflineNightStep[] = [];
    if (this.round === 1) {
      if (hasRole('cupid')) steps.push('cupid');
      if (hasRole('doppelganger')) steps.push('doppelganger');
      if (hasRole('hoodlum')) steps.push('hoodlum');
      if (hasRole('dire_wolf')) steps.push('dire_wolf');
    }
    steps.push('werewolf');
    if (hasRole('guard')) steps.push('guard');
    if (hasRole('priest')) steps.push('priest');
    if (hasRole('witch')) steps.push('witch');
    if (hasRole('seer')) steps.push('seer');
    if (hasRole('pi')) steps.push('pi');
    if (hasRole('spellcaster')) steps.push('spellcaster');
    if (hasRole('troublemaker')) steps.push('troublemaker');
    return steps;
  }

  get currentStep(): OfflineNightStep {
    const steps = this.getActiveNightSteps();
    return steps[Math.min(this.currentStepIndex, steps.length - 1)] ?? 'werewolf';
  }

  getPlayer(id: string): PlayerState | undefined {
    return this.players.find((p) => p.id === id);
  }

  getAlivePlayers(): PlayerState[] {
    return this.players.filter((p) => p.alive);
  }

  getAliveByRole(role: RoleId): PlayerState[] {
    return this.players.filter((p) => p.alive && p.role === role);
  }

  private getLinks() {
    return {
      lovers: this.lovers,
      direWolfCompanionId: this.direWolfCompanionId,
      doppelgangerTargetId: this.doppelgangerTargetId,
    };
  }

  private evaluateWin() {
    return checkWinCondition(this.players, {
      lovers: this.lovers,
      tannerKilled: this.tannerKilled,
      hoodlumTargets: this.hoodlumTargets,
    });
  }

  addDiscordPlayer(id: string, displayName: string): ActionResult {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Chỉ có thể thêm người chơi ở bước thiết lập.' };
    }
    const existing = this.getPlayer(id);
    if (existing) {
      existing.displayName = displayName;
      return { ok: true };
    }
    this.players.push(createPlayerState(id, displayName));
    return { ok: true };
  }

  addManualNames(names: readonly string[]): ActionResult<number> {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Chỉ có thể thêm người chơi ở bước thiết lập.' };
    }
    let added = 0;
    const existingNames = new Set(this.players.map((p) => p.displayName.toLowerCase()));
    for (const raw of names) {
      const clean = raw.trim();
      if (!clean || existingNames.has(clean.toLowerCase())) continue;
      this.players.push(createPlayerState(`manual_${this.manualCounter}`, clean));
      this.manualCounter += 1;
      existingNames.add(clean.toLowerCase());
      added += 1;
    }
    return { ok: true, data: added };
  }

  removePlayer(id: string): ActionResult {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Chỉ có thể xóa người chơi ở bước thiết lập.' };
    }
    const idx = this.players.findIndex((p) => p.id === id);
    if (idx === -1) return { ok: false, error: 'Không tìm thấy người chơi.' };
    this.players.splice(idx, 1);
    return { ok: true };
  }

  setPreset(preset: DeckPreset): ActionResult {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Chỉ có thể đổi bộ bài ở bước thiết lập.' };
    }
    this.roleConfig = createConfigForPreset(preset);
    return { ok: true };
  }

  toggleRole(role: OptionalRoleId): ActionResult<boolean> {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Chỉ có thể chỉnh vai ở bước thiết lập.' };
    }
    const next = !this.roleConfig.enabledRoles[role];
    this.roleConfig.enabledRoles[role] = next;
    return { ok: true, data: next };
  }

  setWolfCount(count: number | undefined): ActionResult {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Chỉ có thể chỉnh số Sói ở bước thiết lập.' };
    }
    if (count === undefined) {
      this.roleConfig.wolfCountOverride = undefined;
      return { ok: true };
    }
    this.roleConfig.wolfCountOverride =
      this.players.length >= MIN_PLAYERS
        ? clampWolfCount(this.players.length, count)
        : Math.max(1, Math.floor(count));
    return { ok: true };
  }

  dealRandomRoles(): ActionResult {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Ván đấu đã được phát bài rồi.' };
    }
    if (this.players.length < MIN_PLAYERS) {
      return { ok: false, error: `Cần tối thiểu ${MIN_PLAYERS} người chơi.` };
    }
    const baseDeck = buildRoleDeck(this.players.length, this.roleConfig);
    this.drunkHiddenRole = baseDeck.includes('drunk')
      ? pickDrunkHiddenRole(baseDeck, this.roleConfig)
      : null;
    const deck = shuffleArray(baseDeck);
    for (let i = 0; i < this.players.length; i += 1) {
      const player = this.players[i]!;
      const role = deck[i]!;
      player.originalRole = role;
      player.alive = true;
      player.deathCause = undefined;
      player.deathRound = undefined;
      player.turnedWolf = false;
      assignPlayerRoleFlags(player, role);
    }
    this.dealMode = 'random';
    this.tannerKilled = false;
    this.wolvesBlockedNextNight = false;
    this.beginNight(1);
    return { ok: true };
  }

  enterManualAssign(): ActionResult {
    if (this.phase !== 'SETUP') {
      return { ok: false, error: 'Chỉ có thể chuyển sang gán vai ở bước thiết lập.' };
    }
    if (this.players.length < MIN_PLAYERS) {
      return { ok: false, error: `Cần tối thiểu ${MIN_PLAYERS} người chơi.` };
    }
    this.dealMode = 'manual';
    this.phase = 'MANUAL_ASSIGN';
    return { ok: true };
  }

  assignRole(playerId: string, role: RoleId): ActionResult {
    if (this.phase !== 'MANUAL_ASSIGN') {
      return { ok: false, error: 'Hiện không ở bước gán vai thủ công.' };
    }
    const player = this.getPlayer(playerId);
    if (!player) return { ok: false, error: 'Không tìm thấy người chơi.' };
    player.originalRole = role;
    player.turnedWolf = false;
    assignPlayerRoleFlags(player, role);
    return { ok: true };
  }

  confirmManualAssign(): ActionResult {
    if (this.phase !== 'MANUAL_ASSIGN') {
      return { ok: false, error: 'Hiện không ở bước gán vai thủ công.' };
    }
    const unassigned = this.players.filter((p) => !p.role);
    if (unassigned.length > 0) {
      return { ok: false, error: `Còn ${unassigned.length} người chơi chưa được gán vai.` };
    }
    const wolves = this.players.filter((p) => isWolfPackMember(p)).length;
    const village = this.players.length - wolves;
    if (wolves < 1 || village < 1) {
      return { ok: false, error: 'Cần có ít nhất 1 Sói và 1 người phe khác.' };
    }
    this.tannerKilled = false;
    this.wolvesBlockedNextNight = false;
    this.beginNight(1);
    return { ok: true };
  }

  backToSetup(): void {
    if (this.phase === 'MANUAL_ASSIGN') {
      this.phase = 'SETUP';
      this.dealMode = null;
    }
  }

  private beginNight(round: number): void {
    this.round = round;
    this.phase = 'NIGHT_CHECKLIST';
    this.currentStepIndex = 0;
    this.nightActions = createEmptyNightActions();
    this.wolvesBlockedTonight = this.wolvesBlockedNextNight;
    this.wolvesBlockedNextNight = false;
    this.lastSeerCheck = null;
    this.lastPiCheck = null;
    this.discussionEndsAt = null;
    this.hunterQueue = [];
    this.pendingDrunkAwakening = null;

    if (round === 3 && this.drunkHiddenRole) {
      const drunk = this.getAliveByRole('drunk')[0];
      if (drunk) {
        assignPlayerRoleFlags(drunk, this.drunkHiddenRole);
        this.pendingDrunkAwakening = { playerId: drunk.id, newRole: this.drunkHiddenRole };
      }
    }
  }

  nextStep(): void {
    if (this.phase !== 'NIGHT_CHECKLIST') return;
    const steps = this.getActiveNightSteps();
    if (this.currentStepIndex < steps.length - 1) {
      this.currentStepIndex += 1;
    }
  }

  prevStep(): void {
    if (this.phase !== 'NIGHT_CHECKLIST') return;
    if (this.currentStepIndex > 0) {
      this.currentStepIndex -= 1;
    }
  }

  setCupidLovers(firstId: string, secondId: string): ActionResult {
    if (firstId === secondId) return { ok: false, error: 'Phải chọn 2 người khác nhau.' };
    this.lovers = [firstId, secondId];
    this.nightActions.cupidTargets = [firstId, secondId];
    this.nightActions.cupidSubmitted = true;
    return { ok: true };
  }

  setDoppelgangerTarget(targetId: string | null): ActionResult {
    this.doppelgangerTargetId = targetId;
    this.nightActions.doppelgangerTargetId = targetId;
    this.nightActions.doppelgangerSubmitted = true;
    return { ok: true };
  }

  setHoodlumTargets(firstId: string, secondId: string): ActionResult {
    if (firstId === secondId) return { ok: false, error: 'Phải chọn 2 người khác nhau.' };
    this.hoodlumTargets = [firstId, secondId];
    this.nightActions.hoodlumTargets = [firstId, secondId];
    this.nightActions.hoodlumSubmitted = true;
    return { ok: true };
  }

  setDireWolfCompanion(targetId: string | null): ActionResult {
    this.direWolfCompanionId = targetId;
    this.nightActions.direWolfCompanionId = targetId;
    this.nightActions.direWolfSubmitted = true;
    return { ok: true };
  }

  setWolfTarget(targetId: string | null): ActionResult {
    if (this.phase !== 'NIGHT_CHECKLIST') {
      return { ok: false, error: 'Hiện không ở checklist ban đêm.' };
    }
    if (targetId) {
      const target = this.getPlayer(targetId);
      if (!target || !target.alive) {
        return { ok: false, error: 'Mục tiêu không hợp lệ hoặc đã chết.' };
      }
    }
    this.nightActions.wolfTargetId = targetId;
    this.nightActions.wolfLocked = true;
    return { ok: true };
  }

  setGuardTarget(targetId: string | null): ActionResult {
    if (this.phase !== 'NIGHT_CHECKLIST') {
      return { ok: false, error: 'Hiện không ở checklist ban đêm.' };
    }
    if (targetId) {
      const target = this.getPlayer(targetId);
      if (!target || !target.alive) {
        return { ok: false, error: 'Mục tiêu không hợp lệ hoặc đã chết.' };
      }
      if (this.lastNightGuardTargetId === targetId) {
        return { ok: false, error: 'Không thể bảo vệ cùng một người 2 đêm liên tiếp.' };
      }
    }
    this.nightActions.guardTargetId = targetId;
    this.nightActions.guardSubmitted = true;
    return { ok: true };
  }

  setPriestTarget(targetId: string | null): ActionResult {
    const priest = this.getAliveByRole('priest')[0];
    if (targetId && (!priest || priest.priestUsed)) {
      return { ok: false, error: 'Tu sĩ đã dùng quyền hoặc đã chết.' };
    }
    this.nightActions.priestTargetId = targetId;
    this.nightActions.priestSubmitted = true;
    return { ok: true };
  }

  setWitchHeal(heal: boolean): ActionResult {
    if (this.phase !== 'NIGHT_CHECKLIST') {
      return { ok: false, error: 'Hiện không ở checklist ban đêm.' };
    }
    const witch = this.getAliveByRole('witch')[0];
    if (heal && (!witch || !witch.healPotion)) {
      return { ok: false, error: 'Phù thủy đã hết bình cứu hoặc đã chết.' };
    }
    if (heal && !this.nightActions.wolfTargetId) {
      return { ok: false, error: 'Chưa có nạn nhân bị Sói cắn để cứu.' };
    }
    this.nightActions.witchHealUsed = heal;
    this.nightActions.witchSubmitted = true;
    return { ok: true };
  }

  setWitchPoison(targetId: string | null): ActionResult {
    if (this.phase !== 'NIGHT_CHECKLIST') {
      return { ok: false, error: 'Hiện không ở checklist ban đêm.' };
    }
    const witch = this.getAliveByRole('witch')[0];
    if (targetId) {
      if (!witch || !witch.poisonPotion) {
        return { ok: false, error: 'Phù thủy đã hết bình độc hoặc đã chết.' };
      }
      const target = this.getPlayer(targetId);
      if (!target || !target.alive) {
        return { ok: false, error: 'Mục tiêu bình độc không hợp lệ.' };
      }
    }
    this.nightActions.witchPoisonTargetId = targetId;
    this.nightActions.witchSubmitted = true;
    return { ok: true };
  }

  setSeerTarget(targetId: string | null): ActionResult<SeerCheckResult | null> {
    if (this.phase !== 'NIGHT_CHECKLIST') {
      return { ok: false, error: 'Hiện không ở checklist ban đêm.' };
    }
    if (!targetId) {
      this.nightActions.seerTargetId = null;
      this.nightActions.seerResult = null;
      this.nightActions.seerSubmitted = true;
      this.lastSeerCheck = null;
      return { ok: true, data: null };
    }
    const target = this.getPlayer(targetId);
    if (!target || !target.alive || !target.role) {
      return { ok: false, error: 'Mục tiêu soi không hợp lệ.' };
    }
    const aura = getEffectiveAura(target);
    const result: SeerCheckResult = {
      targetId: target.id,
      targetName: target.displayName,
      aura,
      signalHint:
        aura === 'werewolf' ? 'PHE SÓI · Ra hiệu lắc đầu / 👎' : 'PHE DÂN · Ra hiệu gật đầu / 👍',
    };
    this.nightActions.seerTargetId = target.id;
    this.nightActions.seerResult = aura;
    this.nightActions.seerSubmitted = true;
    this.lastSeerCheck = result;
    return { ok: true, data: result };
  }

  setPiTarget(targetId: string | null): ActionResult<PiCheckResult | null> {
    if (!targetId) {
      this.nightActions.piTargetId = null;
      this.nightActions.piResult = null;
      this.nightActions.piSubmitted = true;
      this.lastPiCheck = null;
      return { ok: true, data: null };
    }
    const pi = this.getAliveByRole('pi')[0];
    if (!pi || pi.piUsed) {
      return { ok: false, error: 'Thám tử đã dùng lượt hoặc đã chết.' };
    }
    const alive = this.getAlivePlayers();
    const idx = alive.findIndex((p) => p.id === targetId);
    if (idx === -1) return { ok: false, error: 'Mục tiêu không hợp lệ.' };

    const checked = new Map<string, PlayerState>();
    const target = alive[idx]!;
    checked.set(target.id, target);
    if (alive.length > 1) {
      const left = alive[(idx - 1 + alive.length) % alive.length]!;
      const right = alive[(idx + 1) % alive.length]!;
      checked.set(left.id, left);
      checked.set(right.id, right);
    }
    const list = [...checked.values()];
    const hasWolf = list.some((p) => getEffectiveAura(p) === 'werewolf');
    const result: PiCheckResult = {
      checkedNames: list.map((p) => p.displayName),
      hasWolf,
      signalHint: hasWolf
        ? 'CÓ ÍT NHẤT 1 SÓI · Ra hiệu gật đầu / 👍'
        : 'KHÔNG CÓ SÓI · Ra hiệu lắc đầu / 👎',
    };
    this.nightActions.piTargetId = targetId;
    this.nightActions.piResult = hasWolf;
    this.nightActions.piSubmitted = true;
    this.lastPiCheck = result;
    return { ok: true, data: result };
  }

  setSpellcasterTarget(targetId: string | null): ActionResult {
    this.nightActions.spellcasterTargetId = targetId;
    this.nightActions.spellcasterSubmitted = true;
    return { ok: true };
  }

  setTroublemakerActivated(activated: boolean): ActionResult {
    const tm = this.getAliveByRole('troublemaker')[0];
    if (activated && (!tm || tm.troublemakerUsed)) {
      return { ok: false, error: 'Kẻ phá rối đã dùng quyền hoặc đã chết.' };
    }
    this.nightActions.troublemakerActivated = activated;
    this.nightActions.troublemakerSubmitted = true;
    return { ok: true };
  }

  completeNightChecklist(): NightResolution {
    const resolution = resolveNight({
      players: this.players,
      actions: this.nightActions,
      lastNightGuardTargetId: this.lastNightGuardTargetId,
      wolvesBlockedTonight: this.wolvesBlockedTonight,
      round: this.round,
      drunkAwakened: this.pendingDrunkAwakening,
    });

    const priest = this.getAliveByRole('priest')[0];
    if (priest && this.nightActions.priestTargetId) {
      priest.priestUsed = true;
    }
    const pi = this.getAliveByRole('pi')[0];
    if (pi && this.nightActions.piTargetId) {
      pi.piUsed = true;
    }
    const tm = this.getAliveByRole('troublemaker')[0];
    if (tm && resolution.doubleLynchNextDay) {
      tm.troublemakerUsed = true;
    }

    const witch = this.players.find((p) => p.alive && p.role === 'witch');
    if (witch) {
      if (this.nightActions.witchHealUsed && this.nightActions.wolfTargetId && witch.healPotion) {
        witch.healPotion = false;
      }
      if (this.nightActions.witchPoisonTargetId && witch.poisonPotion) {
        witch.poisonPotion = false;
      }
    }

    if (resolution.cursedConvertedId) {
      const cursed = this.getPlayer(resolution.cursedConvertedId);
      if (cursed) {
        cursed.turnedWolf = true;
        cursed.role = 'werewolf';
      }
    }
    if (resolution.wolvesBlockedNextNight) {
      this.wolvesBlockedNextNight = true;
    }

    const guardAlive = this.getAliveByRole('guard').length > 0;
    this.lastNightGuardTargetId = guardAlive ? this.nightActions.guardTargetId : null;

    const cascade = applyDeathCascade(this.players, resolution.deaths, this.getLinks(), this.round);
    resolution.deaths = cascade.allDeaths;
    resolution.hunterTriggeredIds = cascade.hunterTriggeredIds;
    resolution.tannerKilled = cascade.tannerKilled;
    if (cascade.tannerKilled) this.tannerKilled = true;

    this.lastResolution = resolution;

    if (cascade.hunterTriggeredIds.length > 0) {
      this.hunterQueue = [...cascade.hunterTriggeredIds];
      this.hunterReturnPhase = 'MORNING_SUMMARY';
      this.phase = 'HUNTER_SHOT';
      return resolution;
    }

    this.phase = 'MORNING_SUMMARY';
    return resolution;
  }

  submitHunterShot(targetId: string | null): ActionResult {
    if (this.phase !== 'HUNTER_SHOT' || !this.hunterPendingId) {
      return { ok: false, error: 'Hiện không có lượt bắn của Thợ săn.' };
    }
    if (targetId) {
      const target = this.getPlayer(targetId);
      if (!target || !target.alive) {
        return { ok: false, error: 'Mục tiêu không hợp lệ hoặc đã tử vong.' };
      }
      const cascade = applyDeathCascade(
        this.players,
        [{ playerId: targetId, cause: 'hunter' }],
        this.getLinks(),
        this.round,
      );
      if (cascade.tannerKilled) this.tannerKilled = true;
      this.hunterQueue.shift();
      for (const h of cascade.hunterTriggeredIds) {
        if (!this.hunterQueue.includes(h)) this.hunterQueue.push(h);
      }
      if (this.lastResolution) {
        this.lastResolution.gmSummaryLines.push(`Thợ săn kéo theo ${target.displayName} (tử vong).`);
        this.lastResolution.narrationScript += ` Thợ săn đã kịp bắn hạ ${target.displayName}.`;
      }
    } else {
      this.hunterQueue.shift();
    }

    if (this.hunterQueue.length > 0) {
      return { ok: true };
    }

    const winEval = this.evaluateWin();
    if (winEval.winner) {
      this.winner = winEval.winner;
      this.hoodlumWon = winEval.hoodlumWon;
      this.phase = 'ENDED';
      return { ok: true };
    }

    if (this.hunterReturnPhase === 'NEXT_NIGHT') {
      this.beginNight(this.round + 1);
    } else {
      this.phase = 'MORNING_SUMMARY';
    }
    return { ok: true };
  }

  enterDayOrEnd(): void {
    const winEval = this.evaluateWin();
    if (winEval.winner) {
      this.winner = winEval.winner;
      this.hoodlumWon = winEval.hoodlumWon;
      this.phase = 'ENDED';
      return;
    }
    this.phase = 'DAY';
    this.discussionEndsAt = null;
    this.lastLynchName = null;
  }

  recordDayLynch(
    targetId: string | null,
  ): ActionResult<{ winner: WinResult; hoodlumWon: boolean; hunterTriggered: boolean }> {
    if (this.phase !== 'DAY') {
      return { ok: false, error: 'Hiện không phải ban ngày.' };
    }
    this.discussionEndsAt = null;

    if (!targetId) {
      this.lastLynchName = null;
      this.beginNight(this.round + 1);
      return { ok: true, data: { winner: null, hoodlumWon: false, hunterTriggered: false } };
    }

    const target = this.getPlayer(targetId);
    if (!target || !target.alive) {
      return { ok: false, error: 'Người chơi không hợp lệ hoặc đã tử vong.' };
    }

    const cascade = applyDeathCascade(
      this.players,
      [{ playerId: targetId, cause: 'lynch' }],
      this.getLinks(),
      this.round,
    );
    this.lastLynchName = target.displayName;
    if (cascade.tannerKilled) this.tannerKilled = true;

    if (cascade.hunterTriggeredIds.length > 0) {
      this.hunterQueue = [...cascade.hunterTriggeredIds];
      this.hunterReturnPhase = 'NEXT_NIGHT';
      this.phase = 'HUNTER_SHOT';
      return { ok: true, data: { winner: null, hoodlumWon: false, hunterTriggered: true } };
    }

    const winEval = this.evaluateWin();
    if (winEval.winner) {
      this.winner = winEval.winner;
      this.hoodlumWon = winEval.hoodlumWon;
      this.phase = 'ENDED';
      return {
        ok: true,
        data: { winner: winEval.winner, hoodlumWon: winEval.hoodlumWon, hunterTriggered: false },
      };
    }

    this.beginNight(this.round + 1);
    return { ok: true, data: { winner: null, hoodlumWon: false, hunterTriggered: false } };
  }
}
