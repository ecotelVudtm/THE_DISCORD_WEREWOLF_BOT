import {
  MessageFlags,
  PermissionFlagsBits,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type StringSelectMenuInteraction,
} from 'discord.js';
import type { TimerConfig } from '../config.js';
import { buildRoleDeck } from '../engine/balancer.js';
import { GameEngine } from '../engine/gameEngine.js';
import type { DeckPreset, OptionalRoleId } from '../engine/types.js';
import {
  applyPhasePermissions,
  archiveMatchThread,
  createMatchThread,
  ensureArena,
  populateGuideChannel,
  resetArenaPermissions,
} from './channelManager.js';
import type { OnlineSession, SessionStore } from './sessionStore.js';
import {
  applyDefenseVoice,
  gatherPlayersToMainVoice,
  moveToGraveyard,
  muteAllAliveForNight,
  muteNonPlayersInMainVoice,
  resetVoiceAfterGame,
  unmuteAliveForDay,
} from './voiceManager.js';
import { buildHelpView } from '../ui/helpViews.js';
import {
  buildDawnSummaryView,
  buildDayDiscussionView,
  buildDefenseView,
  buildGraveyardWelcomeEmbed,
  buildHunterShotView,
  buildJudgementResultEmbed,
  buildJudgementView,
  buildLobbyView,
  buildNightStartedPublicView,
  buildNominationSkippedEmbed,
  buildNominationView,
  buildPersonalNightActionView,
  buildPersonalRoleCard,
  buildVictoryView,
  buildWolfNightPrompt,
} from '../ui/onlineViews.js';
import { EmbedBuilder } from 'discord.js';
import { COLORS, formatFactionDot, formatRoleName } from '../ui/theme.js';

function formatClockTag(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export class OnlineController {
  constructor(
    private readonly store: SessionStore,
    private readonly timers: TimerConfig,
    private readonly botId: string,
  ) {}

  private isHostOrAdmin(session: OnlineSession, userId: string, isAdmin: boolean): boolean {
    return session.engine.hostId === userId || isAdmin;
  }

  private schedule(session: OnlineSession, durationSec: number, fn: () => Promise<void>): number {
    this.store.clearOnlineTimer(session);
    const nonce = session.phaseNonce;
    const endsAt = Date.now() + durationSec * 1000;
    session.engine.phaseEndsAt = endsAt;
    session.timer = setTimeout(() => {
      void this.store.withGuildLock(session.guildId, async () => {
        if (this.store.online.get(session.guildId) !== session) return;
        if (session.phaseNonce !== nonce) return;
        await fn();
      });
    }, durationSec * 1000);
    return endsAt;
  }

  private async disableActiveMessage(session: OnlineSession): Promise<void> {
    if (!session.activeVillageMessage) return;
    try {
      await session.activeVillageMessage.edit({ components: [] });
    } catch {
      // Tin nhắn có thể đã bị xóa
    }
    session.activeVillageMessage = null;
  }

  private async flushNotifications(guild: Guild, session: OnlineSession): Promise<void> {
    const items = session.engine.roleNotifications.splice(0);
    await Promise.all(
      items.map(async (note) => {
        try {
          const user = await guild.client.users.fetch(note.playerId);
          await user.send({ content: note.message });
        } catch {
          // Người chơi khóa DM vẫn thấy trong nút [Xem vai bí mật]
        }
      }),
    );
  }

  async handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    const guild = interaction.guild;
    if (!guild) {
      await interaction.reply({
        content: 'Lệnh này chỉ dùng được trong máy chủ Discord.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels)) {
        await interaction.reply({
          content: 'Bạn cần quyền Quản lý kênh để thiết lập khu vực Ma Sói.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const arena = await ensureArena(guild, this.botId);
      await populateGuideChannel(arena, this.botId);
      await interaction.editReply({
        content: [
          `Đã sẵn sàng danh mục **${arena.category.name}**.`,
          `- Hướng dẫn cố định: <#${arena.guide.id}>`,
          `- Tạo sảnh chơi: <#${arena.lobby.id}> bằng lệnh \`/game create\``,
          `- Kênh Voice chính: <#${arena.mainVoice.id}>`,
        ].join('\n'),
      });
      return;
    }

    if (sub === 'roles') {
      await interaction.reply({
        ...buildHelpView('village', guild.id),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'status') {
      const session = this.store.online.get(guild.id);
      if (!session) {
        await interaction.reply({
          content: 'Hiện không có ván Ma Sói Online nào đang chạy.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      await interaction.reply({
        content: `Trạng thái: **${session.engine.phase}** · Vòng **${session.engine.round}** · Sống **${session.engine.getAlivePlayers().length}/${session.engine.players.length}**`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (sub === 'gather') {
      const session = this.store.online.get(guild.id);
      if (!session) {
        await interaction.reply({
          content: 'Hiện không có ván Ma Sói Online nào đang mở.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const moved = await gatherPlayersToMainVoice(guild, session.arena, session.engine.players);
      await interaction.editReply({
        content:
          moved > 0
            ? `Đã kéo **${moved}** người chơi vào <#${session.arena.mainVoice.id}>.`
            : `Mọi người chơi đang trong Voice đều đã ở <#${session.arena.mainVoice.id}> (hoặc chưa vào kênh thoại nào).`,
      });
      return;
    }

    if (sub === 'create') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await this.store.withGuildLock(guild.id, async () => {
        if (this.store.online.has(guild.id)) {
          await interaction.editReply({
            content: 'Đã có một ván Ma Sói Online đang hoạt động. Dùng `/game cancel` để hủy trước.',
          });
          return;
        }
        const arena = await ensureArena(guild, this.botId);
        const guideMsgs = await arena.guide.messages.fetch({ limit: 1 }).catch(() => null);
        if (!guideMsgs || guideMsgs.size === 0) {
          await populateGuideChannel(arena, this.botId);
        }
        await resetArenaPermissions(arena, this.botId, false);
        const engine = new GameEngine(guild.id, interaction.user.id);
        const member = await guild.members.fetch(interaction.user.id).catch(() => null);
        engine.addPlayer(interaction.user.id, member?.displayName ?? interaction.user.username);

        const lobbyMsg = await arena.lobby.send(buildLobbyView(engine));
        const session: OnlineSession = {
          guildId: guild.id,
          arena,
          engine,
          lobbyMessage: lobbyMsg,
          matchChannel: arena.village,
          matchThread: null,
          activeVillageMessage: null,
          wolfPromptMessage: null,
          witchDraftHeal: false,
          witchDraftPoisonId: null,
          cupidFirstPick: null,
          hoodlumFirstPick: null,
          phaseNonce: 0,
          timer: null,
        };
        this.store.online.set(guild.id, session);
        await interaction.editReply({
          content: `Đã tạo sảnh chờ tại <#${arena.lobby.id}>. Xem luật tại <#${arena.guide.id}>.`,
        });
      });
      return;
    }

    if (sub === 'start') {
      await this.store.withGuildLock(guild.id, async () => {
        const session = this.store.online.get(guild.id);
        if (!session) {
          await interaction.reply({
            content: 'Chưa có sảnh chờ nào. Hãy dùng `/game create`.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        const isAdmin = Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild));
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng mới có thể bắt đầu ván đấu.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const result = await this.startMatch(guild, session);
        await interaction.editReply({
          content: result.ok
            ? `Ván đấu đã bắt đầu tại <#${session.matchChannel.id}>!`
            : result.error ?? 'Không thể bắt đầu.',
        });
      });
      return;
    }

    if (sub === 'cancel') {
      await this.store.withGuildLock(guild.id, async () => {
        const session = this.store.online.get(guild.id);
        if (!session) {
          await interaction.reply({
            content: 'Không có ván đấu nào để hủy.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        const isAdmin = Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild));
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng hoặc Quản trị viên mới có thể hủy ván đấu.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await this.cleanupSession(guild, session, 'Ván đấu đã bị hủy bởi chủ phòng.');
        await interaction.editReply({ content: 'Đã hủy ván đấu, đóng Thread và đặt lại quyền kênh.' });
      });
    }
  }

  async handleButton(interaction: ButtonInteraction, action: string, extra?: string): Promise<void> {
    const guild = interaction.guild;
    if (!guild) return;

    await this.store.withGuildLock(guild.id, async () => {
      const session = this.store.online.get(guild.id);
      if (!session) {
        await interaction.reply({
          content: 'Phiên chơi này đã kết thúc.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      const isAdmin = Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild));

      if (action === 'join') {
        const member = await guild.members.fetch(interaction.user.id).catch(() => null);
        const res = session.engine.addPlayer(
          interaction.user.id,
          member?.displayName ?? interaction.user.username,
        );
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildLobbyView(session.engine));
        return;
      }

      if (action === 'leave') {
        const res = session.engine.removePlayer(interaction.user.id);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildLobbyView(session.engine));
        return;
      }

      if (action === 'preset' && extra) {
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng mới đổi được bộ bài.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        session.engine.setPreset(extra as DeckPreset);
        await interaction.update(buildLobbyView(session.engine));
        return;
      }

      if (action === 'reveal') {
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng mới chỉnh được thiết lập này.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        session.engine.toggleRevealOnDeath();
        await interaction.update(buildLobbyView(session.engine));
        return;
      }

      if (action === 'gather') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const moved = await gatherPlayersToMainVoice(guild, session.arena, session.engine.players);
        await interaction.editReply({
          content:
            moved > 0
              ? `Đã chuyển **${moved}** người chơi vào <#${session.arena.mainVoice.id}>.`
              : `Không có ai cần chuyển thêm vào <#${session.arena.mainVoice.id}>.`,
        });
        return;
      }

      if (action === 'start') {
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng mới bắt đầu được ván đấu.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const res = await this.startMatch(guild, session);
        await interaction.editReply({
          content: res.ok
            ? `Đã chia vai, gom Voice và mở Thread ván đấu tại <#${session.matchChannel.id}>.`
            : res.error!,
        });
        return;
      }

      if (action === 'cancel') {
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng hoặc Quản trị viên mới hủy được phòng.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await this.cleanupSession(guild, session, 'Sảnh chờ đã bị hủy.');
        await interaction.editReply({ content: 'Đã hủy sảnh chờ.' });
        return;
      }

      if (action === 'my_role') {
        const player = session.engine.getPlayer(interaction.user.id);
        if (!player) {
          await interaction.reply({
            content: 'Bạn không tham gia ván đấu này.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        await interaction.reply({
          embeds: [buildPersonalRoleCard(session.engine, player)],
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (action === 'night_action') {
        const player = session.engine.getPlayer(interaction.user.id);
        if (!player) {
          await interaction.reply({
            content: 'Bạn không tham gia ván đấu này.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        await interaction.reply({
          ...buildPersonalNightActionView(session.engine, player, {
            firstPick:
              player.role === 'cupid'
                ? session.cupidFirstPick
                : player.role === 'hoodlum'
                  ? session.hoodlumFirstPick
                  : null,
            witchHeal: session.witchDraftHeal,
            witchPoison: session.witchDraftPoisonId,
          }),
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (action === 'grave_log') {
        const player = session.engine.getPlayer(interaction.user.id);
        const isDeadPlayer = Boolean(player && !player.alive);
        const gameEnded = session.engine.phase === 'ENDED';
        if (!isDeadPlayer && !gameEnded) {
          await interaction.reply({
            content: 'Chỉ người chơi đã chết ở Nghĩa Địa mới được xem nhật ký toàn cục.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        const embed = new EmbedBuilder()
          .setColor(COLORS.GRAVEYARD)
          .setTitle('Nhật ký Nghĩa Địa (Chỉ người đã chết)')
          .setDescription(
            session.engine.nightEventsLog.join('\n\n') || 'Chưa có biến động đêm nào.',
          );
        await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
        return;
      }

      if (action === 'act_tm' && (extra === 'yes' || extra === 'no')) {
        const res = session.engine.submitTroublemaker(interaction.user.id, extra === 'yes');
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        const player = session.engine.getPlayer(interaction.user.id)!;
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) {
          await this.finishNightMain(guild, session);
        }
        return;
      }

      if (action === 'witch_heal') {
        const witch = session.engine.getAliveByRole('witch')[0];
        if (!witch || witch.id !== interaction.user.id) {
          await interaction.reply({
            content: 'Chỉ Phù thủy còn sống mới thao tác được.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        session.witchDraftHeal = !session.witchDraftHeal;
        await interaction.update(
          buildPersonalNightActionView(session.engine, witch, {
            witchHeal: session.witchDraftHeal,
            witchPoison: session.witchDraftPoisonId,
          }),
        );
        return;
      }

      if (action === 'witch_confirm') {
        const res = session.engine.submitWitchDecision(
          interaction.user.id,
          session.witchDraftHeal,
          session.witchDraftPoisonId,
        );
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        const witch = session.engine.getPlayer(interaction.user.id)!;
        await interaction.update(
          buildPersonalNightActionView(session.engine, witch, {
            witchHeal: session.witchDraftHeal,
            witchPoison: session.witchDraftPoisonId,
          }),
        );
        await this.resolveAndAdvanceFromNight(guild, session);
        return;
      }

      if (action === 'ready_vote') {
        const res = session.engine.toggleReadyForVote(interaction.user.id);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        if (res.data!.reachedMajority) {
          await interaction.deferUpdate();
          await this.beginNomination(guild, session);
          return;
        }
        const endsAt = session.engine.phaseEndsAt ?? Date.now();
        await interaction.update(buildDayDiscussionView(session.engine, endsAt));
        return;
      }

      if (action === 'force_nom') {
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng mới có thể chuyển vòng ngay.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        if (session.engine.phase !== 'DAY_DISCUSSION') return;
        await interaction.deferUpdate();
        await this.beginNomination(guild, session);
        return;
      }

      if (action === 'end_defense') {
        if (
          session.engine.accusedId !== interaction.user.id &&
          !this.isHostOrAdmin(session, interaction.user.id, isAdmin)
        ) {
          await interaction.reply({
            content: 'Chỉ người đang biện hộ hoặc chủ phòng mới kết thúc sớm được.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        if (session.engine.phase !== 'DAY_DEFENSE') return;
        await interaction.deferUpdate();
        await this.beginJudgement(guild, session);
        return;
      }

      if (action === 'judge' && (extra === 'guilty' || extra === 'innocent')) {
        const res = session.engine.submitJudgementVote(interaction.user.id, extra);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        if (session.engine.allEligibleJudged()) {
          await interaction.deferUpdate();
          await this.finishJudgement(guild, session);
          return;
        }
        const endsAt = session.engine.phaseEndsAt ?? Date.now();
        await interaction.update(buildJudgementView(session.engine, endsAt));
      }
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
      const session = this.store.online.get(guild.id);
      if (!session) {
        await interaction.reply({
          content: 'Phiên chơi này đã kết thúc.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      const value = interaction.values[0];
      if (!value) return;
      const isAdmin = Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild));

      if (action === 'toggle_role') {
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng mới chỉnh được danh sách vai.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        session.engine.toggleRole(value as OptionalRoleId);
        await interaction.update(buildLobbyView(session.engine));
        return;
      }

      if (action === 'wolf_vote') {
        const res = session.engine.submitWolfVote(interaction.user.id, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        const endsAt = session.engine.phaseEndsAt ?? Date.now();
        await interaction.update(buildWolfNightPrompt(session.engine, endsAt));
        if (session.engine.isNightMainComplete()) {
          await this.finishNightMain(guild, session);
        }
        return;
      }

      const player = session.engine.getPlayer(interaction.user.id);
      if (!player) {
        await interaction.reply({
          content: 'Bạn không tham gia ván đấu này.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (action === 'act_guard') {
        const res = session.engine.submitGuardProtect(interaction.user.id, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'act_priest') {
        const res = session.engine.submitPriestBless(
          interaction.user.id,
          value === '__skip__' ? null : value,
        );
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'act_seer') {
        const res = session.engine.submitSeerInspect(interaction.user.id, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'act_pi') {
        const res = session.engine.submitPiInspect(
          interaction.user.id,
          value === '__skip__' ? null : value,
        );
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'act_spell') {
        const res = session.engine.submitSpellcasterSilence(interaction.user.id, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'act_dop') {
        const res = session.engine.submitDoppelganger(interaction.user.id, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'act_dire') {
        const res = session.engine.submitDireWolfCompanion(interaction.user.id, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'act_cupid') {
        if (!extra || extra === 'first') {
          session.cupidFirstPick = value;
          await interaction.update(
            buildPersonalNightActionView(session.engine, player, { firstPick: value }),
          );
          return;
        }
        const res = session.engine.submitCupidLovers(interaction.user.id, extra, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        session.cupidFirstPick = null;
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        // Nhắn riêng cho cặp đôi
        for (const id of [extra, value]) {
          const partnerId = id === extra ? value : extra;
          const partnerName = session.engine.getPlayer(partnerId)?.displayName ?? partnerId;
          session.engine.roleNotifications.push({
            playerId: id,
            message: `Bạn đã được Thần tình yêu ghép đôi với **${partnerName}**. Nếu 1 người chết, người kia chết theo.`,
          });
        }
        await this.flushNotifications(guild, session);
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'act_hoodlum') {
        if (!extra || extra === 'first') {
          session.hoodlumFirstPick = value;
          await interaction.update(
            buildPersonalNightActionView(session.engine, player, { firstPick: value }),
          );
          return;
        }
        const res = session.engine.submitHoodlum(interaction.user.id, extra, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        session.hoodlumFirstPick = null;
        await interaction.update(buildPersonalNightActionView(session.engine, player));
        if (session.engine.isNightMainComplete()) await this.finishNightMain(guild, session);
        return;
      }

      if (action === 'witch_poison') {
        if (player.role !== 'witch') {
          await interaction.reply({
            content: 'Chỉ Phù thủy còn sống mới thao tác được.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        session.witchDraftPoisonId = value === '__none__' ? null : value;
        await interaction.update(
          buildPersonalNightActionView(session.engine, player, {
            witchHeal: session.witchDraftHeal,
            witchPoison: session.witchDraftPoisonId,
          }),
        );
        return;
      }

      if (action === 'hunter_shot') {
        const targetId = value === '__none__' ? null : value;
        const res = session.engine.submitHunterShot(interaction.user.id, targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.deferUpdate();
        await this.afterHunterShot(guild, session, res.data!.victimIds);
        return;
      }

      if (action === 'nom_vote') {
        const targetId = value === '__abstain__' ? null : value;
        const res = session.engine.submitNominationVote(interaction.user.id, targetId);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        if (session.engine.allAliveNominated()) {
          await interaction.deferUpdate();
          await this.finishNomination(guild, session);
          return;
        }
        const endsAt = session.engine.phaseEndsAt ?? Date.now();
        await interaction.update(buildNominationView(session.engine, endsAt));
      }
    });
  }

  private async startMatch(
    guild: Guild,
    session: OnlineSession,
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      buildRoleDeck(session.engine.players.length, session.engine.roleConfig);
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Không đủ người chơi.' };
    }

    const res = session.engine.startGame();
    if (!res.ok) return res;

    if (session.lobbyMessage) {
      try {
        await session.lobbyMessage.edit({ components: [] });
      } catch {
        // Ignore
      }
    }

    // Tự động tạo Thread riêng trong #san-lang để không làm loạn kênh
    const thread = await createMatchThread(
      session.arena.village,
      `Ván Ma Sói - ${formatClockTag()}`,
    );
    session.matchThread = thread;
    session.matchChannel = thread ?? session.arena.village;

    // Tự động kéo mọi người chơi đã đăng ký đang ở Voice khác về Phòng Voice Chính và khóa mic người ngoài
    const moved = await gatherPlayersToMainVoice(guild, session.arena, session.engine.players);
    await muteNonPlayersInMainVoice(guild, session.arena, session.engine.players);
    if (moved > 0) {
      await session.matchChannel
        .send({ content: `Đã tự động di chuyển **${moved}** người chơi vào <#${session.arena.mainVoice.id}>.` })
        .catch(() => undefined);
    }

    // Gửi DM vai trò màu sắc theo từng phe
    await Promise.all(
      session.engine.players.map(async (p) => {
        if (!p.role) return;
        try {
          const user = await guild.client.users.fetch(p.id);
          await user.send({ embeds: [buildPersonalRoleCard(session.engine, p)] });
        } catch {
          // Người chơi khóa DM vẫn bấm được nút [Xem vai bí mật] trong Thread
        }
      }),
    );

    await this.beginNightPhase(guild, session);
    return { ok: true };
  }

  private async beginNightPhase(guild: Guild, session: OnlineSession): Promise<void> {
    session.witchDraftHeal = false;
    session.witchDraftPoisonId = null;
    session.cupidFirstPick = null;
    session.hoodlumFirstPick = null;

    await this.flushNotifications(guild, session);
    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'night', {
      round: session.engine.round,
    });
    await muteAllAliveForNight(guild, session.engine.players);

    const endsAt = this.schedule(session, this.timers.nightMainSec, () =>
      this.finishNightMain(guild, session),
    );

    await session.matchChannel.send(buildNightStartedPublicView(session.engine, endsAt));

    if (session.engine.getAliveWolves().length > 0) {
      session.wolfPromptMessage = await session.arena.wolves
        .send(buildWolfNightPrompt(session.engine, endsAt))
        .catch(() => null);
    }
  }

  private async finishNightMain(guild: Guild, session: OnlineSession): Promise<void> {
    if (session.engine.phase !== 'NIGHT_MAIN') return;
    this.store.clearOnlineTimer(session);

    const res = session.engine.finalizeNightMain();
    if (res.nextPhase === 'NIGHT_WITCH') {
      const endsAt = this.schedule(session, this.timers.nightWitchSec, async () => {
        if (session.engine.phase !== 'NIGHT_WITCH') return;
        await this.resolveAndAdvanceFromNight(guild, session);
      });
      const witch = session.engine.getAliveByRole('witch')[0];
      if (witch) {
        try {
          const user = await guild.client.users.fetch(witch.id);
          await user.send({
            content: `Đến lượt **Phù thủy** Đêm ${session.engine.round}! Hãy bấm nút **[Dùng kỹ năng đêm]** trong <#${session.matchChannel.id}>.`,
          });
        } catch {
          // Ignore DM error
        }
      }
      await session.matchChannel
        .send({
          content: `Đang chờ **Phù thủy** hành động (bấm **[Dùng kỹ năng đêm]** ở tin trên). Hạn <t:${Math.floor(endsAt / 1000)}:R>.`,
        })
        .catch(() => undefined);
      return;
    }

    await this.handleNightResolutionOutput(guild, session, res.resolution!);
  }

  private async resolveAndAdvanceFromNight(guild: Guild, session: OnlineSession): Promise<void> {
    this.store.clearOnlineTimer(session);
    const resolution = session.engine.finalizeNight();
    await this.handleNightResolutionOutput(guild, session, resolution);
  }

  private async handleNightResolutionOutput(
    guild: Guild,
    session: OnlineSession,
    resolution: NonNullable<GameEngine['lastNightResolution']>,
  ): Promise<void> {
    await this.flushNotifications(guild, session);
    await session.matchChannel.send({
      embeds: [buildDawnSummaryView(session.engine, resolution)],
    });

    if (resolution.deaths.length > 0) {
      const deadIds = resolution.deaths.map((d) => d.playerId);
      const deadNames = deadIds.map((id) => session.engine.getPlayer(id)?.displayName ?? id);
      await moveToGraveyard(guild, session.arena, deadIds);
      await session.arena.graveyardText
        .send({ embeds: [buildGraveyardWelcomeEmbed(deadNames)] })
        .catch(() => undefined);
    }

    if (session.engine.phase === 'HUNTER_SHOT') {
      await this.beginHunterShot(guild, session);
      return;
    }
    if (session.engine.phase === 'ENDED') {
      await this.finishGame(guild, session);
      return;
    }
    await this.beginDayDiscussion(guild, session);
  }

  private async beginHunterShot(guild: Guild, session: OnlineSession): Promise<void> {
    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'day', {
      silencedPlayerId: session.engine.silencedPlayerId,
    });
    const endsAt = this.schedule(session, this.timers.hunterShotSec, async () => {
      if (session.engine.phase !== 'HUNTER_SHOT' || !session.engine.hunterPendingId) return;
      const res = session.engine.submitHunterShot(session.engine.hunterPendingId, null);
      if (res.ok) await this.afterHunterShot(guild, session, []);
    });
    session.activeVillageMessage = await session.matchChannel.send(
      buildHunterShotView(session.engine, endsAt),
    );
  }

  private async afterHunterShot(
    guild: Guild,
    session: OnlineSession,
    victimIds: readonly string[],
  ): Promise<void> {
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    if (victimIds.length > 0) {
      const names = victimIds.map((id) => {
        const v = session.engine.getPlayer(id);
        const roleSuffix =
          session.engine.roleConfig.revealRoleOnDeath && v?.role
            ? ` (${formatFactionDot(v.role)} ${formatRoleName(v.role)})`
            : '';
        return `**${v?.displayName ?? id}**${roleSuffix}`;
      });
      await session.matchChannel.send({
        content: `Thợ săn đã nổ súng kéo theo: ${names.join(', ')}.`,
      });
      await moveToGraveyard(guild, session.arena, victimIds);
      await session.arena.graveyardText
        .send({ embeds: [buildGraveyardWelcomeEmbed(victimIds.map((id) => session.engine.getPlayer(id)?.displayName ?? id))] })
        .catch(() => undefined);
    } else {
      await session.matchChannel.send({ content: 'Thợ săn chọn không bắn ai trước khi rời đi.' });
    }

    if (session.engine.phase === 'HUNTER_SHOT') {
      await this.beginHunterShot(guild, session);
    } else if (session.engine.phase === 'ENDED') {
      await this.finishGame(guild, session);
    } else if (session.engine.phase === 'NIGHT_MAIN') {
      await this.beginNightPhase(guild, session);
    } else if (session.engine.phase === 'DAY_NOMINATION') {
      await this.beginNomination(guild, session);
    } else {
      await this.beginDayDiscussion(guild, session);
    }
  }

  private async beginDayDiscussion(guild: Guild, session: OnlineSession): Promise<void> {
    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'day', {
      silencedPlayerId: session.engine.silencedPlayerId,
    });
    await unmuteAliveForDay(guild, session.engine.players, session.engine.silencedPlayerId);

    const endsAt = this.schedule(session, this.timers.dayDiscussionSec, () =>
      this.beginNomination(guild, session),
    );
    session.activeVillageMessage = await session.matchChannel.send(
      buildDayDiscussionView(session.engine, endsAt),
    );
  }

  private async beginNomination(guild: Guild, session: OnlineSession): Promise<void> {
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    session.engine.startNomination();
    const endsAt = this.schedule(session, this.timers.nominationSec, () =>
      this.finishNomination(guild, session),
    );
    session.activeVillageMessage = await session.matchChannel.send(
      buildNominationView(session.engine, endsAt),
    );
  }

  private async finishNomination(guild: Guild, session: OnlineSession): Promise<void> {
    if (session.engine.phase !== 'DAY_NOMINATION') return;
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    const summary = session.engine.finalizeNomination();
    if (!summary.accusedId) {
      await session.matchChannel.send({ embeds: [buildNominationSkippedEmbed(summary)] });
      await this.beginNightPhase(guild, session);
      return;
    }

    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'defense', {
      accusedId: summary.accusedId,
    });
    await applyDefenseVoice(guild, session.engine.players, summary.accusedId);

    const endsAt = this.schedule(session, this.timers.defenseSec, () =>
      this.beginJudgement(guild, session),
    );
    session.activeVillageMessage = await session.matchChannel.send(
      buildDefenseView(session.engine, endsAt),
    );
  }

  private async beginJudgement(guild: Guild, session: OnlineSession): Promise<void> {
    if (session.engine.phase !== 'DAY_DEFENSE') return;
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'day', {
      silencedPlayerId: session.engine.silencedPlayerId,
    });
    await unmuteAliveForDay(guild, session.engine.players, session.engine.silencedPlayerId);

    session.engine.startJudgement();
    const endsAt = this.schedule(session, this.timers.judgementSec, () =>
      this.finishJudgement(guild, session),
    );
    session.activeVillageMessage = await session.matchChannel.send(
      buildJudgementView(session.engine, endsAt),
    );
  }

  private async finishJudgement(guild: Guild, session: OnlineSession): Promise<void> {
    if (session.engine.phase !== 'DAY_JUDGEMENT') return;
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    const summary = session.engine.finalizeJudgement();
    await this.flushNotifications(guild, session);
    await session.matchChannel.send({
      embeds: [buildJudgementResultEmbed(session.engine, summary)],
    });

    if (summary.lynched) {
      const deadIds = summary.cascadeDeaths.map((d) => d.playerId);
      await moveToGraveyard(guild, session.arena, deadIds);
      await session.arena.graveyardText
        .send({
          embeds: [
            buildGraveyardWelcomeEmbed(
              deadIds.map((id) => session.engine.getPlayer(id)?.displayName ?? id),
            ),
          ],
        })
        .catch(() => undefined);
    }

    if (summary.hunterTriggeredIds.length > 0) {
      await this.beginHunterShot(guild, session);
    } else if (summary.winner) {
      await this.finishGame(guild, session);
    } else if (summary.nextLynchToday) {
      await this.beginNomination(guild, session);
    } else {
      await this.beginNightPhase(guild, session);
    }
  }

  private async finishGame(guild: Guild, session: OnlineSession): Promise<void> {
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    await session.matchChannel.send(buildVictoryView(session.engine));
    await resetVoiceAfterGame(guild, session.arena, session.engine.players);
    await resetArenaPermissions(session.arena, this.botId, true);
    await archiveMatchThread(session.matchThread);
    this.store.online.delete(session.guildId);
  }

  private async cleanupSession(
    guild: Guild,
    session: OnlineSession,
    reason: string,
  ): Promise<void> {
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);
    if (session.lobbyMessage) {
      try {
        await session.lobbyMessage.edit({ content: reason, embeds: [], components: [] });
      } catch {
        // Ignore
      }
    }
    await resetVoiceAfterGame(guild, session.arena, session.engine.players);
    await resetArenaPermissions(session.arena, this.botId, true);
    await archiveMatchThread(session.matchThread);
    this.store.online.delete(session.guildId);
  }
}
