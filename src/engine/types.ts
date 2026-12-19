export type RoleId =
  | 'villager'
  | 'seer'
  | 'guard'
  | 'witch'
  | 'hunter'
  | 'werewolf';

export type Faction = 'village' | 'werewolf';
export type ExtendedFaction = Faction | 'neutral';

export type GamePhase =
  | 'LOBBY'
  | 'NIGHT_MAIN'
  | 'NIGHT_WITCH'
  | 'HUNTER_SHOT'
  | 'DAY_DISCUSSION'
  | 'DAY_NOMINATION'
  | 'DAY_DEFENSE'
  | 'DAY_JUDGEMENT'
  | 'ENDED';

export type WinResult = 'village' | 'werewolf' | 'draw' | null;
export type DeathCause = 'werewolf' | 'poison' | 'lynch' | 'hunter';

export interface PlayerState {
  id: string;
  displayName: string;
  role: RoleId | null;
  alive: boolean;
  deathCause?: DeathCause;
  deathRound?: number;
  healPotion: boolean;
  poisonPotion: boolean;
}

export interface RoleToggleConfig {
  seer: boolean;
  guard: boolean;
  witch: boolean;
  hunter: boolean;
  wolfCountOverride?: number;
  revealRoleOnDeath: boolean;
}

export interface NightActionState {
  wolfVotes: Record<string, string>;
  wolfTargetId: string | null;
  wolfLocked: boolean;
  guardTargetId: string | null;
  guardSubmitted: boolean;
  seerTargetId: string | null;
  seerResult: Faction | null;
  seerSubmitted: boolean;
  witchHealUsed: boolean;
  witchPoisonTargetId: string | null;
  witchSubmitted: boolean;
}

export interface NightDeath {
  playerId: string;
  cause: DeathCause;
}

export interface NightResolution {
  deaths: NightDeath[];
  wolfTargetId: string | null;
  savedByGuard: boolean;
  savedByWitch: boolean;
  poisonedTargetId: string | null;
  hunterTriggeredId: string | null;
  narrationScript: string;
  gmSummaryLines: string[];
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface NominationSummary {
  accusedId: string | null;
  tie: boolean;
  abstainWon: boolean;
  tally: Record<string, number>;
  abstainCount: number;
}

export interface JudgementSummary {
  accusedId: string;
  guiltyCount: number;
  innocentCount: number;
  lynched: boolean;
  hunterTriggeredId: string | null;
  winner: WinResult;
}

export function createEmptyNightActions(): NightActionState {
  return {
    wolfVotes: {},
    wolfTargetId: null,
    wolfLocked: false,
    guardTargetId: null,
    guardSubmitted: false,
    seerTargetId: null,
    seerResult: null,
    seerSubmitted: false,
    witchHealUsed: false,
    witchPoisonTargetId: null,
    witchSubmitted: false,
  };
}

export function createDefaultRoleConfig(): RoleToggleConfig {
  return {
    seer: true,
    guard: true,
    witch: true,
    hunter: true,
    revealRoleOnDeath: true,
  };
}
