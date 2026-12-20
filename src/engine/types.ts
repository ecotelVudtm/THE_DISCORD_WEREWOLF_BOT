export type RoleId =
  | 'villager'
  | 'seer'
  | 'apprentice_seer'
  | 'guard'
  | 'witch'
  | 'hunter'
  | 'priest'
  | 'doppelganger'
  | 'diseased'
  | 'spellcaster'
  | 'pi'
  | 'troublemaker'
  | 'cupid'
  | 'drunk'
  | 'werewolf'
  | 'fang_face'
  | 'dire_wolf'
  | 'cursed'
  | 'tanner'
  | 'hoodlum';

export type OptionalRoleId = Exclude<RoleId, 'villager' | 'werewolf'>;

export type Faction = 'village' | 'werewolf' | 'solo';
export type SeerAura = 'village' | 'werewolf';
export type DeckPreset = 'classic' | 'deluxe' | 'chaos';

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

export type WinResult = 'village' | 'werewolf' | 'tanner' | 'lovers' | 'draw' | null;
export type DeathCause = 'werewolf' | 'poison' | 'lynch' | 'hunter' | 'lover' | 'companion';

export interface PlayerState {
  id: string;
  displayName: string;
  role: RoleId | null;
  originalRole: RoleId | null;
  alive: boolean;
  deathCause?: DeathCause;
  deathRound?: number;
  healPotion: boolean;
  poisonPotion: boolean;
  priestUsed: boolean;
  piUsed: boolean;
  troublemakerUsed: boolean;
  turnedWolf: boolean;
}

export interface RoleToggleConfig {
  preset: DeckPreset;
  enabledRoles: Record<OptionalRoleId, boolean>;
  wolfCountOverride?: number;
  revealRoleOnDeath: boolean;
}

export interface NightActionState {
  wolfVotes: Record<string, string>;
  wolfTargetId: string | null;
  wolfLocked: boolean;
  guardTargetId: string | null;
  guardSubmitted: boolean;
  priestTargetId: string | null;
  priestSubmitted: boolean;
  seerTargetId: string | null;
  seerResult: SeerAura | null;
  seerSubmitted: boolean;
  piTargetId: string | null;
  piResult: boolean | null;
  piSubmitted: boolean;
  spellcasterTargetId: string | null;
  spellcasterSubmitted: boolean;
  troublemakerActivated: boolean;
  troublemakerSubmitted: boolean;
  cupidTargets: [string, string] | null;
  cupidSubmitted: boolean;
  doppelgangerTargetId: string | null;
  doppelgangerSubmitted: boolean;
  hoodlumTargets: [string, string] | null;
  hoodlumSubmitted: boolean;
  direWolfCompanionId: string | null;
  direWolfSubmitted: boolean;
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
  savedByPriest: boolean;
  savedByWitch: boolean;
  cursedConvertedId: string | null;
  wolvesBlockedNextNight: boolean;
  poisonedTargetId: string | null;
  silencedPlayerId: string | null;
  doubleLynchNextDay: boolean;
  drunkAwakened: { playerId: string; newRole: RoleId } | null;
  hunterTriggeredIds: string[];
  tannerKilled: boolean;
  narrationScript: string;
  gmSummaryLines: string[];
}

export interface WinEvaluation {
  winner: WinResult;
  hoodlumWon: boolean;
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
  cascadeDeaths: NightDeath[];
  hunterTriggeredIds: string[];
  winner: WinResult;
  hoodlumWon: boolean;
  nextLynchToday: boolean;
}

export function createEmptyNightActions(): NightActionState {
  return {
    wolfVotes: {},
    wolfTargetId: null,
    wolfLocked: false,
    guardTargetId: null,
    guardSubmitted: false,
    priestTargetId: null,
    priestSubmitted: false,
    seerTargetId: null,
    seerResult: null,
    seerSubmitted: false,
    piTargetId: null,
    piResult: null,
    piSubmitted: false,
    spellcasterTargetId: null,
    spellcasterSubmitted: false,
    troublemakerActivated: false,
    troublemakerSubmitted: false,
    cupidTargets: null,
    cupidSubmitted: false,
    doppelgangerTargetId: null,
    doppelgangerSubmitted: false,
    hoodlumTargets: null,
    hoodlumSubmitted: false,
    direWolfCompanionId: null,
    direWolfSubmitted: false,
    witchHealUsed: false,
    witchPoisonTargetId: null,
    witchSubmitted: false,
  };
}

export function createPlayerState(id: string, displayName: string): PlayerState {
  return {
    id,
    displayName,
    role: null,
    originalRole: null,
    alive: true,
    healPotion: false,
    poisonPotion: false,
    priestUsed: false,
    piUsed: false,
    troublemakerUsed: false,
    turnedWolf: false,
  };
}

export function assignPlayerRoleFlags(player: PlayerState, role: RoleId): void {
  player.role = role;
  player.healPotion = role === 'witch';
  player.poisonPotion = role === 'witch';
  player.priestUsed = false;
  player.piUsed = false;
  player.troublemakerUsed = false;
}
