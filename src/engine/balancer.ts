import { randomInt } from 'node:crypto';
import { getRole, OPTIONAL_ROLE_IDS } from './roles.js';
import type { DeckPreset, OptionalRoleId, RoleId, RoleToggleConfig } from './types.js';

export const MIN_PLAYERS = 4;

const CLASSIC_ENABLED: readonly OptionalRoleId[] = ['seer', 'guard', 'witch', 'hunter'];
const DELUXE_ENABLED: readonly OptionalRoleId[] = [
  'seer',
  'guard',
  'witch',
  'hunter',
  'cursed',
  'cupid',
  'diseased',
  'spellcaster',
  'pi',
  'tanner',
];

const VILLAGE_FILL_PRIORITY: readonly OptionalRoleId[] = [
  'seer',
  'guard',
  'witch',
  'hunter',
  'priest',
  'diseased',
  'pi',
  'spellcaster',
  'cupid',
  'apprentice_seer',
  'doppelganger',
  'troublemaker',
  'drunk',
  'cursed',
  'tanner',
  'hoodlum',
];

export function createConfigForPreset(preset: DeckPreset): RoleToggleConfig {
  const enabledRoles = {} as Record<OptionalRoleId, boolean>;
  for (const id of OPTIONAL_ROLE_IDS) {
    if (preset === 'classic') {
      enabledRoles[id] = CLASSIC_ENABLED.includes(id);
    } else if (preset === 'deluxe') {
      enabledRoles[id] = DELUXE_ENABLED.includes(id);
    } else {
      enabledRoles[id] = true;
    }
  }
  return {
    preset,
    enabledRoles,
    revealRoleOnDeath: true,
  };
}

export function createDefaultRoleConfig(): RoleToggleConfig {
  return createConfigForPreset('classic');
}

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
  const nonWolfSlots = playerCount - wolfCount;

  const deck: RoleId[] = [];
  let wolfSlotsLeft = wolfCount;

  if (config.enabledRoles.dire_wolf && wolfSlotsLeft >= 1 && wolfCount >= 2) {
    deck.push('dire_wolf');
    wolfSlotsLeft -= 1;
  }
  if (config.enabledRoles.fang_face && wolfSlotsLeft >= 1 && wolfCount >= 2) {
    deck.push('fang_face');
    wolfSlotsLeft -= 1;
  }
  while (wolfSlotsLeft > 0) {
    deck.push('werewolf');
    wolfSlotsLeft -= 1;
  }

  let usedNonWolf = 0;
  for (const roleId of VILLAGE_FILL_PRIORITY) {
    if (!config.enabledRoles[roleId]) continue;
    if (usedNonWolf >= nonWolfSlots) break;
    deck.push(roleId);
    usedNonWolf += 1;
  }

  while (usedNonWolf < nonWolfSlots) {
    deck.push('villager');
    usedNonWolf += 1;
  }

  return deck;
}

export function pickDrunkHiddenRole(
  deck: readonly RoleId[],
  config: RoleToggleConfig,
): RoleId {
  const used = new Set(deck);
  for (const candidate of VILLAGE_FILL_PRIORITY) {
    if (candidate === 'drunk' || candidate === 'cupid' || candidate === 'doppelganger' || candidate === 'hoodlum') {
      continue;
    }
    if (config.enabledRoles[candidate] && !used.has(candidate)) {
      return candidate;
    }
  }
  return 'villager';
}

export function calculateBalanceScore(deck: readonly RoleId[]): number {
  let score = 0;
  for (const roleId of deck) {
    score += getRole(roleId).balancePoint;
  }
  return score;
}

export function summarizeRoleDeck(
  playerCount: number,
  config: RoleToggleConfig,
): Partial<Record<RoleId, number>> {
  const counts: Partial<Record<RoleId, number>> = {};
  if (playerCount < MIN_PLAYERS) return counts;
  for (const role of buildRoleDeck(playerCount, config)) {
    counts[role] = (counts[role] ?? 0) + 1;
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
