import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
} from 'discord.js';
import { MIN_PLAYERS } from '../engine/balancer.js';
import { ABSTAIN_VOTE, type GameEngine } from '../engine/gameEngine.js';
import { getRole, OPTIONAL_SPECIAL_ROLES } from '../engine/roles.js';
import type { Faction, NightResolution, NominationSummary, JudgementSummary } from '../engine/types.js';
import {
  cid,
  COLORS,
  formatPlayerRoster,
  formatRelativeTime,
  formatRoleComposition,
  formatRoleName,
  formatWinBanner,
  GLYPHS,
  type ViewPayload,
} from './theme.js';

export function buildLobbyView(engine: GameEngine): ViewPayload {
  const guildId = engine.guildId;
  const embed = new EmbedBuilder()
    .setColor(COLORS.LOBBY)
    .setTitle('🐺 Ma Sói · Sảnh chờ')
    .setDescription(
      [
        `Chủ phòng: <@${engine.hostId}>`,
        `Người chơi: **${engine.players.length}** *(tối thiểu ${MIN_PLAYERS})*`,
        `Tiết lộ vai khi chết: **${engine.roleConfig.revealRoleOnDeath ? 'Bật' : 'Tắt'}**`,
      ].join('\n'),
    )
    .addFields(
      {
        name: 'Danh sách tham gia',
        value: formatPlayerRoster(engine.players, { mentionDiscordUsers: true }),
      },
      {
        name: 'Phân bổ vai dự kiến',
        value: formatRoleComposition(engine.players.length, engine.roleConfig),
      },
    )
    .setFooter({ text: 'Chủ phòng có thể bật/tắt vai đặc biệt trước khi bắt đầu.' });

  const joinRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(cid('on', 'join', guildId))
      .setLabel('Tham gia')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(cid('on', 'leave', guildId))
      .setLabel('Rời phòng')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(cid('on', 'start', guildId))
      .setLabel('Bắt đầu')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(engine.players.length < MIN_PLAYERS),
    new ButtonBuilder()
      .setCustomId(cid('on', 'cancel', guildId))
      .setLabel('Hủy phòng')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(`ww:help:online:${guildId}:open`)
      .setLabel('Hướng dẫn')
      .setStyle(ButtonStyle.Secondary),
  );

  const toggleRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    ...OPTIONAL_SPECIAL_ROLES.map((r) => {
      const enabled = engine.roleConfig[r];
      return new ButtonBuilder()
        .setCustomId(cid('on', 'toggle', guildId, r))
        .setLabel(`${enabled ? GLYPHS.DONE : GLYPHS.DEAD} ${getRole(r).name}`)
        .setStyle(enabled ? ButtonStyle.Success : ButtonStyle.Secondary);
    }),
    new ButtonBuilder()
      .setCustomId(cid('on', 'reveal', guildId))
      .setLabel(engine.roleConfig.revealRoleOnDeath ? 'Lộ vai: Bật' : 'Lộ vai: Tắt')
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [joinRow, toggleRow] };
}

export function buildNightStartedPublicView(engine: GameEngine, endsAtMs: number): ViewPayload {
  const embed = new EmbedBuilder()
    .setColor(COLORS.NIGHT)
    .setTitle(`Đêm thứ ${engine.round} đã xuống`)
    .setDescription(
      [
        `Màn đêm bao phủ ngôi làng. Voice chính đã được tắt mic.`,
        `Các vai có kỹ năng hãy mở phòng riêng của mình để hành động.`,
        `Hạn thao tác ${formatRelativeTime(endsAtMs)}`,
      ].join('\n'),
    )
    .addFields({
      name: `Còn sống (${engine.getAlivePlayers().length}/${engine.players.length})`,
      value: formatPlayerRoster(engine.players, {
        revealDeadRoles: engine.roleConfig.revealRoleOnDeath,
        mentionDiscordUsers: true,
      }),
    });

  return { embeds: [embed], components: [] };
}

export function buildWolfNightPrompt(engine: GameEngine, endsAtMs: number): ViewPayload {
  const wolves = engine.getAliveByRole('werewolf');
  const candidates = engine.getAlivePlayers().filter((p) => p.role !== 'werewolf');
  const voteLines = wolves.map((w) => {
    const pickId = engine.nightActions.wolfVotes[w.id];
    const pickName = pickId ? engine.getPlayer(pickId)?.displayName : 'Chưa chọn';
    return `${GLYPHS.ACTIVE} **${w.displayName}** → ${pickName}`;
  });

  const embed = new EmbedBuilder()
    .setColor(COLORS.WOLF_WIN)
    .setTitle(`Hang Sói · Đêm ${engine.round}`)
    .setDescription(
      [
        `Bàn bạc và thống nhất 1 nạn nhân để cắn đêm nay.`,
        `Tất cả Sói cùng chọn 1 người sẽ khóa mục tiêu ngay.`,
        `Hạn chọn ${formatRelativeTime(endsAtMs)}`,
        '',
        voteLines.join('\n') || 'Không còn Sói sống sót.',
      ].join('\n'),
    );

  if (candidates.length === 0) return { embeds: [embed], components: [] };

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(cid('on', 'wolf_vote', engine.guildId))
      .setPlaceholder('Chọn nạn nhân muốn cắn')
      .addOptions(
        candidates.slice(0, 25).map((p) => ({
          label: p.displayName,
          value: p.id,
        })),
      ),
  );
  return { embeds: [embed], components: [row] };
}

export function buildGuardNightPrompt(engine: GameEngine, endsAtMs: number): ViewPayload {
  const lastId = engine.lastNightGuardTargetId;
  const lastName = lastId ? engine.getPlayer(lastId)?.displayName : null;
  const candidates = engine.getAlivePlayers().filter((p) => p.id !== lastId);

  const chosen = engine.nightActions.guardTargetId
    ? engine.getPlayer(engine.nightActions.guardTargetId)?.displayName
    : null;

  const embed = new EmbedBuilder()
    .setColor(COLORS.NIGHT)
    .setTitle(`Nhà Bảo vệ · Đêm ${engine.round}`)
    .setDescription(
      [
        `Chọn 1 người để che chắn khỏi đòn cắn của Sói đêm nay.`,
        lastName ? `Đêm trước đã bảo vệ **${lastName}** (không thể chọn lại đêm nay).` : 'Không có ràng buộc từ đêm trước.',
        chosen ? `${GLYPHS.DONE} Đã chọn bảo vệ: **${chosen}**` : `Hạn chọn ${formatRelativeTime(endsAtMs)}`,
      ].join('\n'),
    );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(cid('on', 'guard_pick', engine.guildId))
      .setPlaceholder(chosen ? 'Đã hoàn tất lượt bảo vệ' : 'Chọn người cần bảo vệ')
      .setDisabled(engine.nightActions.guardSubmitted)
      .addOptions(
        candidates.slice(0, 25).map((p) => ({
          label: p.displayName,
          value: p.id,
        })),
      ),
  );
  return { embeds: [embed], components: [row] };
}

export function buildSeerNightPrompt(
  engine: GameEngine,
  endsAtMs: number,
  result?: { targetName: string; aura: Faction },
): ViewPayload {
  const seer = engine.getAliveByRole('seer')[0];
  const candidates = engine.getAlivePlayers().filter((p) => p.id !== seer?.id);

  const lines = [
    `Chọn 1 người chơi để biết người đó thuộc phe Dân hay phe Sói.`,
  ];
  if (result) {
    lines.push(
      '',
      `${GLYPHS.DONE} Kết quả: **${result.targetName}** thuộc **${result.aura === 'werewolf' ? 'PHE SÓI' : 'PHE DÂN'}**.`,
    );
  } else {
    lines.push(`Hạn chọn ${formatRelativeTime(endsAtMs)}`);
  }

  const embed = new EmbedBuilder()
    .setColor(COLORS.NIGHT)
    .setTitle(`Nhà Tiên tri · Đêm ${engine.round}`)
    .setDescription(lines.join('\n'));

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(cid('on', 'seer_pick', engine.guildId))
      .setPlaceholder(result ? 'Đã hoàn tất lượt soi' : 'Chọn người muốn soi')
      .setDisabled(engine.nightActions.seerSubmitted)
      .addOptions(
        candidates.slice(0, 25).map((p) => ({
          label: p.displayName,
          value: p.id,
        })),
      ),
  );
  return { embeds: [embed], components: [row] };
}

export function buildWitchNightPrompt(
  engine: GameEngine,
  endsAtMs: number,
  draftHeal: boolean,
  draftPoisonId: string | null,
): ViewPayload {
  const witch = engine.getAliveByRole('witch')[0];
  const wolfTarget =
    witch?.healPotion && engine.nightActions.wolfTargetId
      ? engine.getPlayer(engine.nightActions.wolfTargetId)
      : undefined;
  const candidates = engine.getAlivePlayers().filter((p) => p.id !== witch?.id);
  const poisonName = draftPoisonId ? engine.getPlayer(draftPoisonId)?.displayName : 'Không dùng';

  const embed = new EmbedBuilder()
    .setColor(COLORS.OFFLINE)
    .setTitle(`Nhà Phù thủy · Đêm ${engine.round}`)
    .setDescription(
      [
        witch?.healPotion
          ? wolfTarget
            ? `Đêm nay Sói đã cắn: **${wolfTarget.displayName}**`
            : 'Đêm nay không có ai bị Sói cắn.'
          : 'Bạn đã dùng hết bình cứu.',
        `Bình cứu: **${witch?.healPotion ? (draftHeal ? 'Sẽ dùng' : 'Giữ lại') : 'Đã hết'}**`,
        `Bình độc: **${witch?.poisonPotion ? poisonName : 'Đã hết'}**`,
        engine.nightActions.witchSubmitted
          ? `${GLYPHS.DONE} Đã xác nhận hành động.`
          : `Hạn xác nhận ${formatRelativeTime(endsAtMs)}`,
      ].join('\n'),
    );

  const components: ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] = [];

  if (witch?.poisonPotion && !engine.nightActions.witchSubmitted) {
    components.push(
      new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(cid('on', 'witch_poison', engine.guildId))
          .setPlaceholder('Chọn mục tiêu bình độc (tùy chọn)')
          .addOptions([
            { label: 'Không dùng bình độc', value: '__none__', default: !draftPoisonId },
            ...candidates.slice(0, 24).map((p) => ({
              label: p.displayName,
              value: p.id,
              default: p.id === draftPoisonId,
            })),
          ]),
      ),
    );
  }

  components.push(
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(cid('on', 'witch_heal', engine.guildId))
        .setLabel(draftHeal ? 'Hủy dùng bình cứu' : 'Cứu người bị cắn')
        .setStyle(draftHeal ? ButtonStyle.Success : ButtonStyle.Secondary)
        .setDisabled(engine.nightActions.witchSubmitted || !witch?.healPotion || !wolfTarget),
      new ButtonBuilder()
        .setCustomId(cid('on', 'witch_confirm', engine.guildId))
        .setLabel('Xác nhận')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(engine.nightActions.witchSubmitted),
    ),
  );

  return { embeds: [embed], components };
}

export function buildDawnSummaryView(engine: GameEngine, resolution: NightResolution): EmbedBuilder {
  const deathDetails =
    resolution.deaths.length === 0
      ? 'Không có ai thiệt mạng.'
      : resolution.deaths
          .map((d) => {
            const p = engine.getPlayer(d.playerId);
            const roleSuffix =
              engine.roleConfig.revealRoleOnDeath && p?.role
                ? ` ${GLYPHS.SEP} ${formatRoleName(p.role)}`
                : '';
            return `${GLYPHS.DEAD} **${p?.displayName ?? d.playerId}**${roleSuffix}`;
          })
          .join('\n');

  return new EmbedBuilder()
    .setColor(COLORS.DAWN)
    .setTitle(`Bình minh · Ngày thứ ${engine.round}`)
    .setDescription(resolution.narrationScript)
    .addFields({ name: 'Biến động đêm qua', value: deathDetails });
}

export function buildHunterShotView(engine: GameEngine, endsAtMs: number): ViewPayload {
  const hunter = engine.hunterPendingId ? engine.getPlayer(engine.hunterPendingId) : undefined;
  const candidates = engine.getAlivePlayers();
  const embed = new EmbedBuilder()
    .setColor(COLORS.JUDGEMENT)
    .setTitle('Thợ săn rút súng')
    .setDescription(
      [
        `**${hunter?.displayName ?? 'Thợ săn'}** vừa bị loại khỏi ván đấu và có quyền kéo theo 1 người chơi khác.`,
        `Hạn nổ súng ${formatRelativeTime(endsAtMs)}`,
      ].join('\n'),
    );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(cid('on', 'hunter_shot', engine.guildId))
      .setPlaceholder('Chỉ Thợ săn mới thao tác được')
      .addOptions([
        { label: 'Bỏ qua, không bắn ai', value: '__none__' },
        ...candidates.slice(0, 24).map((p) => ({
          label: p.displayName,
          value: p.id,
        })),
      ]),
  );

  return { embeds: [embed], components: [row] };
}

export function buildDayDiscussionView(engine: GameEngine, endsAtMs: number): ViewPayload {
  const aliveCount = engine.getAlivePlayers().length;
  const needed = Math.floor(aliveCount / 2) + 1;
  const embed = new EmbedBuilder()
    .setColor(COLORS.DAY)
    .setTitle(`Thảo luận ban ngày · Ngày ${engine.round}`)
    .setDescription(
      [
        `Voice chính đã mở mic cho người còn sống.`,
        `Thảo luận kết thúc ${formatRelativeTime(endsAtMs)}`,
        `Sẵn sàng bỏ phiếu sớm: **${engine.readyForVoteIds.size}/${needed}**`,
      ].join('\n'),
    )
    .addFields({
      name: `Trạng thái làng (${aliveCount}/${engine.players.length} sống)`,
      value: formatPlayerRoster(engine.players, {
        revealDeadRoles: engine.roleConfig.revealRoleOnDeath,
        mentionDiscordUsers: true,
      }),
    });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(cid('on', 'ready_vote', engine.guildId))
      .setLabel(`Sẵn sàng bỏ phiếu (${engine.readyForVoteIds.size}/${needed})`)
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(cid('on', 'force_nom', engine.guildId))
      .setLabel('Chuyển bỏ phiếu ngay')
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [row] };
}

export function buildNominationView(engine: GameEngine, endsAtMs: number): ViewPayload {
  const alive = engine.getAlivePlayers();
  const tally = new Map<string, number>();
  let abstainCount = 0;

  for (const [, targetId] of Object.entries(engine.nominationVotes)) {
    if (targetId === ABSTAIN_VOTE) abstainCount += 1;
    else tally.set(targetId, (tally.get(targetId) ?? 0) + 1);
  }

  const tallyLines = [...tally.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => `${GLYPHS.ACTIVE} **${engine.getPlayer(id)?.displayName ?? id}**: ${count} phiếu`);
  if (abstainCount > 0) tallyLines.push(`${GLYPHS.SEP} Bỏ qua: ${abstainCount} phiếu`);

  const votedCount = Object.keys(engine.nominationVotes).length;

  const embed = new EmbedBuilder()
    .setColor(COLORS.DAY)
    .setTitle(`Bỏ phiếu đề cử · Ngày ${engine.round}`)
    .setDescription(
      [
        `Chọn người bị nghi ngờ nhiều nhất để đưa lên biện hộ.`,
        `Hòa phiếu hoặc đa số bỏ qua sẽ bỏ qua treo cổ và vào đêm.`,
        `Đã bỏ phiếu: **${votedCount}/${alive.length}** ${GLYPHS.SEP} Hết giờ ${formatRelativeTime(endsAtMs)}`,
        '',
        tallyLines.join('\n') || 'Chưa có lá phiếu nào.',
      ].join('\n'),
    );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(cid('on', 'nom_vote', engine.guildId))
      .setPlaceholder('Chọn người muốn đề cử (hoặc Bỏ qua)')
      .addOptions([
        { label: 'Bỏ qua (không đề cử)', value: ABSTAIN_VOTE },
        ...alive.slice(0, 24).map((p) => ({
          label: p.displayName,
          value: p.id,
        })),
      ]),
  );

  return { embeds: [embed], components: [row] };
}

export function buildNominationSkippedEmbed(summary: NominationSummary): EmbedBuilder {
  const reason = summary.tie
    ? 'Kết quả bỏ phiếu hòa nhau.'
    : summary.abstainWon
      ? 'Đa số dân làng chọn bỏ qua.'
      : 'Không có ai bị đề cử.';
  return new EmbedBuilder()
    .setColor(COLORS.LOBBY)
    .setTitle('Không có ai bị đưa lên biện hộ')
    .setDescription(`${reason}\nLàng chuẩn bị bước vào màn đêm.`);
}

export function buildDefenseView(engine: GameEngine, endsAtMs: number): ViewPayload {
  const accused = engine.accusedId ? engine.getPlayer(engine.accusedId) : undefined;
  const embed = new EmbedBuilder()
    .setColor(COLORS.DEFENSE)
    .setTitle('Phiên biện hộ')
    .setDescription(
      [
        `Người bị tình nghi nhiều nhất: **<@${engine.accusedId}>** (**${accused?.displayName ?? ''}**)`,
        `Bot đã chỉ mở mic riêng cho người bị đề cử và tắt mic những người còn lại.`,
        `Thời gian biện hộ kết thúc ${formatRelativeTime(endsAtMs)}`,
      ].join('\n'),
    );

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(cid('on', 'end_defense', engine.guildId))
      .setLabel('Kết thúc biện hộ sớm')
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [row] };
}

export function buildJudgementView(engine: GameEngine, endsAtMs: number): ViewPayload {
  const accused = engine.accusedId ? engine.getPlayer(engine.accusedId) : undefined;
  const judges = engine.getEligibleJudges();
  let guilty = 0;
  let innocent = 0;
  for (const j of judges) {
    const v = engine.judgementVotes[j.id];
    if (v === 'guilty') guilty += 1;
    else if (v === 'innocent') innocent += 1;
  }

  const embed = new EmbedBuilder()
    .setColor(COLORS.JUDGEMENT)
    .setTitle(`Phán quyết · ${accused?.displayName ?? ''}`)
    .setDescription(
      [
        `Phiên biện hộ đã khép lại. Cả làng quyết định số phận của **<@${engine.accusedId}>**.`,
        `Đã bỏ phiếu: **${guilty + innocent}/${judges.length}** ${GLYPHS.SEP} Hết giờ ${formatRelativeTime(endsAtMs)}`,
        '',
        `Treo cổ: **${guilty}** ${GLYPHS.SEP} Tha bổng: **${innocent}**`,
      ].join('\n'),
    )
    .setFooter({ text: 'Người đang bị xét xử không tham gia bỏ phiếu.' });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(cid('on', 'judge', engine.guildId, 'guilty'))
      .setLabel('🪢 Treo cổ')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(cid('on', 'judge', engine.guildId, 'innocent'))
      .setLabel('🕊️ Tha bổng')
      .setStyle(ButtonStyle.Success),
  );

  return { embeds: [embed], components: [row] };
}

export function buildJudgementResultEmbed(engine: GameEngine, summary: JudgementSummary): EmbedBuilder {
  const accused = engine.getPlayer(summary.accusedId);
  const roleSuffix =
    summary.lynched && engine.roleConfig.revealRoleOnDeath && accused?.role
      ? ` (${formatRoleName(accused.role)})`
      : '';
  return new EmbedBuilder()
    .setColor(summary.lynched ? COLORS.JUDGEMENT : COLORS.VILLAGE_WIN)
    .setTitle(summary.lynched ? 'Bản án đã được thực thi' : 'Đã được tha bổng')
    .setDescription(
      [
        `**${accused?.displayName ?? ''}**${roleSuffix} ${summary.lynched ? 'đã bị treo cổ và chuyển xuống Nghĩa Địa.' : 'được dân làng tha bổng.'}`,
        `Tỷ số phiếu: Treo cổ **${summary.guiltyCount}** ${GLYPHS.SEP} Tha bổng **${summary.innocentCount}**`,
      ].join('\n'),
    );
}

export function buildVictoryView(engine: GameEngine): ViewPayload {
  const win = formatWinBanner(engine.winner);
  const embed = new EmbedBuilder()
    .setColor(win.color)
    .setTitle(win.title)
    .setDescription(win.subtitle)
    .addFields({
      name: 'Tổng kết vai trò ván đấu',
      value: formatPlayerRoster(engine.players, { showRoles: true, mentionDiscordUsers: true }),
    })
    .setFooter({ text: 'Quyền các kênh sẽ được đặt lại để sẵn sàng cho ván mới.' });
  return { embeds: [embed], components: [] };
}

export function buildGraveyardWelcomeEmbed(playerNames: readonly string[]): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(COLORS.GRAVEYARD)
    .setTitle('Nghĩa Địa')
    .setDescription(
      [
        `Chào mừng **${playerNames.join(', ')}** xuống Nghĩa Địa.`,
        `Bạn có thể trò chuyện tự do tại đây và theo dõi (chỉ đọc) diễn biến ở các kênh khác.`,
      ].join('\n'),
    );
}
