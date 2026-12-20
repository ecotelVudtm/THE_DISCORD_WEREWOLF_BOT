import type { Guild, GuildMember, VoiceState } from 'discord.js';
import type { GameEngine } from '../engine/gameEngine.js';
import type { PlayerState } from '../engine/types.js';
import type { WerewolfArena } from './channelManager.js';

async function fetchMemberSafe(guild: Guild, userId: string): Promise<GuildMember | null> {
  const cached = guild.members.cache.get(userId);
  if (cached) return cached;
  try {
    return await guild.members.fetch(userId);
  } catch {
    return null;
  }
}

async function setMuteSafe(member: GuildMember, mute: boolean): Promise<void> {
  if (!member.voice.channelId) return;
  if (member.voice.serverMute === mute) return;
  try {
    await member.voice.setMute(mute);
  } catch {
    // Thiếu quyền hoặc người chơi đã rời Voice
  }
}

async function moveAndSetMuteSafe(
  member: GuildMember,
  channelId: string,
  mute: boolean,
): Promise<boolean> {
  if (!member.voice.channelId) return false;
  try {
    await member.edit({ channel: channelId, mute });
    return true;
  } catch {
    return false;
  }
}

export async function gatherPlayersToMainVoice(
  guild: Guild,
  arena: WerewolfArena,
  players: readonly PlayerState[],
): Promise<number> {
  let moved = 0;
  await Promise.all(
    players.map(async (p) => {
      const member = await fetchMemberSafe(guild, p.id);
      if (!member?.voice.channelId) return;
      if (member.voice.channelId === arena.mainVoice.id) return;
      if (await moveAndSetMuteSafe(member, arena.mainVoice.id, false)) {
        moved += 1;
      }
    }),
  );
  return moved;
}

export async function muteAllAliveForNight(
  guild: Guild,
  players: readonly PlayerState[],
): Promise<void> {
  await Promise.all(
    players.map(async (p) => {
      const member = await fetchMemberSafe(guild, p.id);
      if (!member) return;
      await setMuteSafe(member, p.alive);
    }),
  );
}

export async function unmuteAliveForDay(
  guild: Guild,
  players: readonly PlayerState[],
  silencedPlayerId: string | null = null,
): Promise<void> {
  await Promise.all(
    players.map(async (p) => {
      const member = await fetchMemberSafe(guild, p.id);
      if (!member) return;
      if (!p.alive) {
        await setMuteSafe(member, false);
      } else {
        await setMuteSafe(member, p.id === silencedPlayerId);
      }
    }),
  );
}

export async function applyDefenseVoice(
  guild: Guild,
  players: readonly PlayerState[],
  accusedId: string,
): Promise<void> {
  await Promise.all(
    players.map(async (p) => {
      const member = await fetchMemberSafe(guild, p.id);
      if (!member) return;
      await setMuteSafe(member, p.alive ? p.id !== accusedId : false);
    }),
  );
}

export async function moveToGraveyard(
  guild: Guild,
  arena: WerewolfArena,
  playerIds: readonly string[],
): Promise<void> {
  await Promise.all(
    playerIds.map(async (id) => {
      const member = await fetchMemberSafe(guild, id);
      if (!member) return;
      await moveAndSetMuteSafe(member, arena.graveyardVoice.id, false);
    }),
  );
}

export async function resetVoiceAfterGame(
  guild: Guild,
  arena: WerewolfArena,
  players: readonly PlayerState[],
): Promise<void> {
  await Promise.all(
    players.map(async (p) => {
      const member = await fetchMemberSafe(guild, p.id);
      if (!member?.voice.channelId) return;
      if (member.voice.channelId === arena.graveyardVoice.id) {
        await moveAndSetMuteSafe(member, arena.mainVoice.id, false);
      } else {
        await setMuteSafe(member, false);
      }
    }),
  );
}

export async function enforceVoiceState(
  arena: WerewolfArena,
  engine: GameEngine,
  newState: VoiceState,
): Promise<void> {
  const member = newState.member;
  if (!member || member.user.bot || !newState.channelId) return;
  if (engine.phase === 'LOBBY' || engine.phase === 'ENDED') return;

  const player = engine.getPlayer(member.id);
  if (!player) return;

  if (!player.alive) {
    if (newState.channelId === arena.mainVoice.id) {
      await moveAndSetMuteSafe(member, arena.graveyardVoice.id, false);
    } else if (newState.channelId === arena.graveyardVoice.id) {
      await setMuteSafe(member, false);
    }
    return;
  }

  if (newState.channelId === arena.graveyardVoice.id) {
    await moveAndSetMuteSafe(member, arena.mainVoice.id, false);
  }

  const shouldMute =
    engine.phase === 'NIGHT_MAIN' ||
    engine.phase === 'NIGHT_WITCH' ||
    (engine.phase === 'DAY_DEFENSE' && engine.accusedId !== member.id) ||
    ((engine.phase === 'DAY_DISCUSSION' ||
      engine.phase === 'DAY_NOMINATION' ||
      engine.phase === 'DAY_JUDGEMENT') &&
      engine.silencedPlayerId === member.id);
  await setMuteSafe(member, shouldMute);
}
