import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
  type CategoryChannel,
  type Guild,
  type OverwriteResolvable,
  type TextChannel,
  type VoiceChannel,
} from 'discord.js';
import type { PrivateChannelKey } from '../engine/roles.js';
import type { PlayerState } from '../engine/types.js';

export const CATEGORY_NAME = '🐺 MA SÓI';

export const CHANNEL_NAMES = {
  lobby: 'sanh-cho',
  village: 'san-lang',
  wolves: 'hang-soi',
  seer: 'nha-tien-tri',
  guard: 'nha-bao-ve',
  witch: 'nha-phu-thuy',
  graveyardText: 'nghia-dia',
  mainVoice: 'Phòng Voice Chính',
  graveyardVoice: 'Nghĩa Địa',
} as const;

export interface WerewolfArena {
  category: CategoryChannel;
  lobby: TextChannel;
  village: TextChannel;
  privateChannels: Record<PrivateChannelKey, TextChannel>;
  graveyardText: TextChannel;
  mainVoice: VoiceChannel;
  graveyardVoice: VoiceChannel;
}

function botTextOverwrite(botId: string): OverwriteResolvable {
  return {
    id: botId,
    type: OverwriteType.Member,
    allow: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
      PermissionFlagsBits.ManageChannels,
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.ManageRoles,
    ],
  };
}

function botVoiceOverwrite(botId: string): OverwriteResolvable {
  return {
    id: botId,
    type: OverwriteType.Member,
    allow: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.Connect,
      PermissionFlagsBits.Speak,
      PermissionFlagsBits.MuteMembers,
      PermissionFlagsBits.MoveMembers,
      PermissionFlagsBits.ManageChannels,
      PermissionFlagsBits.ManageRoles,
    ],
  };
}

function findText(guild: Guild, parentId: string, name: string): TextChannel | undefined {
  return guild.channels.cache.find(
    (c): c is TextChannel =>
      c.type === ChannelType.GuildText && c.parentId === parentId && c.name === name,
  );
}

function findVoice(guild: Guild, parentId: string, name: string): VoiceChannel | undefined {
  return guild.channels.cache.find(
    (c): c is VoiceChannel =>
      c.type === ChannelType.GuildVoice && c.parentId === parentId && c.name === name,
  );
}

export function findArena(guild: Guild): WerewolfArena | null {
  const category = guild.channels.cache.find(
    (c): c is CategoryChannel =>
      c.type === ChannelType.GuildCategory && c.name === CATEGORY_NAME,
  );
  if (!category) return null;

  const lobby = findText(guild, category.id, CHANNEL_NAMES.lobby);
  const village = findText(guild, category.id, CHANNEL_NAMES.village);
  const wolves = findText(guild, category.id, CHANNEL_NAMES.wolves);
  const seer = findText(guild, category.id, CHANNEL_NAMES.seer);
  const guard = findText(guild, category.id, CHANNEL_NAMES.guard);
  const witch = findText(guild, category.id, CHANNEL_NAMES.witch);
  const graveyardText = findText(guild, category.id, CHANNEL_NAMES.graveyardText);
  const mainVoice = findVoice(guild, category.id, CHANNEL_NAMES.mainVoice);
  const graveyardVoice = findVoice(guild, category.id, CHANNEL_NAMES.graveyardVoice);

  if (
    !lobby ||
    !village ||
    !wolves ||
    !seer ||
    !guard ||
    !witch ||
    !graveyardText ||
    !mainVoice ||
    !graveyardVoice
  ) {
    return null;
  }

  return {
    category,
    lobby,
    village,
    privateChannels: {
      'hang-soi': wolves,
      'nha-tien-tri': seer,
      'nha-bao-ve': guard,
      'nha-phu-thuy': witch,
    },
    graveyardText,
    mainVoice,
    graveyardVoice,
  };
}

export async function ensureArena(guild: Guild, botId: string): Promise<WerewolfArena> {
  await guild.channels.fetch();
  let category = guild.channels.cache.find(
    (c): c is CategoryChannel =>
      c.type === ChannelType.GuildCategory && c.name === CATEGORY_NAME,
  );

  if (!category) {
    category = await guild.channels.create({
      name: CATEGORY_NAME,
      type: ChannelType.GuildCategory,
    });
  }

  const ensureText = async (name: string, hidden: boolean): Promise<TextChannel> => {
    const existing = findText(guild, category.id, name);
    if (existing) return existing;
    const overwrites: OverwriteResolvable[] = [botTextOverwrite(botId)];
    if (hidden) {
      overwrites.push({
        id: guild.roles.everyone.id,
        type: OverwriteType.Role,
        deny: [PermissionFlagsBits.ViewChannel],
      });
    }
    return guild.channels.create({
      name,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites: overwrites,
    });
  };

  const ensureVoice = async (name: string, hidden: boolean): Promise<VoiceChannel> => {
    const existing = findVoice(guild, category.id, name);
    if (existing) return existing;
    const overwrites: OverwriteResolvable[] = [botVoiceOverwrite(botId)];
    if (hidden) {
      overwrites.push({
        id: guild.roles.everyone.id,
        type: OverwriteType.Role,
        deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
      });
    }
    return guild.channels.create({
      name,
      type: ChannelType.GuildVoice,
      parent: category.id,
      permissionOverwrites: overwrites,
    });
  };

  const lobby = await ensureText(CHANNEL_NAMES.lobby, false);
  const village = await ensureText(CHANNEL_NAMES.village, false);
  const wolves = await ensureText(CHANNEL_NAMES.wolves, true);
  const seer = await ensureText(CHANNEL_NAMES.seer, true);
  const guard = await ensureText(CHANNEL_NAMES.guard, true);
  const witch = await ensureText(CHANNEL_NAMES.witch, true);
  const graveyardText = await ensureText(CHANNEL_NAMES.graveyardText, true);
  const mainVoice = await ensureVoice(CHANNEL_NAMES.mainVoice, false);
  const graveyardVoice = await ensureVoice(CHANNEL_NAMES.graveyardVoice, true);

  return {
    category,
    lobby,
    village,
    privateChannels: {
      'hang-soi': wolves,
      'nha-tien-tri': seer,
      'nha-bao-ve': guard,
      'nha-phu-thuy': witch,
    },
    graveyardText,
    mainVoice,
    graveyardVoice,
  };
}

function buildRoleChannelOverwrites(
  guildId: string,
  botId: string,
  players: readonly PlayerState[],
  targetRole: 'werewolf' | 'seer' | 'guard' | 'witch',
  allowOwnerSend: boolean,
): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
    },
  ];

  for (const player of players) {
    if (!player.alive) {
      overwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions],
      });
    } else if (player.role === targetRole) {
      overwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: allowOwnerSend
          ? [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ]
          : [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: allowOwnerSend ? [] : [PermissionFlagsBits.SendMessages],
      });
    }
  }

  return overwrites;
}

function buildGraveyardTextOverwrites(
  guildId: string,
  botId: string,
  players: readonly PlayerState[],
): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel],
    },
  ];

  for (const player of players) {
    if (!player.alive) {
      overwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      });
    }
  }

  return overwrites;
}

function buildGraveyardVoiceOverwrites(
  guildId: string,
  botId: string,
  players: readonly PlayerState[],
): OverwriteResolvable[] {
  const overwrites: OverwriteResolvable[] = [
    botVoiceOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
    },
  ];

  for (const player of players) {
    if (!player.alive) {
      overwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
        ],
      });
    }
  }

  return overwrites;
}

async function safeSetOverwrites(
  channel: TextChannel | VoiceChannel,
  overwrites: OverwriteResolvable[],
): Promise<void> {
  try {
    await channel.permissionOverwrites.set(overwrites);
  } catch (err) {
    console.warn(`[channelManager] Không thể cập nhật quyền kênh ${channel.name}:`, err);
  }
}

export async function applyPhasePermissions(
  arena: WerewolfArena,
  botId: string,
  players: readonly PlayerState[],
  mode: 'night' | 'day' | 'defense',
  accusedId?: string | null,
): Promise<void> {
  const guildId = arena.category.guild.id;

  const villageOverwrites: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
      deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions],
    },
  ];

  for (const player of players) {
    if (!player.alive) {
      villageOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions],
      });
    } else if (mode === 'day' || (mode === 'defense' && player.id === accusedId)) {
      villageOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      });
    } else {
      villageOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [PermissionFlagsBits.SendMessages],
      });
    }
  }

  const allowPrivateSend = mode === 'night';

  await Promise.all([
    safeSetOverwrites(arena.village, villageOverwrites),
    safeSetOverwrites(
      arena.privateChannels['hang-soi'],
      buildRoleChannelOverwrites(guildId, botId, players, 'werewolf', allowPrivateSend),
    ),
    safeSetOverwrites(
      arena.privateChannels['nha-tien-tri'],
      buildRoleChannelOverwrites(guildId, botId, players, 'seer', allowPrivateSend),
    ),
    safeSetOverwrites(
      arena.privateChannels['nha-bao-ve'],
      buildRoleChannelOverwrites(guildId, botId, players, 'guard', allowPrivateSend),
    ),
    safeSetOverwrites(
      arena.privateChannels['nha-phu-thuy'],
      buildRoleChannelOverwrites(guildId, botId, players, 'witch', allowPrivateSend),
    ),
    safeSetOverwrites(arena.graveyardText, buildGraveyardTextOverwrites(guildId, botId, players)),
    safeSetOverwrites(arena.graveyardVoice, buildGraveyardVoiceOverwrites(guildId, botId, players)),
  ]);
}

export async function resetArenaPermissions(
  arena: WerewolfArena,
  botId: string,
  purgePrivateMessages = true,
): Promise<void> {
  const guildId = arena.category.guild.id;

  const openText: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
      ],
    },
  ];
  const hiddenText: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel],
    },
  ];
  const hiddenVoice: OverwriteResolvable[] = [
    botVoiceOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
    },
  ];

  await Promise.all([
    safeSetOverwrites(arena.lobby, openText),
    safeSetOverwrites(arena.village, openText),
    safeSetOverwrites(arena.privateChannels['hang-soi'], hiddenText),
    safeSetOverwrites(arena.privateChannels['nha-tien-tri'], hiddenText),
    safeSetOverwrites(arena.privateChannels['nha-bao-ve'], hiddenText),
    safeSetOverwrites(arena.privateChannels['nha-phu-thuy'], hiddenText),
    safeSetOverwrites(arena.graveyardText, hiddenText),
    safeSetOverwrites(arena.graveyardVoice, hiddenVoice),
  ]);

  if (purgePrivateMessages) {
    const channelsToClean = [
      arena.privateChannels['hang-soi'],
      arena.privateChannels['nha-tien-tri'],
      arena.privateChannels['nha-bao-ve'],
      arena.privateChannels['nha-phu-thuy'],
      arena.graveyardText,
    ];
    await Promise.all(
      channelsToClean.map(async (ch) => {
        try {
          await ch.bulkDelete(50, true);
        } catch {
          // Bỏ qua nếu tin nhắn cũ hơn 14 ngày hoặc thiếu quyền
        }
      }),
    );
  }
}
