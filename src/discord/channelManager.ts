import {
  ChannelType,
  OverwriteType,
  PermissionFlagsBits,
  ThreadAutoArchiveDuration,
  type CategoryChannel,
  type Guild,
  type OverwriteResolvable,
  type TextChannel,
  type ThreadChannel,
  type VoiceChannel,
} from 'discord.js';
import { canHuntTonight, isWolfPackMember } from '../engine/roles.js';
import type { PlayerState } from '../engine/types.js';
import { buildGuideChannelMessages } from '../ui/helpViews.js';

export const CATEGORY_NAME = '🐺 MA SÓI';

export const CHANNEL_NAMES = {
  guide: 'phương-pháp-chơi',
  lobby: 'sảnh-chờ',
  village: 'sân-làng',
  wolves: 'hang-sói',
  graveyardText: 'nghĩa-địa',
  mainVoice: 'Phòng Voice Chính',
  graveyardVoice: 'Nghĩa Địa',
} as const;

const LEGACY_CHANNEL_NAMES: Record<keyof typeof CHANNEL_NAMES, string> = {
  guide: 'phuong-phap-choi',
  lobby: 'sanh-cho',
  village: 'san-lang',
  wolves: 'hang-soi',
  graveyardText: 'nghia-dia',
  mainVoice: 'Phòng Voice Chính',
  graveyardVoice: 'Nghĩa Địa',
};

export interface WerewolfArena {
  category: CategoryChannel;
  guide: TextChannel;
  lobby: TextChannel;
  village: TextChannel;
  wolves: TextChannel;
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
      PermissionFlagsBits.SendMessagesInThreads,
      PermissionFlagsBits.CreatePublicThreads,
      PermissionFlagsBits.ManageThreads,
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

  const ensureText = async (
    key: 'guide' | 'lobby' | 'village' | 'wolves' | 'graveyardText',
    mode: 'open' | 'readonly' | 'hidden',
  ): Promise<TextChannel> => {
    const name = CHANNEL_NAMES[key];
    const existing = findText(guild, category.id, name);
    if (existing) return existing;

    const legacy = findText(guild, category.id, LEGACY_CHANNEL_NAMES[key]);
    if (legacy) {
      try {
        await legacy.setName(name);
      } catch {
        // Bỏ qua nếu Discord tạm giới hạn đổi tên kênh
      }
      return legacy;
    }

    const overwrites: OverwriteResolvable[] = [botTextOverwrite(botId)];
    if (mode === 'hidden') {
      overwrites.push({
        id: guild.roles.everyone.id,
        type: OverwriteType.Role,
        deny: [PermissionFlagsBits.ViewChannel],
      });
    } else if (mode === 'readonly') {
      overwrites.push({
        id: guild.roles.everyone.id,
        type: OverwriteType.Role,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.CreatePublicThreads,
          PermissionFlagsBits.AddReactions,
        ],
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

  const guide = await ensureText('guide', 'readonly');
  const lobby = await ensureText('lobby', 'open');
  const village = await ensureText('village', 'open');
  const wolves = await ensureText('wolves', 'hidden');
  const graveyardText = await ensureText('graveyardText', 'hidden');
  const mainVoice = await ensureVoice(CHANNEL_NAMES.mainVoice, false);
  const graveyardVoice = await ensureVoice(CHANNEL_NAMES.graveyardVoice, true);

  return {
    category,
    guide,
    lobby,
    village,
    wolves,
    graveyardText,
    mainVoice,
    graveyardVoice,
  };
}

export async function populateGuideChannel(
  arena: WerewolfArena,
  botId: string,
): Promise<void> {
  try {
    await arena.guide.permissionOverwrites.set([
      botTextOverwrite(botId),
      {
        id: arena.category.guild.id,
        type: OverwriteType.Role,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.CreatePublicThreads,
          PermissionFlagsBits.AddReactions,
        ],
      },
    ]);
    const existing = await arena.guide.messages.fetch({ limit: 10 });
    const botMsgs = existing.filter((m) => m.author.id === botId);
    if (botMsgs.size > 0) {
      await arena.guide.bulkDelete(botMsgs, true).catch(() => undefined);
    }
    for (const payload of buildGuideChannelMessages(arena.category.guild.id)) {
      await arena.guide.send(payload);
    }
  } catch (err) {
    console.warn('[channelManager] Không thể cập nhật #phương-pháp-chơi:', err);
  }
}

export async function createMatchThread(
  parentChannel: TextChannel,
  title: string,
): Promise<ThreadChannel | null> {
  try {
    return await parentChannel.threads.create({
      name: title.slice(0, 95),
      type: ChannelType.PublicThread,
      autoArchiveDuration: ThreadAutoArchiveDuration.OneHour,
      reason: 'Tạo Thread riêng cho ván Ma Sói để giữ kênh gọn gàng.',
    });
  } catch {
    return null;
  }
}

export async function archiveMatchThread(thread: ThreadChannel | null): Promise<void> {
  if (!thread) return;
  try {
    if (!thread.locked) await thread.setLocked(true);
    if (!thread.archived) await thread.setArchived(true);
  } catch {
    // Bỏ qua nếu thiếu quyền Quản lý chủ đề
  }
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
  options: { accusedId?: string | null; silencedPlayerId?: string | null; round?: number } = {},
): Promise<void> {
  const guildId = arena.category.guild.id;
  const { accusedId = null, silencedPlayerId = null, round = 1 } = options;

  const lobbyOverwrites: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
      deny: [
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.SendMessagesInThreads,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.CreatePrivateThreads,
        PermissionFlagsBits.AddReactions,
      ],
    },
  ];
  for (const player of players) {
    if (!player.alive) {
      lobbyOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.SendMessagesInThreads,
          PermissionFlagsBits.AddReactions,
        ],
      });
    }
  }

  const villageOverwrites: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
      deny: [
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.SendMessagesInThreads,
        PermissionFlagsBits.CreatePublicThreads,
        PermissionFlagsBits.CreatePrivateThreads,
        PermissionFlagsBits.AddReactions,
      ],
    },
  ];

  for (const player of players) {
    if (!player.alive) {
      villageOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.SendMessagesInThreads,
          PermissionFlagsBits.AddReactions,
        ],
      });
    } else if (mode === 'day' && player.id === silencedPlayerId) {
      villageOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.SendMessagesInThreads,
        ],
      });
    } else if (mode === 'day' || (mode === 'defense' && player.id === accusedId)) {
      villageOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.SendMessagesInThreads,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      });
    } else {
      villageOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.SendMessagesInThreads,
        ],
      });
    }
  }

  const wolfOverwrites: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
    },
  ];
  for (const player of players) {
    if (!player.alive) {
      wolfOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions],
      });
    } else if (isWolfPackMember(player)) {
      const canSend = mode === 'night' && canHuntTonight(player, players, round);
      wolfOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: canSend
          ? [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ]
          : [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
        deny: canSend ? [] : [PermissionFlagsBits.SendMessages],
      });
    }
  }

  const graveyardTextOverwrites: OverwriteResolvable[] = [
    botTextOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel],
    },
  ];
  const graveyardVoiceOverwrites: OverwriteResolvable[] = [
    botVoiceOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
    },
  ];
  for (const player of players) {
    if (!player.alive) {
      graveyardTextOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      });
      graveyardVoiceOverwrites.push({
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

  const mainVoiceOverwrites: OverwriteResolvable[] = [
    botVoiceOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      allow: [PermissionFlagsBits.ViewChannel],
      deny: [
        PermissionFlagsBits.Connect,
        PermissionFlagsBits.Speak,
        PermissionFlagsBits.Stream,
      ],
    },
  ];
  for (const player of players) {
    if (player.alive) {
      mainVoiceOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
        ],
      });
    } else {
      mainVoiceOverwrites.push({
        id: player.id,
        type: OverwriteType.Member,
        allow: [PermissionFlagsBits.ViewChannel],
        deny: [
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
          PermissionFlagsBits.Stream,
        ],
      });
    }
  }

  await Promise.all([
    safeSetOverwrites(arena.lobby, lobbyOverwrites),
    safeSetOverwrites(arena.village, villageOverwrites),
    safeSetOverwrites(arena.wolves, wolfOverwrites),
    safeSetOverwrites(arena.mainVoice, mainVoiceOverwrites),
    safeSetOverwrites(arena.graveyardText, graveyardTextOverwrites),
    safeSetOverwrites(arena.graveyardVoice, graveyardVoiceOverwrites),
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

  const openVoice: OverwriteResolvable[] = [
    botVoiceOverwrite(botId),
    {
      id: guildId,
      type: OverwriteType.Role,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.Connect,
        PermissionFlagsBits.Speak,
      ],
    },
  ];

  await Promise.all([
    safeSetOverwrites(arena.lobby, openText),
    safeSetOverwrites(arena.village, openText),
    safeSetOverwrites(arena.wolves, hiddenText),
    safeSetOverwrites(arena.mainVoice, openVoice),
    safeSetOverwrites(arena.graveyardText, hiddenText),
    safeSetOverwrites(arena.graveyardVoice, hiddenVoice),
  ]);

  if (purgePrivateMessages) {
    await Promise.all(
      [arena.wolves, arena.graveyardText].map(async (ch) => {
        try {
          await ch.bulkDelete(50, true);
        } catch {
          // Bỏ qua nếu tin nhắn cũ hơn 14 ngày hoặc thiếu quyền
        }
      }),
    );
  }
}
