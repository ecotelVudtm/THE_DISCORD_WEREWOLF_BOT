import {
  ChannelType,
  MessageFlags,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type ModalSubmitInteraction,
  type StringSelectMenuInteraction,
  type TextChannel,
  type UserSelectMenuInteraction,
} from 'discord.js';
import type { TimerConfig } from '../config.js';
import { OfflineEngine } from '../engine/offlineEngine.js';
import type { DeckPreset, OptionalRoleId, RoleId } from '../engine/types.js';
import { archiveMatchThread, createMatchThread } from './channelManager.js';
import type { OfflineSession, SessionStore } from './sessionStore.js';
import {
  buildManualNamesModal,
  buildOfflineGmPanel,
  buildOfflinePublicMessage,
  buildOfflineRemoveSelect,
  buildOfflineRoleCard,
} from '../ui/offlineViews.js';

function formatClockTag(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export class OfflineController {
  constructor(
    private readonly store: SessionStore,
    private readonly timers: TimerConfig,
  ) {}

  private async refreshPublicMessage(session: OfflineSession): Promise<void> {
    if (!session.publicMessage) return;
    try {
      await session.publicMessage.edit(buildOfflinePublicMessage(session.engine));
    } catch {
      // Bỏ qua nếu tin nhắn đã bị xóa
    }
  }

  private renderPanel(session: OfflineSession, notice?: string) {
    return buildOfflineGmPanel(session.engine, {
      showRoles: session.showRoles,
      manualSelectedPlayerId: session.manualSelectedPlayerId,
      notice,
    });
  }

  async handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    const guild = interaction.guild;
    if (!guild || !interaction.channel?.isTextBased() || interaction.channel.isDMBased()) {
      await interaction.reply({
        content: 'Lệnh này chỉ dùng được trong kênh văn bản của máy chủ.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const sub = interaction.options.getSubcommand(false) ?? 'start';

    if (sub === 'cancel') {
      const session = this.store.offline.get(guild.id);
      if (!session) {
        await interaction.reply({
          content: 'Hiện không có phiên Trợ lý Offline nào đang chạy.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      if (session.engine.gmId !== interaction.user.id) {
        await interaction.reply({
          content: 'Chỉ Quản trò đã mở phiên mới có thể kết thúc.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      this.store.clearOfflineTimer(session);
      if (session.publicMessage) {
        try {
          await session.publicMessage.edit({ components: [] });
        } catch {
          // Ignore
        }
      }
      await archiveMatchThread(session.offlineThread);
      this.store.offline.delete(guild.id);
      await interaction.reply({
        content: 'Đã đóng phiên Trợ lý Quản trò Offline và lưu trữ Thread.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'panel') {
      const session = this.store.offline.get(guild.id);
      if (!session) {
        await interaction.reply({
          content: 'Chưa có phiên Trợ lý Offline. Dùng `/offline start` để mở mới.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      if (session.engine.gmId !== interaction.user.id) {
        await interaction.reply({
          content: 'Chỉ Quản trò của phiên này mới mở được bảng điều khiển.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      await interaction.reply({
        ...this.renderPanel(session),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const existing = this.store.offline.get(guild.id);
    if (existing) {
      if (existing.engine.gmId === interaction.user.id) {
        await interaction.reply({
          ...this.renderPanel(existing, 'Phiên hiện tại vẫn đang mở.'),
          flags: MessageFlags.Ephemeral,
        });
      } else {
        await interaction.reply({
          content: 'Đã có một phiên Trợ lý Offline khác đang chạy trong máy chủ này.',
          flags: MessageFlags.Ephemeral,
        });
      }
      return;
    }

    const engine = new OfflineEngine(guild.id, interaction.user.id);
    const offlineThread =
      interaction.channel.type === ChannelType.GuildText
        ? await createMatchThread(
            interaction.channel as TextChannel,
            `Ma Sói Offline - ${formatClockTag()}`,
          )
        : null;
    const targetChannel = offlineThread ?? interaction.channel;
    const publicMessage = await targetChannel.send(buildOfflinePublicMessage(engine));

    const session: OfflineSession = {
      guildId: guild.id,
      channelId: targetChannel.id,
      offlineThread,
      engine,
      publicMessage,
      showRoles: false,
      manualSelectedPlayerId: null,
      discussionTimer: null,
      timerNonce: 0,
    };
    this.store.offline.set(guild.id, session);

    await interaction.reply({
      ...this.renderPanel(
        session,
        offlineThread
          ? `Đã mở bàn chơi trong Thread riêng <#${offlineThread.id}>.`
          : 'Đã mở bàn chơi công khai. Thêm người chơi để bắt đầu.',
      ),
      flags: MessageFlags.Ephemeral,
    });
  }

  private ensureGm(session: OfflineSession, userId: string): boolean {
    return session.engine.gmId === userId;
  }

  async handleButton(
    interaction: ButtonInteraction,
    action: string,
    extra?: string,
  ): Promise<void> {
    const guild = interaction.guild;
    if (!guild) return;

    await this.store.withGuildLock(guild.id, async () => {
      const session = this.store.offline.get(guild.id);
      if (!session) {
        await interaction.reply({
          content: 'Phiên Trợ lý Offline này đã kết thúc.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (action === 'peek') {
        const player = session.engine.getPlayer(interaction.user.id);
        if (!player) {
          await interaction.reply({
            content: 'Bạn không nằm trong danh sách người chơi của ván này.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        await interaction.reply({
          embeds: [buildOfflineRoleCard(player, session.engine)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (!this.ensureGm(session, interaction.user.id)) {
        await interaction.reply({
          content: 'Chỉ Quản trò mới thao tác được bảng điều khiển này.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (action === 'panel') {
        await interaction.reply({ ...this.renderPanel(session), flags: MessageFlags.Ephemeral });
        return;
      }

      if (action === 'open_names') {
        await interaction.showModal(buildManualNamesModal(guild.id));
        return;
      }

      if (action === 'clear_one') {
        await interaction.reply({
          ...buildOfflineRemoveSelect(session.engine),
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (action === 'preset' && extra) {
        session.engine.setPreset(extra as DeckPreset);
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'deal_random') {
        const res = session.engine.dealRandomRoles();
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await this.refreshPublicMessage(session);
        await interaction.update(
          this.renderPanel(
            session,
            'Đã phát bài ngẫu nhiên! Người chơi bấm [Xem vai bí mật] trên bàn chơi.',
          ),
        );
        return;
      }

      if (action === 'enter_manual') {
        const res = session.engine.enterManualAssign();
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        session.manualSelectedPlayerId = session.engine.players[0]?.id ?? null;
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'm_back') {
        session.engine.backToSetup();
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'm_confirm') {
        const res = session.engine.confirmManualAssign();
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session, 'Đã gán vai xong. Bắt đầu Đêm 1.'));
        return;
      }

      if (action === 'n_prev') {
        session.engine.prevStep();
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_next') {
        session.engine.nextStep();
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_witch_heal') {
        const res = session.engine.setWitchHeal(!session.engine.nightActions.witchHealUsed);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_tm_toggle') {
        const res = session.engine.setTroublemakerActivated(
          !session.engine.nightActions.troublemakerActivated,
        );
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_finish') {
        session.engine.completeNightChecklist();
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'roles_peek') {
        session.showRoles = !session.showRoles;
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'to_day') {
        session.engine.enterDayOrEnd();
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session));
        if (session.engine.phase === 'ENDED') {
          await archiveMatchThread(session.offlineThread);
        }
        return;
      }

      if (action === 'day_timer') {
        this.startDiscussionTimer(guild, session);
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session, 'Đã bật đồng hồ thảo luận 3 phút.'));
        return;
      }

      if (action === 'day_skip') {
        this.store.clearOfflineTimer(session);
        session.engine.recordDayLynch(null);
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session, 'Không treo cổ ai. Đã sang đêm mới.'));
      }
    });
  }

  private startDiscussionTimer(guild: Guild, session: OfflineSession): void {
    this.store.clearOfflineTimer(session);
    const nonce = session.timerNonce;
    const durationSec = this.timers.dayDiscussionSec;
    session.engine.discussionEndsAt = Date.now() + durationSec * 1000;

    session.discussionTimer = setTimeout(() => {
      void this.store.withGuildLock(guild.id, async () => {
        if (this.store.offline.get(guild.id) !== session) return;
        if (session.timerNonce !== nonce) return;
        session.engine.discussionEndsAt = null;
        await this.refreshPublicMessage(session);
        try {
          const ch = await guild.channels.fetch(session.channelId);
          if (ch?.isTextBased() && !ch.isDMBased()) {
            await ch.send({
              content: `<@${session.engine.gmId}> Đã hết 3 phút thảo luận ban ngày!`,
            });
          }
        } catch {
          // Ignore
        }
      });
    }, durationSec * 1000);
  }

  async handleUserSelect(
    interaction: UserSelectMenuInteraction,
    action: string,
  ): Promise<void> {
    const guild = interaction.guild;
    if (!guild || action !== 'add_users') return;

    await this.store.withGuildLock(guild.id, async () => {
      const session = this.store.offline.get(guild.id);
      if (!session || !this.ensureGm(session, interaction.user.id)) {
        await interaction.reply({
          content: 'Chỉ Quản trò mới thao tác được bảng điều khiển này.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      for (const [id, user] of interaction.users) {
        const member = interaction.members.get(id);
        const displayName =
          member && 'displayName' in member ? member.displayName : user.displayName || user.username;
        session.engine.addDiscordPlayer(id, displayName);
      }

      await this.refreshPublicMessage(session);
      await interaction.update(
        this.renderPanel(session, `Đã thêm ${interaction.users.size} người chơi.`),
      );
    });
  }

  async handleSelect(
    interaction: StringSelectMenuInteraction,
    action: string,
    extra?: string,
  ): Promise<void> {
    const guild = interaction.guild;
    if (!guild) return;

    await this.store.withGuildLock(guild.id, async () => {
      const session = this.store.offline.get(guild.id);
      if (!session || !this.ensureGm(session, interaction.user.id)) {
        await interaction.reply({
          content: 'Chỉ Quản trò mới thao tác được bảng điều khiển này.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      const value = interaction.values[0];
      if (!value) return;

      if (action === 'toggle_role') {
        session.engine.toggleRole(value as OptionalRoleId);
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'remove_user') {
        session.engine.removePlayer(value);
        await this.refreshPublicMessage(session);
        await interaction.update({ content: 'Đã xóa người chơi khỏi danh sách.', components: [] });
        return;
      }

      if (action === 'm_player') {
        session.manualSelectedPlayerId = value;
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'm_role' && extra && extra !== 'none') {
        const res = session.engine.assignRole(extra, value as RoleId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        const nextUnassigned = session.engine.players.find((p) => !p.role);
        if (nextUnassigned) session.manualSelectedPlayerId = nextUnassigned.id;
        await interaction.update(this.renderPanel(session));
        return;
      }

      const targetId = value === '__none__' ? null : value;

      if (action === 'n_wolf') {
        const res = session.engine.setWolfTarget(targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_guard') {
        const res = session.engine.setGuardTarget(targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_priest') {
        const res = session.engine.setPriestTarget(targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_witch_poison') {
        const res = session.engine.setWitchPoison(targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_seer') {
        const res = session.engine.setSeerTarget(targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_pi') {
        const res = session.engine.setPiTarget(targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_spell') {
        session.engine.setSpellcasterTarget(targetId);
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_dop') {
        session.engine.setDoppelgangerTarget(targetId);
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'n_dire') {
        session.engine.setDireWolfCompanion(targetId);
        await interaction.update(this.renderPanel(session));
        return;
      }

      if (action === 'hunter') {
        const res = session.engine.submitHunterShot(targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session));
        if (session.engine.phase === 'ENDED') {
          await archiveMatchThread(session.offlineThread);
        }
        return;
      }

      if (action === 'day_lynch') {
        this.store.clearOfflineTimer(session);
        const res = session.engine.recordDayLynch(value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await this.refreshPublicMessage(session);
        await interaction.update(this.renderPanel(session));
        if (session.engine.phase === 'ENDED') {
          await archiveMatchThread(session.offlineThread);
        }
      }
    });
  }

  async handleModal(interaction: ModalSubmitInteraction, action: string): Promise<void> {
    const guild = interaction.guild;
    if (!guild || action !== 'names_modal') return;

    await this.store.withGuildLock(guild.id, async () => {
      const session = this.store.offline.get(guild.id);
      if (!session || !this.ensureGm(session, interaction.user.id)) {
        await interaction.reply({
          content: 'Chỉ Quản trò mới thao tác được bảng điều khiển này.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      const raw = interaction.fields.getTextInputValue('names');
      const names = raw
        .split(/[\r\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = session.engine.addManualNames(names);
      await this.refreshPublicMessage(session);
      await interaction.reply({
        ...this.renderPanel(session, `Đã thêm ${res.data ?? 0} người chơi.`),
        flags: MessageFlags.Ephemeral,
      });
    });
  }
}
