import { randomInt } from 'node:crypto';
import { OPTIONAL_SPECIAL_ROLES } from './roles.js';
import type { RoleId, RoleToggleConfig } from './types.js';

export const MIN_PLAYERS = 4;

export function computeDefaultWolfCount(playerCount: number): number {
  if (playerCount <= 5) return 1;
  if (playerCount <= 8) return 2;
  if (playerCount <= 11) return 3;
  if (playerCount <= 15) return 4;
  return Math.floor(playerCount / 4);
}

export function clampWolfCount(playerCount: number, requested: number): number {
  const maxWolves = Math.max(1, Math.floor((playerCount - 1) / 2));
  return Math.min(maxWolves, Math.max(1, Math.floor(requested)));
}

export function buildRoleDeck(playerCount: number, config: RoleToggleConfig): RoleId[] {
  if (playerCount < MIN_PLAYERS) {
    throw new Error(`Cần tối thiểu ${MIN_PLAYERS} người chơi để bắt đầu ván đấu.`);
  }

  const rawWolfCount = config.wolfCountOverride ?? computeDefaultWolfCount(playerCount);
  const wolfCount = clampWolfCount(playerCount, rawWolfCount);
  const villageSlots = playerCount - wolfCount;

  const deck: RoleId[] = [];
  for (let i = 0; i < wolfCount; i += 1) {
    deck.push('werewolf');
  }

  let usedVillageSlots = 0;
  for (const roleId of OPTIONAL_SPECIAL_ROLES) {
    if (!config[roleId]) continue;
    if (usedVillageSlots >= villageSlots) break;
    deck.push(roleId);
    usedVillageSlots += 1;
  }

  while (usedVillageSlots < villageSlots) {
    deck.push('villager');
    usedVillageSlots += 1;
  }

  return deck;
}

export function summarizeRoleDeck(playerCount: number, config: RoleToggleConfig): Record<RoleId, number> {
  const counts: Record<RoleId, number> = {
    werewolf: 0,
    seer: 0,
    guard: 0,
    witch: 0,
    hunter: 0,
    villager: 0,
  };
  if (playerCount < MIN_PLAYERS) return counts;
  for (const role of buildRoleDeck(playerCount, config)) {
    counts[role] += 1;
  }
  return counts;
}

export function shuffleArray<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const tmp = result[i]!;
    result[i] = result[j]!;
    result[j] = tmp;
  }
  return result;
}
