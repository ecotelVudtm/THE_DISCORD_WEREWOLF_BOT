import { MessageFlags, type Interaction } from 'discord.js';
import { buildHelpView, isHelpTab } from '../ui/helpViews.js';
import { buildOfflineRoleCard } from '../ui/offlineViews.js';
import { buildPersonalRoleCard } from '../ui/onlineViews.js';
import type { OfflineController } from './offlineController.js';
import type { OnlineController } from './onlineController.js';
import type { SessionStore } from './sessionStore.js';

function parseCustomId(customId: string): { mode: string; action: string; extra?: string } | null {
  if (!customId.startsWith('ww:')) return null;
  const parts = customId.split(':');
  if (parts.length < 4) return null;
  const mode = parts[1]!;
  const action = parts[2]!;
  const extra = parts.length > 4 ? parts.slice(4).join(':') : undefined;
  return { mode, action, extra };
}

export async function routeInteraction(
  interaction: Interaction,
  online: OnlineController,
  offline: OfflineController,
  store: SessionStore,
): Promise<void> {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'game') {
        await online.handleCommand(interaction);
      } else if (interaction.commandName === 'offline') {
        await offline.handleCommand(interaction);
      } else if (interaction.commandName === 'role') {
        const guildId = interaction.guildId;
        if (!guildId) {
          await interaction.reply({
            content: 'Lệnh `/role` chỉ dùng được trong máy chủ Discord.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        const onlineSession = store.online.get(guildId);
        const onlinePlayer = onlineSession?.engine.getPlayer(interaction.user.id);
        if (onlineSession && onlinePlayer) {
          await interaction.reply({
            embeds: [buildPersonalRoleCard(onlineSession.engine, onlinePlayer)],
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        const offlineSession = store.offline.get(guildId);
        const offlinePlayer = offlineSession?.engine.getPlayer(interaction.user.id);
        if (offlineSession && offlinePlayer) {
          await interaction.reply({
            embeds: [buildOfflineRoleCard(offlinePlayer, offlineSession.engine)],
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        await interaction.reply({
          content: 'Bạn hiện không tham gia ván Ma Sói nào đang chạy. Hãy vào `#sảnh-chờ` (`/game create`) hoặc `/offline start`.',
          flags: MessageFlags.Ephemeral,
        });
      } else if (interaction.commandName === 'help') {
        const requested = interaction.options.getString('muc') ?? 'overview';
        const tab = isHelpTab(requested) ? requested : 'overview';
        await interaction.reply({
          ...buildHelpView(tab, interaction.guildId ?? 'dm'),
          flags: MessageFlags.Ephemeral,
        });
      }
      return;
    }

    if (interaction.isButton()) {
      const parsed = parseCustomId(interaction.customId);
      if (!parsed) return;
      if (parsed.mode === 'on') {
        await online.handleButton(interaction, parsed.action, parsed.extra);
      } else if (parsed.mode === 'off') {
        await offline.handleButton(interaction, parsed.action, parsed.extra);
      } else if (parsed.mode === 'help') {
        const tab = isHelpTab(parsed.action) ? parsed.action : 'overview';
        const scopeId = interaction.guildId ?? 'dm';
        if (parsed.extra === 'open') {
          await interaction.reply({
            ...buildHelpView(tab, scopeId),
            flags: MessageFlags.Ephemeral,
          });
        } else {
          await interaction.update(buildHelpView(tab, scopeId));
        }
      }
      return;
    }

    if (interaction.isStringSelectMenu()) {
      const parsed = parseCustomId(interaction.customId);
      if (!parsed) return;
      if (parsed.mode === 'on') {
        await online.handleSelect(interaction, parsed.action, parsed.extra);
      } else if (parsed.mode === 'off') {
        await offline.handleSelect(interaction, parsed.action, parsed.extra);
      }
      return;
    }

    if (interaction.isUserSelectMenu()) {
      const parsed = parseCustomId(interaction.customId);
      if (!parsed) return;
      if (parsed.mode === 'off') {
        await offline.handleUserSelect(interaction, parsed.action);
      }
      return;
    }

    if (interaction.isModalSubmit()) {
      const parsed = parseCustomId(interaction.customId);
      if (!parsed) return;
      if (parsed.mode === 'off') {
        await offline.handleModal(interaction, parsed.action);
      }
    }
  } catch (err) {
    console.error('[interactionRouter] Lỗi xử lý tương tác:', err);
    if (!interaction.isRepliable()) return;
    const payload = {
      content: 'Đã xảy ra lỗi khi xử lý thao tác. Vui lòng thử lại.',
      flags: MessageFlags.Ephemeral,
    } as const;
    try {
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(payload);
      } else {
        await interaction.reply(payload);
      }
    } catch {
      // Tương tác đã hết hạn
    }
  }
}
