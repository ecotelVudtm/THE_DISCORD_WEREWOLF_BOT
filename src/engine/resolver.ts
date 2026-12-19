import type {
  DeathCause,
  NightActionState,
  NightDeath,
  NightResolution,
  PlayerState,
  WinResult,
} from './types.js';

export function resolveNight(
  players: readonly PlayerState[],
  actions: NightActionState,
  lastNightGuardTargetId: string | null,
  _round: number,
): NightResolution {
  const byId = new Map(players.map((p) => [p.id, p]));
  const wolfTarget = actions.wolfTargetId ? byId.get(actions.wolfTargetId) : undefined;
  const wolfTargetId = wolfTarget && wolfTarget.alive ? wolfTarget.id : null;

  const guardAlive = players.some((p) => p.alive && p.role === 'guard');
  const validGuardTargetId =
    guardAlive &&
    actions.guardTargetId !== null &&
    actions.guardTargetId !== lastNightGuardTargetId &&
    byId.get(actions.guardTargetId)?.alive === true
      ? actions.guardTargetId
      : null;

  const witch = players.find((p) => p.alive && p.role === 'witch');
  const savedByGuard = wolfTargetId !== null && validGuardTargetId === wolfTargetId;
  const savedByWitch =
    wolfTargetId !== null && Boolean(witch?.healPotion) && actions.witchHealUsed;

  const poisonTarget = actions.witchPoisonTargetId
    ? byId.get(actions.witchPoisonTargetId)
    : undefined;
  const poisonedTargetId =
    Boolean(witch?.poisonPotion) && poisonTarget?.alive ? poisonTarget.id : null;

  const deathMap = new Map<string, DeathCause>();
  const gmSummaryLines: string[] = [];

  if (wolfTargetId) {
    const targetName = byId.get(wolfTargetId)?.displayName ?? wolfTargetId;
    if (savedByGuard && savedByWitch) {
      gmSummaryLines.push(`Sói nhắm ${targetName} · được cả Bảo vệ và Phù thủy cứu (sống).`);
    } else if (savedByGuard) {
      gmSummaryLines.push(`Sói nhắm ${targetName} · được Bảo vệ che chắn (sống).`);
    } else if (savedByWitch) {
      gmSummaryLines.push(`Sói nhắm ${targetName} · được Phù thủy dùng bình cứu (sống).`);
    } else {
      deathMap.set(wolfTargetId, 'werewolf');
      gmSummaryLines.push(`Sói cắn ${targetName} (tử vong).`);
    }
  } else {
    gmSummaryLines.push('Sói không chọn mục tiêu đêm nay.');
  }

  if (poisonedTargetId) {
    const poisonName = byId.get(poisonedTargetId)?.displayName ?? poisonedTargetId;
    deathMap.set(poisonedTargetId, 'poison');
    gmSummaryLines.push(`Phù thủy ném bình độc vào ${poisonName} (tử vong).`);
  }

  const deaths: NightDeath[] = [];
  for (const [playerId, cause] of deathMap) {
    deaths.push({ playerId, cause });
  }

  const hunterDeath = deaths.find((d) => byId.get(d.playerId)?.role === 'hunter');
  const hunterTriggeredId = hunterDeath ? hunterDeath.playerId : null;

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

  return {
    deaths,
    wolfTargetId,
    savedByGuard,
    savedByWitch,
    poisonedTargetId,
    hunterTriggeredId,
    narrationScript,
    gmSummaryLines,
  };
}

export function checkWinCondition(players: readonly PlayerState[]): WinResult {
  let aliveWolves = 0;
  let aliveVillage = 0;
  for (const player of players) {
    if (!player.alive) continue;
    if (player.role === 'werewolf') {
      aliveWolves += 1;
    } else {
      aliveVillage += 1;
    }
  }
  if (aliveWolves === 0 && aliveVillage > 0) return 'village';
  if (aliveWolves === 0 && aliveVillage === 0) return 'draw';
  if (aliveWolves >= aliveVillage) return 'werewolf';
  return null;
}
