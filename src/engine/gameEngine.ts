import { randomInt } from 'node:crypto';
import { buildRoleDeck, clampWolfCount, MIN_PLAYERS, shuffleArray } from './balancer.js';
import { checkWinCondition, resolveNight } from './resolver.js';
import { getRole, type OptionalSpecialRole } from './roles.js';
import {
  createDefaultRoleConfig,
  createEmptyNightActions,
  type ActionResult,
  type Faction,
  type GamePhase,
  type JudgementSummary,
  type NightActionState,
  type NightResolution,
  type NominationSummary,
  type PlayerState,
  type RoleToggleConfig,
  type WinResult,
} from './types.js';

export const ABSTAIN_VOTE = '__abstain__';

export class GameEngine {
  readonly guildId: string;
  hostId: string;
  phase: GamePhase = 'LOBBY';
  round = 0;
  players: PlayerState[] = [];
  roleConfig: RoleToggleConfig = createDefaultRoleConfig();
  nightActions: NightActionState = createEmptyNightActions();
  lastNightGuardTargetId: string | null = null;
  lastNightResolution: NightResolution | null = null;
  readyForVoteIds = new Set<string>();
  nominationVotes: Record<string, string> = {};
  accusedId: string | null = null;
  judgementVotes: Record<string, 'guilty' | 'innocent'> = {};
  hunterPendingId: string | null = null;
  hunterReturnPhase: 'DAY_DISCUSSION' | 'NIGHT_MAIN' = 'DAY_DISCUSSION';
  lastHunterVictimId: string | null = null;
  winner: WinResult = null;
  phaseEndsAt: number | null = null;

  constructor(guildId: string, hostId: string) {
    this.guildId = guildId;
    this.hostId = hostId;
  }

  getPlayer(id: string): PlayerState | undefined {
    return this.players.find((p) => p.id === id);
  }

  getAlivePlayers(): PlayerState[] {
    return this.players.filter((p) => p.alive);
  }

  getDeadPlayers(): PlayerState[] {
    return this.players.filter((p) => !p.alive);
  }

  getAliveByRole(role: PlayerState['role']): PlayerState[] {
    return this.players.filter((p) => p.alive && p.role === role);
  }

  addPlayer(id: string, displayName: string): ActionResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Ván đấu đã bắt đầu, không thể tham gia thêm.' };
    }
    const existing = this.getPlayer(id);
    if (existing) {
      existing.displayName = displayName;
      return { ok: false, error: 'Bạn đã có mặt trong sảnh chờ rồi.' };
    }
    this.players.push({
      id,
      displayName,
      role: null,
      alive: true,
      healPotion: false,
      poisonPotion: false,
    });
    return { ok: true };
  }

  removePlayer(id: string): ActionResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Không thể rời phòng khi ván đấu đang diễn ra.' };
    }
    const idx = this.players.findIndex((p) => p.id === id);
    if (idx === -1) {
      return { ok: false, error: 'Bạn chưa tham gia sảnh chờ này.' };
    }
    this.players.splice(idx, 1);
    return { ok: true };
  }

  toggleRole(role: OptionalSpecialRole): ActionResult<boolean> {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Chỉ có thể chỉnh vai ở sảnh chờ.' };
    }
    const next = !this.roleConfig[role];
    this.roleConfig[role] = next;
    return { ok: true, data: next };
  }

  setWolfCount(count: number | undefined): ActionResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Chỉ có thể chỉnh số Sói ở sảnh chờ.' };
    }
    if (count === undefined) {
      this.roleConfig.wolfCountOverride = undefined;
      return { ok: true };
    }
    if (!Number.isFinite(count) || count < 1) {
      return { ok: false, error: 'Số Sói phải lớn hơn hoặc bằng 1.' };
    }
    this.roleConfig.wolfCountOverride =
      this.players.length >= MIN_PLAYERS
        ? clampWolfCount(this.players.length, count)
        : Math.floor(count);
    return { ok: true };
  }

  toggleRevealOnDeath(): ActionResult<boolean> {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Chỉ có thể thay đổi thiết lập ở sảnh chờ.' };
    }
    this.roleConfig.revealRoleOnDeath = !this.roleConfig.revealRoleOnDeath;
    return { ok: true, data: this.roleConfig.revealRoleOnDeath };
  }

  startGame(): ActionResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Ván đấu đã được bắt đầu rồi.' };
    }
    if (this.players.length < MIN_PLAYERS) {
      return {
        ok: false,
        error: `Cần tối thiểu ${MIN_PLAYERS} người chơi (hiện có ${this.players.length}).`,
      };
    }

    const deck = shuffleArray(buildRoleDeck(this.players.length, this.roleConfig));
    for (let i = 0; i < this.players.length; i += 1) {
      const player = this.players[i]!;
      const role = deck[i]!;
      player.role = role;
      player.alive = true;
      player.deathCause = undefined;
      player.deathRound = undefined;
      player.healPotion = role === 'witch';
      player.poisonPotion = role === 'witch';
    }

    this.lastNightGuardTargetId = null;
    this.lastNightResolution = null;
    this.winner = null;
    this.beginNight(1);
    return { ok: true };
  }

  private beginNight(round: number): void {
    this.round = round;
    this.phase = 'NIGHT_MAIN';
    this.nightActions = createEmptyNightActions();
    this.readyForVoteIds.clear();
    this.nominationVotes = {};
    this.accusedId = null;
    this.judgementVotes = {};
    this.hunterPendingId = null;
    this.lastHunterVictimId = null;
  }

  submitWolfVote(wolfId: string, targetId: string): ActionResult<{ locked: boolean; targetId: string | null }> {
    if (this.phase !== 'NIGHT_MAIN') {
      return { ok: false, error: 'Hiện không phải thời điểm Sói đi săn.' };
    }
    const wolf = this.getPlayer(wolfId);
    if (!wolf || !wolf.alive || wolf.role !== 'werewolf') {
      return { ok: false, error: 'Bạn không thể thực hiện hành động của Sói.' };
    }
    const target = this.getPlayer(targetId);
    if (!target || !target.alive) {
      return { ok: false, error: 'Mục tiêu không hợp lệ hoặc đã tử vong.' };
    }
    if (target.role === 'werewolf') {
      return { ok: false, error: 'Không thể cắn đồng đội phe Sói.' };
    }

    this.nightActions.wolfVotes[wolfId] = targetId;

    const aliveWolves = this.getAliveByRole('werewolf');
    const chosenTargets = aliveWolves.map((w) => this.nightActions.wolfVotes[w.id]);
    const allVoted = chosenTargets.every((t) => Boolean(t));
    const unanimous = allVoted && new Set(chosenTargets).size === 1;

    if (unanimous) {
      this.nightActions.wolfTargetId = targetId;
      this.nightActions.wolfLocked = true;
    } else {
      this.nightActions.wolfLocked = false;
      this.nightActions.wolfTargetId = null;
    }

    return {
      ok: true,
      data: {
        locked: this.nightActions.wolfLocked,
        targetId: this.nightActions.wolfTargetId,
      },
    };
  }

  resolveWolfVotesOnTimeout(): string | null {
    if (this.nightActions.wolfLocked && this.nightActions.wolfTargetId) {
      return this.nightActions.wolfTargetId;
    }
    const counts = new Map<string, number>();
    for (const [wolfId, targetId] of Object.entries(this.nightActions.wolfVotes)) {
      const wolf = this.getPlayer(wolfId);
      const target = this.getPlayer(targetId);
      if (!wolf?.alive || wolf.role !== 'werewolf' || !target?.alive) continue;
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    }
    if (counts.size === 0) {
      this.nightActions.wolfTargetId = null;
      this.nightActions.wolfLocked = true;
      return null;
    }
    let maxVotes = 0;
    for (const count of counts.values()) {
      if (count > maxVotes) maxVotes = count;
    }
    const topTargets = [...counts.entries()]
      .filter(([, count]) => count === maxVotes)
      .map(([id]) => id);
    const selected = topTargets[randomInt(topTargets.length)]!;
    this.nightActions.wolfTargetId = selected;
    this.nightActions.wolfLocked = true;
    return selected;
  }

  submitGuardProtect(guardId: string, targetId: string): ActionResult {
    if (this.phase !== 'NIGHT_MAIN') {
      return { ok: false, error: 'Hiện không phải thời điểm Bảo vệ hành động.' };
    }
    const guard = this.getPlayer(guardId);
    if (!guard || !guard.alive || guard.role !== 'guard') {
      return { ok: false, error: 'Bạn không phải Bảo vệ còn sống.' };
    }
    if (this.nightActions.guardSubmitted) {
      return { ok: false, error: 'Bạn đã chọn người bảo vệ đêm nay rồi.' };
    }
    const target = this.getPlayer(targetId);
    if (!target || !target.alive) {
      return { ok: false, error: 'Mục tiêu không hợp lệ hoặc đã tử vong.' };
    }
    if (this.lastNightGuardTargetId === targetId) {
      return { ok: false, error: 'Không thể bảo vệ cùng một người 2 đêm liên tiếp.' };
    }

    this.nightActions.guardTargetId = targetId;
    this.nightActions.guardSubmitted = true;
    return { ok: true };
  }

  submitSeerInspect(seerId: string, targetId: string): ActionResult<{ targetName: string; aura: Faction }> {
    if (this.phase !== 'NIGHT_MAIN') {
      return { ok: false, error: 'Hiện không phải thời điểm Tiên tri soi.' };
    }
    const seer = this.getPlayer(seerId);
    if (!seer || !seer.alive || seer.role !== 'seer') {
      return { ok: false, error: 'Bạn không phải Tiên tri còn sống.' };
    }
    if (this.nightActions.seerSubmitted) {
      return { ok: false, error: 'Bạn đã sử dụng lượt soi đêm nay rồi.' };
    }
    if (targetId === seerId) {
      return { ok: false, error: 'Không thể tự soi chính mình.' };
    }
    const target = this.getPlayer(targetId);
    if (!target || !target.alive || !target.role) {
      return { ok: false, error: 'Mục tiêu không hợp lệ hoặc đã tử vong.' };
    }

    const aura = getRole(target.role).aura;
    this.nightActions.seerTargetId = targetId;
    this.nightActions.seerResult = aura;
    this.nightActions.seerSubmitted = true;
    return { ok: true, data: { targetName: target.displayName, aura } };
  }

  isNightMainComplete(): boolean {
    const wolfDone = this.getAliveByRole('werewolf').length === 0 || this.nightActions.wolfLocked;
    const guardDone = this.getAliveByRole('guard').length === 0 || this.nightActions.guardSubmitted;
    const seerDone = this.getAliveByRole('seer').length === 0 || this.nightActions.seerSubmitted;
    return wolfDone && guardDone && seerDone;
  }

  shouldOpenWitchPhase(): boolean {
    const witch = this.getAliveByRole('witch')[0];
    return Boolean(witch && (witch.healPotion || witch.poisonPotion));
  }

  finalizeNightMain(): { nextPhase: 'NIGHT_WITCH' | 'DAY_DISCUSSION' | 'HUNTER_SHOT' | 'ENDED'; resolution?: NightResolution } {
    this.resolveWolfVotesOnTimeout();
    if (this.shouldOpenWitchPhase()) {
      this.phase = 'NIGHT_WITCH';
      return { nextPhase: 'NIGHT_WITCH' };
    }
    const resolution = this.finalizeNight();
    return {
      nextPhase: this.phase as 'DAY_DISCUSSION' | 'HUNTER_SHOT' | 'ENDED',
      resolution,
    };
  }

  submitWitchDecision(
    witchId: string,
    heal: boolean,
    poisonTargetId: string | null,
  ): ActionResult {
    if (this.phase !== 'NIGHT_WITCH') {
      return { ok: false, error: 'Hiện không phải lượt của Phù thủy.' };
    }
    const witch = this.getPlayer(witchId);
    if (!witch || !witch.alive || witch.role !== 'witch') {
      return { ok: false, error: 'Bạn không phải Phù thủy còn sống.' };
    }
    if (this.nightActions.witchSubmitted) {
      return { ok: false, error: 'Bạn đã hoàn tất lựa chọn đêm nay rồi.' };
    }
    if (heal && !witch.healPotion) {
      return { ok: false, error: 'Bạn đã hết bình cứu.' };
    }
    if (heal && !this.nightActions.wolfTargetId) {
      return { ok: false, error: 'Đêm nay không có nạn nhân để cứu.' };
    }
    if (poisonTargetId) {
      if (!witch.poisonPotion) {
        return { ok: false, error: 'Bạn đã hết bình độc.' };
      }
      const target = this.getPlayer(poisonTargetId);
      if (!target || !target.alive) {
        return { ok: false, error: 'Mục tiêu bình độc không hợp lệ.' };
      }
      if (poisonTargetId === witchId) {
        return { ok: false, error: 'Không thể tự hạ độc chính mình.' };
      }
    }

    this.nightActions.witchHealUsed = heal;
    this.nightActions.witchPoisonTargetId = poisonTargetId;
    this.nightActions.witchSubmitted = true;
    return { ok: true };
  }

  finalizeNight(): NightResolution {
    const resolution = resolveNight(
      this.players,
      this.nightActions,
      this.lastNightGuardTargetId,
      this.round,
    );

    const witch = this.players.find((p) => p.alive && p.role === 'witch');
    if (witch) {
      if (this.nightActions.witchHealUsed && this.nightActions.wolfTargetId && witch.healPotion) {
        witch.healPotion = false;
      }
      if (resolution.poisonedTargetId && witch.poisonPotion) {
        witch.poisonPotion = false;
      }
    }

    const guardAlive = this.getAliveByRole('guard').length > 0;
    this.lastNightGuardTargetId = guardAlive ? this.nightActions.guardTargetId : null;

    for (const death of resolution.deaths) {
      const player = this.getPlayer(death.playerId);
      if (!player) continue;
      player.alive = false;
      player.deathCause = death.cause;
      player.deathRound = this.round;
    }

    this.lastNightResolution = resolution;

    if (resolution.hunterTriggeredId) {
      this.hunterPendingId = resolution.hunterTriggeredId;
      this.hunterReturnPhase = 'DAY_DISCUSSION';
      this.phase = 'HUNTER_SHOT';
      return resolution;
    }

    const winner = checkWinCondition(this.players);
    if (winner) {
      this.winner = winner;
      this.phase = 'ENDED';
    } else {
      this.phase = 'DAY_DISCUSSION';
    }
    return resolution;
  }

  submitHunterShot(
    hunterId: string,
    targetId: string | null,
  ): ActionResult<{ victimId: string | null; winner: WinResult; nextPhase: GamePhase }> {
    if (this.phase !== 'HUNTER_SHOT') {
      return { ok: false, error: 'Hiện không có lượt bắn của Thợ săn.' };
    }
    if (this.hunterPendingId !== hunterId) {
      return { ok: false, error: 'Chỉ Thợ săn vừa bị loại mới có quyền nổ súng.' };
    }

    let victimId: string | null = null;
    if (targetId) {
      const target = this.getPlayer(targetId);
      if (!target || !target.alive) {
        return { ok: false, error: 'Mục tiêu không hợp lệ hoặc đã tử vong.' };
      }
      target.alive = false;
      target.deathCause = 'hunter';
      target.deathRound = this.round;
      victimId = target.id;
    }

    this.lastHunterVictimId = victimId;
    this.hunterPendingId = null;

    const winner = checkWinCondition(this.players);
    if (winner) {
      this.winner = winner;
      this.phase = 'ENDED';
      return { ok: true, data: { victimId, winner, nextPhase: 'ENDED' } };
    }

    if (this.hunterReturnPhase === 'NIGHT_MAIN') {
      this.beginNight(this.round + 1);
    } else {
      this.phase = 'DAY_DISCUSSION';
    }

    return { ok: true, data: { victimId, winner: null, nextPhase: this.phase } };
  }

  toggleReadyForVote(playerId: string): ActionResult<{ readyCount: number; needed: number; reachedMajority: boolean }> {
    if (this.phase !== 'DAY_DISCUSSION') {
      return { ok: false, error: 'Hiện không phải giờ thảo luận ban ngày.' };
    }
    const player = this.getPlayer(playerId);
    if (!player || !player.alive) {
      return { ok: false, error: 'Chỉ người còn sống mới có thể xác nhận sẵn sàng.' };
    }

    if (this.readyForVoteIds.has(playerId)) {
      this.readyForVoteIds.delete(playerId);
    } else {
      this.readyForVoteIds.add(playerId);
    }

    const aliveCount = this.getAlivePlayers().length;
    const needed = Math.floor(aliveCount / 2) + 1;
    const readyCount = this.readyForVoteIds.size;
    return {
      ok: true,
      data: {
        readyCount,
        needed,
        reachedMajority: readyCount >= needed,
      },
    };
  }

  startNomination(): void {
    this.phase = 'DAY_NOMINATION';
    this.nominationVotes = {};
    this.accusedId = null;
    this.readyForVoteIds.clear();
  }

  submitNominationVote(voterId: string, targetId: string | null): ActionResult {
    if (this.phase !== 'DAY_NOMINATION') {
      return { ok: false, error: 'Hiện không phải vòng bỏ phiếu đề cử.' };
    }
    const voter = this.getPlayer(voterId);
    if (!voter || !voter.alive) {
      return { ok: false, error: 'Chỉ người còn sống mới được bỏ phiếu.' };
    }
    if (targetId === null) {
      this.nominationVotes[voterId] = ABSTAIN_VOTE;
      return { ok: true };
    }
    if (targetId === voterId) {
      return { ok: false, error: 'Không thể tự đề cử chính mình.' };
    }
    const target = this.getPlayer(targetId);
    if (!target || !target.alive) {
      return { ok: false, error: 'Người được đề cử không hợp lệ hoặc đã chết.' };
    }
    this.nominationVotes[voterId] = targetId;
    return { ok: true };
  }

  allAliveNominated(): boolean {
    const alive = this.getAlivePlayers();
    return alive.length > 0 && alive.every((p) => Boolean(this.nominationVotes[p.id]));
  }

  finalizeNomination(): NominationSummary {
    const tally: Record<string, number> = {};
    let abstainCount = 0;

    for (const [voterId, targetId] of Object.entries(this.nominationVotes)) {
      if (!this.getPlayer(voterId)?.alive) continue;
      if (targetId === ABSTAIN_VOTE) {
        abstainCount += 1;
        continue;
      }
      if (!this.getPlayer(targetId)?.alive) continue;
      tally[targetId] = (tally[targetId] ?? 0) + 1;
    }

    const entries = Object.entries(tally);
    if (entries.length === 0) {
      this.beginNight(this.round + 1);
      return { accusedId: null, tie: false, abstainWon: abstainCount > 0, tally, abstainCount };
    }

    let maxVotes = 0;
    for (const [, count] of entries) {
      if (count > maxVotes) maxVotes = count;
    }

    const leaders = entries.filter(([, count]) => count === maxVotes).map(([id]) => id);

    if (abstainCount >= maxVotes) {
      this.beginNight(this.round + 1);
      return { accusedId: null, tie: false, abstainWon: true, tally, abstainCount };
    }

    if (leaders.length !== 1) {
      this.beginNight(this.round + 1);
      return { accusedId: null, tie: true, abstainWon: false, tally, abstainCount };
    }

    const accusedId = leaders[0]!;
    this.accusedId = accusedId;
    this.phase = 'DAY_DEFENSE';
    return { accusedId, tie: false, abstainWon: false, tally, abstainCount };
  }

  startJudgement(): void {
    this.phase = 'DAY_JUDGEMENT';
    this.judgementVotes = {};
  }

  getEligibleJudges(): PlayerState[] {
    return this.getAlivePlayers().filter((p) => p.id !== this.accusedId);
  }

  submitJudgementVote(voterId: string, verdict: 'guilty' | 'innocent'): ActionResult {
    if (this.phase !== 'DAY_JUDGEMENT') {
      return { ok: false, error: 'Hiện không phải vòng phán quyết.' };
    }
    if (voterId === this.accusedId) {
      return { ok: false, error: 'Người đang bị xét xử không được tự bỏ phiếu phán quyết.' };
    }
    const voter = this.getPlayer(voterId);
    if (!voter || !voter.alive) {
      return { ok: false, error: 'Chỉ người còn sống mới được bỏ phiếu phán quyết.' };
    }
    this.judgementVotes[voterId] = verdict;
    return { ok: true };
  }

  allEligibleJudged(): boolean {
    const judges = this.getEligibleJudges();
    return judges.length > 0 && judges.every((p) => Boolean(this.judgementVotes[p.id]));
  }

  finalizeJudgement(): JudgementSummary {
    const accusedId = this.accusedId!;
    const accused = this.getPlayer(accusedId)!;

    let guiltyCount = 0;
    let innocentCount = 0;
    for (const judge of this.getEligibleJudges()) {
      const vote = this.judgementVotes[judge.id];
      if (vote === 'guilty') guiltyCount += 1;
      else if (vote === 'innocent') innocentCount += 1;
    }

    const lynched = guiltyCount > innocentCount;
    let hunterTriggeredId: string | null = null;
    let winner: WinResult = null;

    if (lynched) {
      accused.alive = false;
      accused.deathCause = 'lynch';
      accused.deathRound = this.round;

      if (accused.role === 'hunter') {
        hunterTriggeredId = accused.id;
        this.hunterPendingId = accused.id;
        this.hunterReturnPhase = 'NIGHT_MAIN';
        this.phase = 'HUNTER_SHOT';
        return { accusedId, guiltyCount, innocentCount, lynched, hunterTriggeredId, winner: null };
      }

      winner = checkWinCondition(this.players);
      if (winner) {
        this.winner = winner;
        this.phase = 'ENDED';
        return { accusedId, guiltyCount, innocentCount, lynched, hunterTriggeredId, winner };
      }
    }

    this.beginNight(this.round + 1);
    return { accusedId, guiltyCount, innocentCount, lynched, hunterTriggeredId, winner };
  }
}
