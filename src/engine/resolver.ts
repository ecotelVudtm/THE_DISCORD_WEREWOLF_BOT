import { isWolfPackMember } from './roles.js';
import {
  assignPlayerRoleFlags,
  type DeathCause,
  type NightActionState,
  type NightDeath,
  type NightResolution,
  type PlayerState,
  type RoleId,
  type WinEvaluation,
} from './types.js';

export interface DeathLinks {
  lovers: [string, string] | null;
  direWolfCompanionId: string | null;
  doppelgangerTargetId: string | null;
}

export interface ResolveNightInput {
  players: readonly PlayerState[];
  actions: NightActionState;
  lastNightGuardTargetId: string | null;
  wolvesBlockedTonight: boolean;
  round: number;
  drunkAwakened?: { playerId: string; newRole: RoleId } | null;
}

export function resolveNight(input: ResolveNightInput): NightResolution {
  const {
    players,
    actions,
    lastNightGuardTargetId,
    wolvesBlockedTonight,
    drunkAwakened = null,
  } = input;

  const byId = new Map(players.map((p) => [p.id, p]));
  const rawWolfTarget = actions.wolfTargetId ? byId.get(actions.wolfTargetId) : undefined;
  const wolfTargetId =
    !wolvesBlockedTonight && rawWolfTarget && rawWolfTarget.alive ? rawWolfTarget.id : null;

  const guardAlive = players.some((p) => p.alive && p.role === 'guard');
  const validGuardTargetId =
    guardAlive &&
    actions.guardTargetId !== null &&
    actions.guardTargetId !== lastNightGuardTargetId &&
    byId.get(actions.guardTargetId)?.alive === true
      ? actions.guardTargetId
      : null;

  const priest = players.find((p) => p.alive && p.role === 'priest' && !p.priestUsed);
  const validPriestTargetId =
    priest && actions.priestTargetId && byId.get(actions.priestTargetId)?.alive === true
      ? actions.priestTargetId
      : null;

  const witch = players.find((p) => p.alive && p.role === 'witch');
  const savedByGuard = wolfTargetId !== null && validGuardTargetId === wolfTargetId;
  const savedByPriest = wolfTargetId !== null && validPriestTargetId === wolfTargetId;
  const savedByWitch =
    wolfTargetId !== null && Boolean(witch?.healPotion) && actions.witchHealUsed;

  const poisonTarget = actions.witchPoisonTargetId
    ? byId.get(actions.witchPoisonTargetId)
    : undefined;
  const rawPoisonId =
    Boolean(witch?.poisonPotion) && poisonTarget?.alive ? poisonTarget.id : null;
  const poisonBlockedByPriest = rawPoisonId !== null && validPriestTargetId === rawPoisonId;
  const poisonedTargetId = poisonBlockedByPriest ? null : rawPoisonId;

  const deathMap = new Map<string, DeathCause>();
  const gmSummaryLines: string[] = [];
  let cursedConvertedId: string | null = null;
  let wolvesBlockedNextNight = false;

  if (wolvesBlockedTonight) {
    gmSummaryLines.push('Bầy Sói bị nhiễm bệnh từ Người bệnh nên không thể cắn đêm nay.');
  } else if (wolfTargetId) {
    const target = byId.get(wolfTargetId)!;
    const targetName = target.displayName;
    if (savedByPriest) {
      gmSummaryLines.push(`Sói nhắm ${targetName} - được Tu sĩ ban phước bảo vệ (sống).`);
    } else if (savedByGuard && savedByWitch) {
      gmSummaryLines.push(`Sói nhắm ${targetName} - được cả Bảo vệ và Phù thủy cứu (sống).`);
    } else if (savedByGuard) {
      gmSummaryLines.push(`Sói nhắm ${targetName} - được Bảo vệ che chắn (sống).`);
    } else if (savedByWitch) {
      gmSummaryLines.push(`Sói nhắm ${targetName} - được Phù thủy dùng bình cứu (sống).`);
    } else if (target.role === 'cursed' && !target.turnedWolf) {
      cursedConvertedId = target.id;
      gmSummaryLines.push(`Sói cắn ${targetName} (Bị nguyền) - sống sót và hóa thành Sói.`);
    } else {
      deathMap.set(wolfTargetId, 'werewolf');
      gmSummaryLines.push(`Sói cắn ${targetName} (tử vong).`);
      if (target.role === 'diseased') {
        wolvesBlockedNextNight = true;
        gmSummaryLines.push(`${targetName} là Người bệnh - Sói sẽ bị bỏ đói đêm tiếp theo.`);
      }
    }
  } else {
    gmSummaryLines.push('Sói không chọn mục tiêu đêm nay.');
  }

  if (rawPoisonId) {
    const poisonName = byId.get(rawPoisonId)?.displayName ?? rawPoisonId;
    if (poisonBlockedByPriest) {
      gmSummaryLines.push(`Phù thủy ném độc vào ${poisonName} - bị Tu sĩ hóa giải (sống).`);
    } else {
      deathMap.set(rawPoisonId, 'poison');
      gmSummaryLines.push(`Phù thủy ném bình độc vào ${poisonName} (tử vong).`);
    }
  }

  const spellTarget = actions.spellcasterTargetId
    ? byId.get(actions.spellcasterTargetId)
    : undefined;
  const silencedPlayerId = spellTarget && spellTarget.alive ? spellTarget.id : null;
  if (silencedPlayerId) {
    gmSummaryLines.push(
      `Người phù phép khóa miệng ${byId.get(silencedPlayerId)?.displayName ?? silencedPlayerId} trong ngày mai.`,
    );
  }

  const doubleLynchNextDay = Boolean(
    actions.troublemakerActivated &&
      players.some((p) => p.alive && p.role === 'troublemaker' && !p.troublemakerUsed),
  );
  if (doubleLynchNextDay) {
    gmSummaryLines.push('Kẻ phá rối đã kích hoạt - ngày mai làng treo cổ 2 người.');
  }

  if (drunkAwakened) {
    gmSummaryLines.push(
      `Say rượu (${byId.get(drunkAwakened.playerId)?.displayName ?? drunkAwakened.playerId}) đã tỉnh và nhận vai mới.`,
    );
  }

  const deaths: NightDeath[] = [];
  for (const [playerId, cause] of deathMap) {
    deaths.push({ playerId, cause });
  }

  const hunterTriggeredIds = deaths
    .filter((d) => byId.get(d.playerId)?.role === 'hunter')
    .map((d) => d.playerId);
  const tannerKilled = deaths.some((d) => byId.get(d.playerId)?.role === 'tanner');

  let narrationScript: string;
  if (deaths.length === 0) {
    narrationScript = 'Trời đã sáng. Đêm qua cả làng đã bình yên, không có ai thiệt mạng.';
  } else if (deaths.length === 1) {
    const name = byId.get(deaths[0]!.playerId)?.displayName ?? 'một người chơi';
    narrationScript = `Trời đã sáng. Đêm qua, ${name} đã không qua khỏi.`;
  } else {
    const names = deaths
      .map((d) => byId.get(d.playerId)?.displayName ?? d.playerId)
      .join(' và ');
    narrationScript = `Trời đã sáng. Đêm qua, ${names} đã thiệt mạng.`;
  }
  if (silencedPlayerId) {
    const name = byId.get(silencedPlayerId)?.displayName ?? silencedPlayerId;
    narrationScript += ` Hôm nay ${name} bị phù phép im lặng.`;
  }
  if (doubleLynchNextDay) {
    narrationScript += ' Kẻ phá rối đã gây náo loạn - hôm nay làng sẽ biểu quyết treo cổ 2 người.';
  }

  return {
    deaths,
    wolfTargetId,
    savedByGuard,
    savedByPriest,
    savedByWitch,
    cursedConvertedId,
    wolvesBlockedNextNight,
    poisonedTargetId,
    silencedPlayerId,
    doubleLynchNextDay,
    drunkAwakened,
    hunterTriggeredIds,
    tannerKilled,
    narrationScript,
    gmSummaryLines,
  };
}

export interface CascadeResult {
  allDeaths: NightDeath[];
  hunterTriggeredIds: string[];
  tannerKilled: boolean;
  promotedApprenticeId: string | null;
  doppelgangerCopied: { playerId: string; newRole: RoleId } | null;
}

export function applyDeathCascade(
  players: PlayerState[],
  initialDeaths: readonly NightDeath[],
  links: DeathLinks,
  round: number,
): CascadeResult {
  const byId = new Map(players.map((p) => [p.id, p]));
  const processed = new Set<string>();
  const queue: NightDeath[] = [...initialDeaths];
  const allDeaths: NightDeath[] = [];
  const hunterTriggeredIds: string[] = [];
  let tannerKilled = false;
  let promotedApprenticeId: string | null = null;
  let doppelgangerCopied: { playerId: string; newRole: RoleId } | null = null;

  while (queue.length > 0) {
    const item = queue.shift()!;
    if (processed.has(item.playerId)) continue;
    const victim = byId.get(item.playerId);
    if (!victim || !victim.alive) continue;

    processed.add(victim.id);
    const victimRole = victim.role;
    victim.alive = false;
    victim.deathCause = item.cause;
    victim.deathRound = round;
    allDeaths.push(item);

    if (victimRole === 'hunter') {
      hunterTriggeredIds.push(victim.id);
    }
    if (victimRole === 'tanner') {
      tannerKilled = true;
    }

    if (victimRole === 'seer') {
      const apprentice = players.find((p) => p.alive && p.role === 'apprentice_seer');
      if (apprentice) {
        assignPlayerRoleFlags(apprentice, 'seer');
        promotedApprenticeId = apprentice.id;
      }
    }

    if (links.doppelgangerTargetId === victim.id && victimRole) {
      const dop = players.find((p) => p.alive && p.role === 'doppelganger');
      if (dop) {
        assignPlayerRoleFlags(dop, victimRole);
        dop.turnedWolf = victim.turnedWolf;
        doppelgangerCopied = { playerId: dop.id, newRole: victimRole };
      }
    }

    if (links.lovers) {
      const [a, b] = links.lovers;
      const partnerId = victim.id === a ? b : victim.id === b ? a : null;
      if (partnerId && !processed.has(partnerId) && byId.get(partnerId)?.alive) {
        queue.push({ playerId: partnerId, cause: 'lover' });
      }
    }

    if (links.direWolfCompanionId === victim.id) {
      const direWolf = players.find((p) => p.alive && p.role === 'dire_wolf');
      if (direWolf && !processed.has(direWolf.id)) {
        queue.push({ playerId: direWolf.id, cause: 'companion' });
      }
    }
  }

  return {
    allDeaths,
    hunterTriggeredIds,
    tannerKilled,
    promotedApprenticeId,
    doppelgangerCopied,
  };
}

export function checkWinCondition(
  players: readonly PlayerState[],
  options: {
    lovers?: [string, string] | null;
    tannerKilled?: boolean;
    hoodlumTargets?: [string, string] | null;
  } = {},
): WinEvaluation {
  const { lovers = null, tannerKilled = false, hoodlumTargets = null } = options;

  const isHoodlumWinner = (): boolean => {
    if (!hoodlumTargets) return false;
    const hoodlum = players.find((p) => p.alive && p.role === 'hoodlum');
    if (!hoodlum) return false;
    const [t1, t2] = hoodlumTargets;
    const p1 = players.find((p) => p.id === t1);
    const p2 = players.find((p) => p.id === t2);
    return Boolean(p1 && !p1.alive && p2 && !p2.alive);
  };

  if (tannerKilled) {
    return { winner: 'tanner', hoodlumWon: isHoodlumWinner() };
  }

  const alive = players.filter((p) => p.alive);
  if (lovers && alive.length === 2) {
    const [a, b] = lovers;
    const pa = alive.find((p) => p.id === a);
    const pb = alive.find((p) => p.id === b);
    if (pa && pb && isWolfPackMember(pa) !== isWolfPackMember(pb)) {
      return { winner: 'lovers', hoodlumWon: isHoodlumWinner() };
    }
  }

  let aliveWolves = 0;
  let aliveOthers = 0;
  for (const player of alive) {
    if (isWolfPackMember(player)) {
      aliveWolves += 1;
    } else {
      aliveOthers += 1;
    }
  }

  if (aliveWolves === 0 && aliveOthers > 0) {
    return { winner: 'village', hoodlumWon: isHoodlumWinner() };
  }
  if (aliveWolves === 0 && aliveOthers === 0) {
    return { winner: 'draw', hoodlumWon: isHoodlumWinner() };
  }
  if (aliveWolves >= aliveOthers) {
    return { winner: 'werewolf', hoodlumWon: isHoodlumWinner() };
  }
  return { winner: null, hoodlumWon: false };
}
