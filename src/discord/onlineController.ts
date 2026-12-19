import {
  MessageFlags,
  PermissionFlagsBits,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type Guild,
  type StringSelectMenuInteraction,
} from 'discord.js';
import type { TimerConfig } from '../config.js';
import { GameEngine } from '../engine/gameEngine.js';
import { getRole, type OptionalSpecialRole } from '../engine/roles.js';
import { buildRoleDeck } from '../engine/balancer.js';
import {
  applyPhasePermissions,
  ensureArena,
  resetArenaPermissions,
} from './channelManager.js';
import {
  moveToGraveyard,
  muteAllAliveForNight,
  applyDefenseVoice,
  resetVoiceAfterGame,
  unmuteAliveForDay,
} from './voiceManager.js';
import type { OnlineSession, SessionStore } from './sessionStore.js';
import {
  buildDawnSummaryView,
  buildDayDiscussionView,
  buildDefenseView,
  buildGraveyardWelcomeEmbed,
  buildGuardNightPrompt,
  buildHunterShotView,
  buildJudgementResultEmbed,
  buildJudgementView,
  buildLobbyView,
  buildNightStartedPublicView,
  buildNominationSkippedEmbed,
  buildNominationView,
  buildSeerNightPrompt,
  buildVictoryView,
  buildWitchNightPrompt,
  buildWolfNightPrompt,
} from '../ui/onlineViews.js';
import { COLORS, formatRoleName } from '../ui/theme.js';
import { EmbedBuilder } from 'discord.js';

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
      await interaction.editReply({
        content: `Đã sẵn sàng khu vực **${arena.category.name}**.\nTạo ván mới tại <#${arena.lobby.id}> bằng lệnh \`/game create\`.`,
      });
      return;
    }

    if (sub === 'roles') {
      const embed = new EmbedBuilder()
        .setColor(COLORS.LOBBY)
        .setTitle('Bộ vai trò Ma Sói · Classic Core')
        .setDescription(
          (['villager', 'seer', 'guard', 'witch', 'hunter', 'werewolf'] as const)
            .map((id) => {
              const r = getRole(id);
              const side = r.faction === 'werewolf' ? 'Phe Sói' : 'Phe Dân';
              return `**${r.name}** (${side})\n${r.abilityDesc}`;
            })
            .join('\n\n'),
        );
      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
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
          activeVillageMessage: null,
          wolfPromptMessage: null,
          guardPromptMessage: null,
          seerPromptMessage: null,
          witchPromptMessage: null,
          witchDraftHeal: false,
          witchDraftPoisonId: null,
          phaseNonce: 0,
          timer: null,
        };
        this.store.online.set(guild.id, session);
        await interaction.editReply({
          content: `Đã tạo sảnh chờ tại <#${arena.lobby.id}>.`,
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
        const result = await this.startMatch(guild, session);
        await interaction.reply({
          content: result.ok ? 'Ván đấu đã bắt đầu!' : result.error ?? 'Không thể bắt đầu.',
          flags: MessageFlags.Ephemeral,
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
        await interaction.editReply({ content: 'Đã hủy ván đấu và đặt lại quyền các kênh.' });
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

      if (action === 'toggle' && extra) {
        if (!this.isHostOrAdmin(session, interaction.user.id, isAdmin)) {
          await interaction.reply({
            content: 'Chỉ chủ phòng mới chỉnh được vai trò.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        session.engine.toggleRole(extra as OptionalSpecialRole);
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
            ? `Đã chia vai và mở các phòng riêng. Theo dõi tại <#${session.arena.village.id}>.`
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

      if (action === 'witch_heal') {
        const witch = session.engine.getAliveByRole('witch')[0];
        if (!witch || witch.id !== interaction.user.id) {
          await interaction.reply({
            content: 'Chỉ Phù thủy còn sống mới thao tác được.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        if (session.engine.phase !== 'NIGHT_WITCH' || session.engine.nightActions.witchSubmitted) {
          await interaction.reply({
            content: 'Không thể thay đổi lựa chọn lúc này.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        session.witchDraftHeal = !session.witchDraftHeal;
        const endsAt = session.engine.phaseEndsAt ?? Date.now() + this.timers.nightWitchSec * 1000;
        await interaction.update(
          buildWitchNightPrompt(
            session.engine,
            endsAt,
            session.witchDraftHeal,
            session.witchDraftPoisonId,
          ),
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
        const endsAt = session.engine.phaseEndsAt ?? Date.now();
        await interaction.update(
          buildWitchNightPrompt(
            session.engine,
            endsAt,
            session.witchDraftHeal,
            session.witchDraftPoisonId,
          ),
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
        if (session.engine.phase !== 'DAY_DISCUSSION') {
          await interaction.reply({
            content: 'Hiện không ở vòng thảo luận.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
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

      if (action === 'guard_pick') {
        const res = session.engine.submitGuardProtect(interaction.user.id, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        const endsAt = session.engine.phaseEndsAt ?? Date.now();
        await interaction.update(buildGuardNightPrompt(session.engine, endsAt));
        if (session.engine.isNightMainComplete()) {
          await this.finishNightMain(guild, session);
        }
        return;
      }

      if (action === 'seer_pick') {
        const res = session.engine.submitSeerInspect(interaction.user.id, value);
        if (!res.ok) {
          await interaction.reply({ content: res.error!, flags: MessageFlags.Ephemeral });
          return;
        }
        const endsAt = session.engine.phaseEndsAt ?? Date.now();
        await interaction.update(buildSeerNightPrompt(session.engine, endsAt, res.data));
        if (session.engine.isNightMainComplete()) {
          await this.finishNightMain(guild, session);
        }
        return;
      }

      if (action === 'witch_poison') {
        const witch = session.engine.getAliveByRole('witch')[0];
        if (!witch || witch.id !== interaction.user.id) {
          await interaction.reply({
            content: 'Chỉ Phù thủy còn sống mới thao tác được.',
            flags: MessageFlags.Ephemeral,
          });
          return;
        }
        session.witchDraftPoisonId = value === '__none__' ? null : value;
        const endsAt = session.engine.phaseEndsAt ?? Date.now();
        await interaction.update(
          buildWitchNightPrompt(
            session.engine,
            endsAt,
            session.witchDraftHeal,
            session.witchDraftPoisonId,
          ),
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
        await this.afterHunterShot(guild, session, res.data!.victimId);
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

    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'night');

    // Gửi DM bí mật cho từng người chơi (nếu mở DM)
    await Promise.all(
      session.engine.players.map(async (p) => {
        if (!p.role) return;
        try {
          const user = await guild.client.users.fetch(p.id);
          const role = getRole(p.role);
          const embed = new EmbedBuilder()
            .setColor(role.faction === 'werewolf' ? COLORS.WOLF_WIN : COLORS.VILLAGE_WIN)
            .setTitle(`Vai trò của bạn: ${role.name}`)
            .setDescription(`${role.abilityDesc}\n\nTheo dõi diễn biến tại <#${session.arena.village.id}>.`);
          await user.send({ embeds: [embed] });
        } catch {
          // Người chơi khóa DM vẫn thấy vai qua phòng chức năng riêng
        }
      }),
    );

    await this.beginNightPhase(guild, session);
    return { ok: true };
  }

  private async beginNightPhase(guild: Guild, session: OnlineSession): Promise<void> {
    session.witchDraftHeal = false;
    session.witchDraftPoisonId = null;

    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'night');
    await muteAllAliveForNight(guild, session.engine.players);

    const endsAt = this.schedule(session, this.timers.nightMainSec, () =>
      this.finishNightMain(guild, session),
    );

    await session.arena.village.send(buildNightStartedPublicView(session.engine, endsAt));

    const prompts: Promise<void>[] = [];

    if (session.engine.getAliveByRole('werewolf').length > 0) {
      prompts.push(
        session.arena.privateChannels['hang-soi']
          .send(buildWolfNightPrompt(session.engine, endsAt))
          .then((m) => {
            session.wolfPromptMessage = m;
          })
          .catch(() => undefined),
      );
    }

    if (session.engine.getAliveByRole('guard').length > 0) {
      prompts.push(
        session.arena.privateChannels['nha-bao-ve']
          .send(buildGuardNightPrompt(session.engine, endsAt))
          .then((m) => {
            session.guardPromptMessage = m;
          })
          .catch(() => undefined),
      );
    }

    if (session.engine.getAliveByRole('seer').length > 0) {
      prompts.push(
        session.arena.privateChannels['nha-tien-tri']
          .send(buildSeerNightPrompt(session.engine, endsAt))
          .then((m) => {
            session.seerPromptMessage = m;
          })
          .catch(() => undefined),
      );
    }

    await Promise.all(prompts);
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
      try {
        session.witchPromptMessage = await session.arena.privateChannels['nha-phu-thuy'].send(
          buildWitchNightPrompt(session.engine, endsAt, false, null),
        );
      } catch {
        // Bỏ qua nếu không gửi được
      }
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
    await session.arena.village.send({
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
    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'day');
    const endsAt = this.schedule(session, this.timers.hunterShotSec, async () => {
      if (session.engine.phase !== 'HUNTER_SHOT' || !session.engine.hunterPendingId) return;
      const res = session.engine.submitHunterShot(session.engine.hunterPendingId, null);
      if (res.ok) {
        await this.afterHunterShot(guild, session, null);
      }
    });
    session.activeVillageMessage = await session.arena.village.send(
      buildHunterShotView(session.engine, endsAt),
    );
  }

  private async afterHunterShot(
    guild: Guild,
    session: OnlineSession,
    victimId: string | null,
  ): Promise<void> {
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    if (victimId) {
      const victim = session.engine.getPlayer(victimId);
      const roleSuffix =
        session.engine.roleConfig.revealRoleOnDeath && victim?.role
          ? ` (${formatRoleName(victim.role)})`
          : '';
      await session.arena.village.send({
        content: `Thợ săn đã nổ súng hạ gục **${victim?.displayName ?? victimId}**${roleSuffix}.`,
      });
      await moveToGraveyard(guild, session.arena, [victimId]);
      await session.arena.graveyardText
        .send({ embeds: [buildGraveyardWelcomeEmbed([victim?.displayName ?? victimId])] })
        .catch(() => undefined);
    } else {
      await session.arena.village.send({ content: 'Thợ săn chọn không bắn ai trước khi rời đi.' });
    }

    if (session.engine.phase === 'ENDED') {
      await this.finishGame(guild, session);
    } else if (session.engine.phase === 'NIGHT_MAIN') {
      await this.beginNightPhase(guild, session);
    } else {
      await this.beginDayDiscussion(guild, session);
    }
  }

  private async beginDayDiscussion(guild: Guild, session: OnlineSession): Promise<void> {
    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'day');
    await unmuteAliveForDay(guild, session.engine.players);

    const endsAt = this.schedule(session, this.timers.dayDiscussionSec, () =>
      this.beginNomination(guild, session),
    );
    session.activeVillageMessage = await session.arena.village.send(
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
    session.activeVillageMessage = await session.arena.village.send(
      buildNominationView(session.engine, endsAt),
    );
  }

  private async finishNomination(guild: Guild, session: OnlineSession): Promise<void> {
    if (session.engine.phase !== 'DAY_NOMINATION') return;
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    const summary = session.engine.finalizeNomination();
    if (!summary.accusedId) {
      await session.arena.village.send({ embeds: [buildNominationSkippedEmbed(summary)] });
      await this.beginNightPhase(guild, session);
      return;
    }

    await applyPhasePermissions(
      session.arena,
      this.botId,
      session.engine.players,
      'defense',
      summary.accusedId,
    );
    await applyDefenseVoice(guild, session.engine.players, summary.accusedId);

    const endsAt = this.schedule(session, this.timers.defenseSec, () =>
      this.beginJudgement(guild, session),
    );
    session.activeVillageMessage = await session.arena.village.send(
      buildDefenseView(session.engine, endsAt),
    );
  }

  private async beginJudgement(guild: Guild, session: OnlineSession): Promise<void> {
    if (session.engine.phase !== 'DAY_DEFENSE') return;
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    await applyPhasePermissions(session.arena, this.botId, session.engine.players, 'day');
    await unmuteAliveForDay(guild, session.engine.players);

    session.engine.startJudgement();
    const endsAt = this.schedule(session, this.timers.judgementSec, () =>
      this.finishJudgement(guild, session),
    );
    session.activeVillageMessage = await session.arena.village.send(
      buildJudgementView(session.engine, endsAt),
    );
  }

  private async finishJudgement(guild: Guild, session: OnlineSession): Promise<void> {
    if (session.engine.phase !== 'DAY_JUDGEMENT') return;
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    const summary = session.engine.finalizeJudgement();
    await session.arena.village.send({
      embeds: [buildJudgementResultEmbed(session.engine, summary)],
    });

    if (summary.lynched) {
      await moveToGraveyard(guild, session.arena, [summary.accusedId]);
      const name = session.engine.getPlayer(summary.accusedId)?.displayName ?? summary.accusedId;
      await session.arena.graveyardText
        .send({ embeds: [buildGraveyardWelcomeEmbed([name])] })
        .catch(() => undefined);
    }

    if (summary.hunterTriggeredId) {
      await this.beginHunterShot(guild, session);
    } else if (summary.winner) {
      await this.finishGame(guild, session);
    } else {
      await this.beginNightPhase(guild, session);
    }
  }

  private async finishGame(guild: Guild, session: OnlineSession): Promise<void> {
    this.store.clearOnlineTimer(session);
    await this.disableActiveMessage(session);

    await session.arena.village.send(buildVictoryView(session.engine));
    await resetVoiceAfterGame(guild, session.arena, session.engine.players);
    await resetArenaPermissions(session.arena, this.botId, true);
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
    this.store.online.delete(session.guildId);
  }
}
