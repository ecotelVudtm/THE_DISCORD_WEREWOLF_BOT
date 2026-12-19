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

async function moveAndUnmuteSafe(member: GuildMember, channelId: string): Promise<void> {
  if (!member.voice.channelId) return;
  try {
    await member.edit({
      channel: channelId,
      mute: false,
    });
  } catch {
    // Bỏ qua lỗi Voice API
  }
}

export async function muteAllAliveForNight(
  guild: Guild,
  players: readonly PlayerState[],
): Promise<void> {
  await Promise.all(
    players.map(async (p) => {
      const member = await fetchMemberSafe(guild, p.id);
      if (!member) return;
      if (p.alive) {
        await setMuteSafe(member, true);
      } else {
        await setMuteSafe(member, false);
      }
    }),
  );
}

export async function unmuteAliveForDay(
  guild: Guild,
  players: readonly PlayerState[],
): Promise<void> {
  await Promise.all(
    players.map(async (p) => {
      const member = await fetchMemberSafe(guild, p.id);
      if (!member) return;
      await setMuteSafe(member, false);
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
      if (!p.alive) {
        await setMuteSafe(member, false);
      } else {
        await setMuteSafe(member, p.id !== accusedId);
      }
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
      await moveAndUnmuteSafe(member, arena.graveyardVoice.id);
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
        await moveAndUnmuteSafe(member, arena.mainVoice.id);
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
      await moveAndUnmuteSafe(member, arena.graveyardVoice.id);
    } else if (newState.channelId === arena.graveyardVoice.id) {
      await setMuteSafe(member, false);
    }
    return;
  }

  if (newState.channelId === arena.graveyardVoice.id) {
    await moveAndUnmuteSafe(member, arena.mainVoice.id);
  }

  const shouldMute =
    engine.phase === 'NIGHT_MAIN' ||
    engine.phase === 'NIGHT_WITCH' ||
    (engine.phase === 'DAY_DEFENSE' && engine.accusedId !== member.id);
  await setMuteSafe(member, shouldMute);
}
