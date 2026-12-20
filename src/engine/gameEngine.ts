import { randomInt } from 'node:crypto';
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
import {
  canHuntTonight,
  getEffectiveAura,
  isWolfPackMember,
} from './roles.js';
import {
  assignPlayerRoleFlags,
  createEmptyNightActions,
  createPlayerState,
  type ActionResult,
  type DeckPreset,
  type GamePhase,
  type JudgementSummary,
  type NightActionState,
  type NightResolution,
  type NominationSummary,
  type OptionalRoleId,
  type PlayerState,
  type RoleId,
  type RoleToggleConfig,
  type SeerAura,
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
  wolvesBlockedTonight = false;
  wolvesBlockedNextNight = false;
  silencedPlayerId: string | null = null;
  lynchesRemainingToday = 1;
  lovers: [string, string] | null = null;
  doppelgangerTargetId: string | null = null;
  hoodlumTargets: [string, string] | null = null;
  direWolfCompanionId: string | null = null;
  drunkHiddenRole: RoleId | null = null;
  tannerKilled = false;
  lastNightResolution: NightResolution | null = null;
  readyForVoteIds = new Set<string>();
  nominationVotes: Record<string, string> = {};
  accusedId: string | null = null;
  judgementVotes: Record<string, 'guilty' | 'innocent'> = {};
  hunterQueue: string[] = [];
  hunterReturnPhase: 'DAY_DISCUSSION' | 'DAY_NOMINATION' | 'NIGHT_MAIN' = 'DAY_DISCUSSION';
  winner: WinResult = null;
  hoodlumWon = false;
  phaseEndsAt: number | null = null;
  nightEventsLog: string[] = [];
  roleNotifications: Array<{ playerId: string; message: string }> = [];

  constructor(guildId: string, hostId: string) {
    this.guildId = guildId;
    this.hostId = hostId;
  }

  get hunterPendingId(): string | null {
    return this.hunterQueue[0] ?? null;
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

  getAliveWolves(): PlayerState[] {
    return this.players.filter((p) => p.alive && isWolfPackMember(p));
  }

  getActiveHunters(): PlayerState[] {
    return this.players.filter((p) => canHuntTonight(p, this.players, this.round));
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

  addPlayer(id: string, displayName: string): ActionResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Ván đấu đã bắt đầu, không thể tham gia thêm.' };
    }
    const existing = this.getPlayer(id);
    if (existing) {
      existing.displayName = displayName;
      return { ok: false, error: 'Bạn đã có mặt trong sảnh chờ rồi.' };
    }
    this.players.push(createPlayerState(id, displayName));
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

  setPreset(preset: DeckPreset): ActionResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Chỉ có thể đổi bộ bài ở sảnh chờ.' };
    }
    const keepReveal = this.roleConfig.revealRoleOnDeath;
    this.roleConfig = createConfigForPreset(preset);
    this.roleConfig.revealRoleOnDeath = keepReveal;
    return { ok: true };
  }

  toggleRole(role: OptionalRoleId): ActionResult<boolean> {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Chỉ có thể chỉnh vai ở sảnh chờ.' };
    }
    const next = !this.roleConfig.enabledRoles[role];
    this.roleConfig.enabledRoles[role] = next;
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

    this.lastNightGuardTargetId = null;
    this.wolvesBlockedTonight = false;
    this.wolvesBlockedNextNight = false;
    this.silencedPlayerId = null;
    this.lynchesRemainingToday = 1;
    this.lovers = null;
    this.doppelgangerTargetId = null;
    this.hoodlumTargets = null;
    this.direWolfCompanionId = null;
    this.tannerKilled = false;
    this.lastNightResolution = null;
    this.winner = null;
    this.hoodlumWon = false;
    this.nightEventsLog = [];
    this.roleNotifications = [];
    this.beginNight(1);
    return { ok: true };
  }

  private pendingDrunkAwakening: { playerId: string; newRole: RoleId } | null = null;

  private beginNight(round: number): void {
    this.round = round;
    this.phase = 'NIGHT_MAIN';
    this.nightActions = createEmptyNightActions();
    this.wolvesBlockedTonight = this.wolvesBlockedNextNight;
    this.wolvesBlockedNextNight = false;
    this.silencedPlayerId = null;
    this.lynchesRemainingToday = 1;
    this.readyForVoteIds.clear();
    this.nominationVotes = {};
    this.accusedId = null;
    this.judgementVotes = {};
    this.hunterQueue = [];
    this.pendingDrunkAwakening = null;

    if (round === 3 && this.drunkHiddenRole) {
      const drunk = this.getAliveByRole('drunk')[0];
      if (drunk) {
        const newRole = this.drunkHiddenRole;
        assignPlayerRoleFlags(drunk, newRole);
        this.pendingDrunkAwakening = { playerId: drunk.id, newRole };
        this.roleNotifications.push({
          playerId: drunk.id,
          message: `Bạn đã tỉnh rượu và nhận vai trò mới: **${newRole}**.`,
        });
      }
    }
  }

  submitWolfVote(
    wolfId: string,
    targetId: string,
  ): ActionResult<{ locked: boolean; targetId: string | null }> {
    if (this.phase !== 'NIGHT_MAIN') {
      return { ok: false, error: 'Hiện không phải thời điểm Sói đi săn.' };
    }
    if (this.wolvesBlockedTonight) {
      return { ok: false, error: 'Bầy Sói bị nhiễm bệnh đêm nay nên không thể cắn ai.' };
    }
    const wolf = this.getPlayer(wolfId);
    if (!wolf || !canHuntTonight(wolf, this.players, this.round)) {
      return { ok: false, error: 'Bạn không thể thực hiện hành động cắn đêm nay.' };
    }
    const target = this.getPlayer(targetId);
    if (!target || !target.alive) {
      return { ok: false, error: 'Mục tiêu không hợp lệ hoặc đã tử vong.' };
    }
    if (isWolfPackMember(target)) {
      return { ok: false, error: 'Không thể cắn đồng đội phe Sói.' };
    }

    this.nightActions.wolfVotes[wolfId] = targetId;
    const hunters = this.getActiveHunters();
    const chosenTargets = hunters.map((w) => this.nightActions.wolfVotes[w.id]);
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
    if (this.wolvesBlockedTonight) {
      this.nightActions.wolfTargetId = null;
      this.nightActions.wolfLocked = true;
      return null;
    }
    if (this.nightActions.wolfLocked && this.nightActions.wolfTargetId) {
      return this.nightActions.wolfTargetId;
    }
    const counts = new Map<string, number>();
    for (const [wolfId, targetId] of Object.entries(this.nightActions.wolfVotes)) {
      const wolf = this.getPlayer(wolfId);
      const target = this.getPlayer(targetId);
      if (!wolf || !canHuntTonight(wolf, this.players, this.round) || !target?.alive) continue;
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

  submitPriestBless(priestId: string, targetId: string | null): ActionResult {
    if (this.phase !== 'NIGHT_MAIN') {
      return { ok: false, error: 'Hiện không phải ban đêm.' };
    }
    const priest = this.getPlayer(priestId);
    if (!priest || !priest.alive || priest.role !== 'priest') {
      return { ok: false, error: 'Bạn không phải Tu sĩ còn sống.' };
    }
    if (priest.priestUsed) {
      return { ok: false, error: 'Bạn đã dùng quyền ban phước rồi.' };
    }
    if (this.nightActions.priestSubmitted) {
      return { ok: false, error: 'Bạn đã thao tác đêm nay rồi.' };
    }
    if (targetId) {
      const target = this.getPlayer(targetId);
      if (!target || !target.alive) {
        return { ok: false, error: 'Mục tiêu không hợp lệ.' };
      }
      priest.priestUsed = true;
    }
    this.nightActions.priestTargetId = targetId;
    this.nightActions.priestSubmitted = true;
    return { ok: true };
  }

  submitSeerInspect(
    seerId: string,
    targetId: string,
  ): ActionResult<{ targetName: string; aura: SeerAura }> {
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

    const aura = getEffectiveAura(target);
    this.nightActions.seerTargetId = targetId;
    this.nightActions.seerResult = aura;
    this.nightActions.seerSubmitted = true;
    return { ok: true, data: { targetName: target.displayName, aura } };
  }

  submitPiInspect(
    piId: string,
    targetId: string | null,
  ): ActionResult<{ hasWolf: boolean; checkedNames: string[] } | null> {
    if (this.phase !== 'NIGHT_MAIN') {
      return { ok: false, error: 'Hiện không phải ban đêm.' };
    }
    const pi = this.getPlayer(piId);
    if (!pi || !pi.alive || pi.role !== 'pi') {
      return { ok: false, error: 'Bạn không phải Thám tử còn sống.' };
    }
    if (pi.piUsed) {
      return { ok: false, error: 'Bạn đã dùng quyền điều tra rồi.' };
    }
    if (this.nightActions.piSubmitted) {
      return { ok: false, error: 'Bạn đã thao tác đêm nay rồi.' };
    }
    if (!targetId) {
      this.nightActions.piSubmitted = true;
      return { ok: true, data: null };
    }

    const alive = this.getAlivePlayers();
    const idx = alive.findIndex((p) => p.id === targetId);
    if (idx === -1) {
      return { ok: false, error: 'Mục tiêu không hợp lệ.' };
    }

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
    pi.piUsed = true;
    this.nightActions.piTargetId = targetId;
    this.nightActions.piResult = hasWolf;
    this.nightActions.piSubmitted = true;
    return {
      ok: true,
      data: { hasWolf, checkedNames: list.map((p) => p.displayName) },
    };
  }

  submitSpellcasterSilence(casterId: string, targetId: string): ActionResult {
    if (this.phase !== 'NIGHT_MAIN') {
      return { ok: false, error: 'Hiện không phải ban đêm.' };
    }
    const caster = this.getPlayer(casterId);
    if (!caster || !caster.alive || caster.role !== 'spellcaster') {
      return { ok: false, error: 'Bạn không phải Người phù phép còn sống.' };
    }
    if (this.nightActions.spellcasterSubmitted) {
      return { ok: false, error: 'Bạn đã chọn người khóa miệng đêm nay rồi.' };
    }
    const target = this.getPlayer(targetId);
    if (!target || !target.alive) {
      return { ok: false, error: 'Mục tiêu không hợp lệ.' };
    }
    this.nightActions.spellcasterTargetId = targetId;
    this.nightActions.spellcasterSubmitted = true;
    return { ok: true };
  }

  submitTroublemaker(playerId: string, activate: boolean): ActionResult {
    if (this.phase !== 'NIGHT_MAIN') {
      return { ok: false, error: 'Hiện không phải ban đêm.' };
    }
    const tm = this.getPlayer(playerId);
    if (!tm || !tm.alive || tm.role !== 'troublemaker') {
      return { ok: false, error: 'Bạn không phải Kẻ phá rối còn sống.' };
    }
    if (tm.troublemakerUsed) {
      return { ok: false, error: 'Bạn đã dùng quyền phá rối rồi.' };
    }
    if (this.nightActions.troublemakerSubmitted) {
      return { ok: false, error: 'Bạn đã lựa chọn đêm nay rồi.' };
    }
    this.nightActions.troublemakerActivated = activate;
    this.nightActions.troublemakerSubmitted = true;
    return { ok: true };
  }

  submitCupidLovers(cupidId: string, firstId: string, secondId: string): ActionResult {
    if (this.phase !== 'NIGHT_MAIN' || this.round !== 1) {
      return { ok: false, error: 'Thần tình yêu chỉ hành động vào đêm đầu tiên.' };
    }
    const cupid = this.getPlayer(cupidId);
    if (!cupid || !cupid.alive || cupid.role !== 'cupid') {
      return { ok: false, error: 'Bạn không phải Thần tình yêu.' };
    }
    if (this.nightActions.cupidSubmitted) {
      return { ok: false, error: 'Bạn đã ghép đôi rồi.' };
    }
    if (firstId === secondId) {
      return { ok: false, error: 'Phải chọn 2 người khác nhau.' };
    }
    if (!this.getPlayer(firstId)?.alive || !this.getPlayer(secondId)?.alive) {
      return { ok: false, error: 'Mục tiêu không hợp lệ.' };
    }
    this.lovers = [firstId, secondId];
    this.nightActions.cupidTargets = [firstId, secondId];
    this.nightActions.cupidSubmitted = true;
    return { ok: true };
  }

  submitDoppelganger(playerId: string, targetId: string): ActionResult {
    if (this.phase !== 'NIGHT_MAIN' || this.round !== 1) {
      return { ok: false, error: 'Nhân bản chỉ chọn mẫu vào đêm đầu tiên.' };
    }
    const dop = this.getPlayer(playerId);
    if (!dop || !dop.alive || dop.role !== 'doppelganger') {
      return { ok: false, error: 'Bạn không phải Nhân bản.' };
    }
    if (this.nightActions.doppelgangerSubmitted) {
      return { ok: false, error: 'Bạn đã chọn mẫu rồi.' };
    }
    if (targetId === playerId || !this.getPlayer(targetId)?.alive) {
      return { ok: false, error: 'Hãy chọn 1 người chơi khác còn sống.' };
    }
    this.doppelgangerTargetId = targetId;
    this.nightActions.doppelgangerTargetId = targetId;
    this.nightActions.doppelgangerSubmitted = true;
    return { ok: true };
  }

  submitHoodlum(playerId: string, firstId: string, secondId: string): ActionResult {
    if (this.phase !== 'NIGHT_MAIN' || this.round !== 1) {
      return { ok: false, error: 'Du côn chỉ chọn mục tiêu vào đêm đầu tiên.' };
    }
    const hoodlum = this.getPlayer(playerId);
    if (!hoodlum || !hoodlum.alive || hoodlum.role !== 'hoodlum') {
      return { ok: false, error: 'Bạn không phải Du côn.' };
    }
    if (this.nightActions.hoodlumSubmitted) {
      return { ok: false, error: 'Bạn đã chọn 2 mục tiêu rồi.' };
    }
    if (firstId === secondId || firstId === playerId || secondId === playerId) {
      return { ok: false, error: 'Phải chọn 2 người chơi khác nhau và không phải chính mình.' };
    }
    if (!this.getPlayer(firstId)?.alive || !this.getPlayer(secondId)?.alive) {
      return { ok: false, error: 'Mục tiêu không hợp lệ.' };
    }
    this.hoodlumTargets = [firstId, secondId];
    this.nightActions.hoodlumTargets = [firstId, secondId];
    this.nightActions.hoodlumSubmitted = true;
    return { ok: true };
  }

  submitDireWolfCompanion(playerId: string, targetId: string): ActionResult {
    if (this.phase !== 'NIGHT_MAIN' || this.round !== 1) {
      return { ok: false, error: 'Sói tuyết chỉ chọn người đồng hành vào đêm đầu tiên.' };
    }
    const dw = this.getPlayer(playerId);
    if (!dw || !dw.alive || dw.role !== 'dire_wolf') {
      return { ok: false, error: 'Bạn không phải Sói tuyết.' };
    }
    if (this.nightActions.direWolfSubmitted) {
      return { ok: false, error: 'Bạn đã chọn người đồng hành rồi.' };
    }
    if (targetId === playerId || !this.getPlayer(targetId)?.alive) {
      return { ok: false, error: 'Hãy chọn 1 người chơi khác còn sống.' };
    }
    this.direWolfCompanionId = targetId;
    this.nightActions.direWolfCompanionId = targetId;
    this.nightActions.direWolfSubmitted = true;
    return { ok: true };
  }

  isNightMainComplete(): boolean {
    const wolfDone =
      this.wolvesBlockedTonight ||
      this.getActiveHunters().length === 0 ||
      this.nightActions.wolfLocked;
    const guardDone = this.getAliveByRole('guard').length === 0 || this.nightActions.guardSubmitted;
    const seerDone = this.getAliveByRole('seer').length === 0 || this.nightActions.seerSubmitted;
    const priest = this.getAliveByRole('priest')[0];
    const priestDone = !priest || priest.priestUsed || this.nightActions.priestSubmitted;
    const pi = this.getAliveByRole('pi')[0];
    const piDone = !pi || pi.piUsed || this.nightActions.piSubmitted;
    const spellDone =
      this.getAliveByRole('spellcaster').length === 0 || this.nightActions.spellcasterSubmitted;
    const tm = this.getAliveByRole('troublemaker')[0];
    const tmDone = !tm || tm.troublemakerUsed || this.nightActions.troublemakerSubmitted;

    const night1Done =
      this.round !== 1 ||
      ((this.getAliveByRole('cupid').length === 0 || this.nightActions.cupidSubmitted) &&
        (this.getAliveByRole('doppelganger').length === 0 ||
          this.nightActions.doppelgangerSubmitted) &&
        (this.getAliveByRole('hoodlum').length === 0 || this.nightActions.hoodlumSubmitted) &&
        (this.getAliveByRole('dire_wolf').length === 0 || this.nightActions.direWolfSubmitted));

    return wolfDone && guardDone && seerDone && priestDone && piDone && spellDone && tmDone && night1Done;
  }

  shouldOpenWitchPhase(): boolean {
    const witch = this.getAliveByRole('witch')[0];
    return Boolean(witch && (witch.healPotion || witch.poisonPotion));
  }

  finalizeNightMain(): {
    nextPhase: 'NIGHT_WITCH' | 'DAY_DISCUSSION' | 'HUNTER_SHOT' | 'ENDED';
    resolution?: NightResolution;
  } {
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
    const resolution = resolveNight({
      players: this.players,
      actions: this.nightActions,
      lastNightGuardTargetId: this.lastNightGuardTargetId,
      wolvesBlockedTonight: this.wolvesBlockedTonight,
      round: this.round,
      drunkAwakened: this.pendingDrunkAwakening,
    });

    const witch = this.players.find((p) => p.alive && p.role === 'witch');
    if (witch) {
      if (this.nightActions.witchHealUsed && this.nightActions.wolfTargetId && witch.healPotion) {
        witch.healPotion = false;
      }
      if (this.nightActions.witchPoisonTargetId && witch.poisonPotion) {
        witch.poisonPotion = false;
      }
    }

    if (resolution.doubleLynchNextDay) {
      const tm = this.players.find((p) => p.alive && p.role === 'troublemaker');
      if (tm) tm.troublemakerUsed = true;
      this.lynchesRemainingToday = 2;
    } else {
      this.lynchesRemainingToday = 1;
    }

    if (resolution.cursedConvertedId) {
      const cursed = this.getPlayer(resolution.cursedConvertedId);
      if (cursed) {
        cursed.turnedWolf = true;
        cursed.role = 'werewolf';
        this.roleNotifications.push({
          playerId: cursed.id,
          message: 'Bạn đã bị Sói cắn đêm qua và **biến thành Sói**. Từ nay bạn tham gia #hang-soi!',
        });
      }
    }

    if (resolution.wolvesBlockedNextNight) {
      this.wolvesBlockedNextNight = true;
    }

    this.silencedPlayerId = resolution.silencedPlayerId;
    const guardAlive = this.getAliveByRole('guard').length > 0;
    this.lastNightGuardTargetId = guardAlive ? this.nightActions.guardTargetId : null;

    const cascade = applyDeathCascade(this.players, resolution.deaths, this.getLinks(), this.round);
    resolution.deaths = cascade.allDeaths;
    resolution.hunterTriggeredIds = cascade.hunterTriggeredIds;
    resolution.tannerKilled = cascade.tannerKilled;

    if (cascade.tannerKilled) this.tannerKilled = true;
    if (cascade.promotedApprenticeId) {
      this.roleNotifications.push({
        playerId: cascade.promotedApprenticeId,
        message: 'Tiên tri đã bị loại! Bạn chính thức trở thành **Tiên tri mới**.',
      });
    }
    if (cascade.doppelgangerCopied) {
      this.roleNotifications.push({
        playerId: cascade.doppelgangerCopied.playerId,
        message: `Người mẫu đã chết! Bạn kế thừa vai trò **${cascade.doppelgangerCopied.newRole}**.`,
      });
    }

    this.lastNightResolution = resolution;
    this.nightEventsLog.push(
      `**Đêm ${this.round}:** ${resolution.gmSummaryLines.join(' | ')}`,
    );

    if (cascade.hunterTriggeredIds.length > 0) {
      this.hunterQueue = [...cascade.hunterTriggeredIds];
      this.hunterReturnPhase = 'DAY_DISCUSSION';
      this.phase = 'HUNTER_SHOT';
      return resolution;
    }

    const winEval = this.evaluateWin();
    if (winEval.winner) {
      this.winner = winEval.winner;
      this.hoodlumWon = winEval.hoodlumWon;
      this.phase = 'ENDED';
    } else {
      this.phase = 'DAY_DISCUSSION';
    }
    return resolution;
  }

  submitHunterShot(
    hunterId: string,
    targetId: string | null,
  ): ActionResult<{ victimIds: string[]; winner: WinResult; nextPhase: GamePhase }> {
    if (this.phase !== 'HUNTER_SHOT') {
      return { ok: false, error: 'Hiện không có lượt bắn của Thợ săn.' };
    }
    if (this.hunterPendingId !== hunterId) {
      return { ok: false, error: 'Chỉ Thợ săn vừa bị loại mới có quyền nổ súng.' };
    }

    let victimIds: string[] = [];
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
      victimIds = cascade.allDeaths.map((d) => d.playerId);
      if (cascade.tannerKilled) this.tannerKilled = true;
      this.hunterQueue.shift();
      for (const h of cascade.hunterTriggeredIds) {
        if (!this.hunterQueue.includes(h)) this.hunterQueue.push(h);
      }
    } else {
      this.hunterQueue.shift();
    }

    if (this.hunterQueue.length > 0) {
      return { ok: true, data: { victimIds, winner: null, nextPhase: 'HUNTER_SHOT' } };
    }

    const winEval = this.evaluateWin();
    if (winEval.winner) {
      this.winner = winEval.winner;
      this.hoodlumWon = winEval.hoodlumWon;
      this.phase = 'ENDED';
      return { ok: true, data: { victimIds, winner: winEval.winner, nextPhase: 'ENDED' } };
    }

    if (this.hunterReturnPhase === 'NIGHT_MAIN') {
      this.beginNight(this.round + 1);
    } else if (this.hunterReturnPhase === 'DAY_NOMINATION') {
      this.startNomination();
    } else {
      this.phase = 'DAY_DISCUSSION';
    }

    return { ok: true, data: { victimIds, winner: null, nextPhase: this.phase } };
  }

  toggleReadyForVote(
    playerId: string,
  ): ActionResult<{ readyCount: number; needed: number; reachedMajority: boolean }> {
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
      data: { readyCount, needed, reachedMajority: readyCount >= needed },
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
    if (voterId === this.silencedPlayerId) {
      return { ok: false, error: 'Bạn đang bị Người phù phép khóa miệng hôm nay.' };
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

  private getEligibleNominators(): PlayerState[] {
    return this.getAlivePlayers().filter((p) => p.id !== this.silencedPlayerId);
  }

  allAliveNominated(): boolean {
    const voters = this.getEligibleNominators();
    return voters.length > 0 && voters.every((p) => Boolean(this.nominationVotes[p.id]));
  }

  finalizeNomination(): NominationSummary {
    const tally: Record<string, number> = {};
    let abstainCount = 0;

    for (const [voterId, targetId] of Object.entries(this.nominationVotes)) {
      if (!this.getPlayer(voterId)?.alive || voterId === this.silencedPlayerId) continue;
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
    let guiltyCount = 0;
    let innocentCount = 0;
    for (const judge of this.getEligibleJudges()) {
      const vote = this.judgementVotes[judge.id];
      if (vote === 'guilty') guiltyCount += 1;
      else if (vote === 'innocent') innocentCount += 1;
    }

    const lynched = guiltyCount > innocentCount;
    let cascadeDeaths: JudgementSummary['cascadeDeaths'] = [];
    let hunterTriggeredIds: string[] = [];

    if (lynched) {
      const cascade = applyDeathCascade(
        this.players,
        [{ playerId: accusedId, cause: 'lynch' }],
        this.getLinks(),
        this.round,
      );
      cascadeDeaths = cascade.allDeaths;
      hunterTriggeredIds = cascade.hunterTriggeredIds;
      if (cascade.tannerKilled) this.tannerKilled = true;
      if (cascade.promotedApprenticeId) {
        this.roleNotifications.push({
          playerId: cascade.promotedApprenticeId,
          message: 'Tiên tri đã bị treo cổ! Bạn chính thức trở thành **Tiên tri mới**.',
        });
      }
      if (cascade.doppelgangerCopied) {
        this.roleNotifications.push({
          playerId: cascade.doppelgangerCopied.playerId,
          message: `Người mẫu đã bị treo cổ! Bạn kế thừa vai trò **${cascade.doppelgangerCopied.newRole}**.`,
        });
      }

      if (hunterTriggeredIds.length > 0) {
        this.hunterQueue = [...hunterTriggeredIds];
        this.hunterReturnPhase = this.lynchesRemainingToday > 1 ? 'DAY_NOMINATION' : 'NIGHT_MAIN';
        this.lynchesRemainingToday = Math.max(0, this.lynchesRemainingToday - 1);
        this.phase = 'HUNTER_SHOT';
        return {
          accusedId,
          guiltyCount,
          innocentCount,
          lynched,
          cascadeDeaths,
          hunterTriggeredIds,
          winner: null,
          hoodlumWon: false,
          nextLynchToday: this.hunterReturnPhase === 'DAY_NOMINATION',
        };
      }

      const winEval = this.evaluateWin();
      if (winEval.winner) {
        this.winner = winEval.winner;
        this.hoodlumWon = winEval.hoodlumWon;
        this.phase = 'ENDED';
        return {
          accusedId,
          guiltyCount,
          innocentCount,
          lynched,
          cascadeDeaths,
          hunterTriggeredIds,
          winner: winEval.winner,
          hoodlumWon: winEval.hoodlumWon,
          nextLynchToday: false,
        };
      }
    }

    if (this.lynchesRemainingToday > 1) {
      this.lynchesRemainingToday -= 1;
      this.startNomination();
      return {
        accusedId,
        guiltyCount,
        innocentCount,
        lynched,
        cascadeDeaths,
        hunterTriggeredIds,
        winner: null,
        hoodlumWon: false,
        nextLynchToday: true,
      };
    }

    this.beginNight(this.round + 1);
    return {
      accusedId,
      guiltyCount,
      innocentCount,
      lynched,
      cascadeDeaths,
      hunterTriggeredIds,
      winner: null,
      hoodlumWon: false,
      nextLynchToday: false,
    };
  }
}
