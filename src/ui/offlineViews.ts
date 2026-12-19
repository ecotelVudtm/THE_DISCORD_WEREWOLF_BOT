import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
} from 'discord.js';
import { MIN_PLAYERS } from '../engine/balancer.js';
import {
  OFFLINE_NIGHT_STEPS,
  type OfflineEngine,
  type OfflineNightStep,
} from '../engine/offlineEngine.js';
import { getRole, getRoleList, OPTIONAL_SPECIAL_ROLES } from '../engine/roles.js';
import type { PlayerState, RoleId } from '../engine/types.js';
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

const STEP_LABELS: Record<OfflineNightStep, string> = {
  werewolf: 'Sói',
  guard: 'Bảo vệ',
  witch: 'Phù thủy',
  seer: 'Tiên tri',
};

function formatPhaseLabel(engine: OfflineEngine): string {
  switch (engine.phase) {
    case 'SETUP':
      return 'Thiết lập phòng chơi';
    case 'MANUAL_ASSIGN':
      return 'Gán vai thủ công';
    case 'NIGHT_CHECKLIST':
      return `Ban đêm · Vòng ${engine.round}`;
    case 'MORNING_SUMMARY':
      return `Bình minh · Vòng ${engine.round}`;
    case 'HUNTER_SHOT':
      return `Lượt bắn Thợ săn · Vòng ${engine.round}`;
    case 'DAY':
      return `Ban ngày · Vòng ${engine.round}`;
    case 'ENDED':
      return 'Kết thúc ván đấu';
  }
}

export function buildOfflinePublicMessage(engine: OfflineEngine): ViewPayload {
  const guildId = engine.guildId;
  const aliveCount = engine.getAlivePlayers().length;
  const embed = new EmbedBuilder()
    .setTitle('Ma Sói · Trợ lý Quản trò Offline')
    .setFooter({ text: `Quản trò điều khiển qua bảng ẩn ${GLYPHS.SEP} ${formatPhaseLabel(engine)}` });

  if (engine.phase === 'ENDED') {
    const win = formatWinBanner(engine.winner);
    embed
      .setColor(win.color)
      .setDescription(`**${win.title}**\n${win.subtitle}`)
      .addFields({
        name: `Tổng kết vai trò (${engine.players.length} người)`,
        value: formatPlayerRoster(engine.players, { showRoles: true }),
      });
  } else {
    embed.setColor(
      engine.phase === 'NIGHT_CHECKLIST'
        ? COLORS.NIGHT
        : engine.phase === 'DAY'
          ? COLORS.DAY
          : engine.phase === 'MORNING_SUMMARY'
            ? COLORS.DAWN
            : COLORS.OFFLINE,
    );

    const descLines = [
      `Trạng thái: **${formatPhaseLabel(engine)}**`,
      `Còn sống: **${aliveCount}/${engine.players.length}**`,
    ];
    if (engine.dealMode === 'random') {
      descLines.push(`Chế độ phát bài: Bốc bài ngẫu nhiên qua bot`);
    } else if (engine.dealMode === 'manual') {
      descLines.push(`Chế độ phát bài: Bài giấy ngoài đời`);
    }
    if (engine.phase === 'DAY' && engine.discussionEndsAt) {
      descLines.push(`Thảo luận kết thúc ${formatRelativeTime(engine.discussionEndsAt)}`);
    }

    embed.setDescription(descLines.join('\n')).addFields({
      name: 'Danh sách bàn chơi',
      value: formatPlayerRoster(engine.players, { showRoles: false }),
    });
  }

  const row = new ActionRowBuilder<ButtonBuilder>();
  if (engine.dealMode === 'random' && engine.phase !== 'SETUP') {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(cid('off', 'peek', guildId))
        .setLabel('Xem vai bí mật')
        .setStyle(ButtonStyle.Primary),
    );
  }
  row.addComponents(
    new ButtonBuilder()
      .setCustomId(cid('off', 'panel', guildId))
      .setLabel('Mở Bảng Quản Trò')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`ww:help:offline:${guildId}:open`)
      .setLabel('Hướng dẫn')
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [row] };
}

export function buildOfflineRoleCard(player: PlayerState): EmbedBuilder {
  const role = player.role ? getRole(player.role) : null;
  if (!role) {
    return new EmbedBuilder()
      .setColor(COLORS.OFFLINE)
      .setTitle('Chưa được gán vai')
      .setDescription('Vui lòng chờ Quản trò hoàn tất phát bài.');
  }
  const color = role.faction === 'werewolf' ? COLORS.WOLF_WIN : COLORS.VILLAGE_WIN;
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(`Vai trò của bạn: ${role.name}`)
    .setDescription(
      [
        `Phe: **${role.faction === 'werewolf' ? 'Phe Sói' : 'Phe Dân'}**`,
        `Trạng thái: **${player.alive ? 'Còn sống' : 'Đã bị loại'}**`,
        '',
        role.abilityDesc,
      ].join('\n'),
    )
    .setFooter({ text: 'Tin nhắn này chỉ mình bạn nhìn thấy.' });
}

export function buildManualNamesModal(guildId: string): ModalBuilder {
  const modal = new ModalBuilder()
    .setCustomId(cid('off', 'names_modal', guildId))
    .setTitle('Nhập danh sách người chơi');

  const input = new TextInputBuilder()
    .setCustomId('names')
    .setLabel('Mỗi dòng 1 tên (hoặc cách nhau bằng dấu phẩy)')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Minh\nLan\nHuy\nTrang')
    .setRequired(true)
    .setMaxLength(1000);

  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
  return modal;
}

export function buildOfflineGmPanel(
  engine: OfflineEngine,
  options: { showRoles?: boolean; manualSelectedPlayerId?: string | null; notice?: string } = {},
): ViewPayload {
  const guildId = engine.guildId;
  const noticePrefix = options.notice ? `${GLYPHS.ACTIVE} ${options.notice}\n\n` : '';

  if (engine.phase === 'SETUP') {
    const embed = new EmbedBuilder()
      .setColor(COLORS.OFFLINE)
      .setTitle('Bảng Quản Trò · Thiết lập')
      .setDescription(
        `${noticePrefix}Người chơi (${engine.players.length}):\n${formatPlayerRoster(engine.players)}\n\nCấu hình tự động:\n${formatRoleComposition(engine.players.length, engine.roleConfig)}`,
      )
      .setFooter({ text: `Tối thiểu ${MIN_PLAYERS} người để bắt đầu` });

    const userSelect = new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(
      new UserSelectMenuBuilder()
        .setCustomId(cid('off', 'add_users', guildId))
        .setPlaceholder('Thêm người chơi từ Discord')
        .setMinValues(1)
        .setMaxValues(10),
    );

    const roleRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      ...OPTIONAL_SPECIAL_ROLES.map((r) => {
        const enabled = engine.roleConfig[r];
        return new ButtonBuilder()
          .setCustomId(cid('off', 'toggle', guildId, r))
          .setLabel(`${enabled ? GLYPHS.DONE : GLYPHS.DEAD} ${getRole(r).name}`)
          .setStyle(enabled ? ButtonStyle.Success : ButtonStyle.Secondary);
      }),
    );

    const actionRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(cid('off', 'open_names', guildId))
        .setLabel('Nhập tên thủ công')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'clear_one', guildId))
        .setLabel('Xóa người chơi')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(engine.players.length === 0),
      new ButtonBuilder()
        .setCustomId(cid('off', 'deal_random', guildId))
        .setLabel('Bốc bài ngẫu nhiên')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(engine.players.length < MIN_PLAYERS),
      new ButtonBuilder()
        .setCustomId(cid('off', 'enter_manual', guildId))
        .setLabel('Gán vai thủ công')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(engine.players.length < MIN_PLAYERS),
    );

    return { embeds: [embed], components: [userSelect, roleRow, actionRow] };
  }

  if (engine.phase === 'MANUAL_ASSIGN') {
    const selectedId =
      options.manualSelectedPlayerId ??
      engine.players.find((p) => !p.role)?.id ??
      engine.players[0]?.id ??
      null;
    const selectedPlayer = selectedId ? engine.getPlayer(selectedId) : undefined;
    const unassigned = engine.players.filter((p) => !p.role).length;

    const embed = new EmbedBuilder()
      .setColor(COLORS.OFFLINE)
      .setTitle('Bảng Quản Trò · Gán vai thủ công')
      .setDescription(
        `${noticePrefix}Còn **${unassigned}** người chưa có vai.\n\n${engine.players
          .map((p) => {
            const active = p.id === selectedId ? GLYPHS.ACTIVE : p.role ? GLYPHS.DONE : GLYPHS.DEAD;
            return `${active} **${p.displayName}** ${GLYPHS.SEP} ${formatRoleName(p.role)}`;
          })
          .join('\n')}`,
      );

    const playerRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(cid('off', 'm_player', guildId))
        .setPlaceholder('Chọn người chơi để gán vai')
        .addOptions(
          engine.players.slice(0, 25).map((p) => ({
            label: p.displayName,
            description: formatRoleName(p.role),
            value: p.id,
            default: p.id === selectedId,
          })),
        ),
    );

    const roleRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(cid('off', 'm_role', guildId, selectedId ?? 'none'))
        .setPlaceholder(
          selectedPlayer ? `Chọn vai cho ${selectedPlayer.displayName}` : 'Chọn vai trò',
        )
        .setDisabled(!selectedPlayer)
        .addOptions(
          getRoleList().map((r) => ({
            label: r.name,
            description: r.shortDesc,
            value: r.id,
            default: selectedPlayer?.role === r.id,
          })),
        ),
    );

    const btnRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(cid('off', 'm_back', guildId))
        .setLabel('Quay lại')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'm_confirm', guildId))
        .setLabel('Xác nhận & Vào Đêm 1')
        .setStyle(ButtonStyle.Success)
        .setDisabled(unassigned > 0),
    );

    return { embeds: [embed], components: [playerRow, roleRow, btnRow] };
  }

  if (engine.phase === 'NIGHT_CHECKLIST') {
    const step = engine.currentStep;
    const stepper = OFFLINE_NIGHT_STEPS.map((s, idx) => {
      const label = `${idx + 1}. ${STEP_LABELS[s]}`;
      if (idx === engine.currentStepIndex) return `**${GLYPHS.ACTIVE} ${label}**`;
      if (idx < engine.currentStepIndex) return `${GLYPHS.DONE} ${label}`;
      return label;
    }).join(`  ${GLYPHS.SEP}  `);

    const alive = engine.getAlivePlayers();
    const embed = new EmbedBuilder()
      .setColor(COLORS.NIGHT)
      .setTitle(`Bảng Quản Trò · Ban đêm ${engine.round}`);

    const components: ActionRowBuilder<StringSelectMenuBuilder | ButtonBuilder>[] = [];

    if (step === 'werewolf') {
      const wolves = engine.getAliveByRole('werewolf');
      const currentTarget = engine.nightActions.wolfTargetId
        ? engine.getPlayer(engine.nightActions.wolfTargetId)?.displayName
        : 'Chưa chọn';
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Sói** (${wolves.length} sống)\nĐọc: *"Sói ơi, thức dậy và chọn nạn nhân."*\nMục tiêu hiện tại: **${currentTarget}**`,
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_wolf', guildId))
            .setPlaceholder('Chọn người bị Sói cắn')
            .addOptions([
              { label: 'Không cắn ai', value: '__none__' },
              ...alive.slice(0, 24).map((p) => ({
                label: p.displayName,
                description: formatRoleName(p.role),
                value: p.id,
                default: engine.nightActions.wolfTargetId === p.id,
              })),
            ]),
        ),
      );
    } else if (step === 'guard') {
      const guards = engine.getAliveByRole('guard');
      const lastGuardName = engine.lastNightGuardTargetId
        ? engine.getPlayer(engine.lastNightGuardTargetId)?.displayName
        : null;
      const currentTarget = engine.nightActions.guardTargetId
        ? engine.getPlayer(engine.nightActions.guardTargetId)?.displayName
        : 'Chưa chọn';
      const optionsList = alive
        .filter((p) => p.id !== engine.lastNightGuardTargetId)
        .slice(0, 24)
        .map((p) => ({
          label: p.displayName,
          description: formatRoleName(p.role),
          value: p.id,
          default: engine.nightActions.guardTargetId === p.id,
        }));

      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Bảo vệ** ${guards.length === 0 ? '*(Đã chết hoặc không có trong ván - hãy giả vờ gọi để tránh lộ)*' : ''}\nĐọc: *"Bảo vệ ơi, đêm nay bạn muốn bảo vệ ai?"*\n${lastGuardName ? `Đêm trước đã bảo vệ: **${lastGuardName}** (tự ẩn khỏi danh sách)\n` : ''}Đang bảo vệ: **${currentTarget}**`,
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_guard', guildId))
            .setPlaceholder('Chọn người được bảo vệ')
            .addOptions([{ label: 'Không bảo vệ ai', value: '__none__' }, ...optionsList]),
        ),
      );
    } else if (step === 'witch') {
      const witch = engine.getAliveByRole('witch')[0];
      const wolfVictim = engine.nightActions.wolfTargetId
        ? engine.getPlayer(engine.nightActions.wolfTargetId)?.displayName
        : null;
      const poisonName = engine.nightActions.witchPoisonTargetId
        ? engine.getPlayer(engine.nightActions.witchPoisonTargetId)?.displayName
        : 'Không dùng';

      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Phù thủy** ${!witch ? '*(Đã chết hoặc không có trong ván - giả vờ gọi)*' : ''}\nNạn nhân bị Sói cắn: **${wolfVictim ?? 'Không có'}**\nBình cứu: **${witch?.healPotion ? (engine.nightActions.witchHealUsed ? 'Đang chọn DÙNG' : 'Còn (chưa dùng đêm nay)') : 'Đã hết'}**\nBình độc: **${witch?.poisonPotion ? poisonName : 'Đã hết'}**`,
      );

      components.push(
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(cid('off', 'n_witch_heal', guildId))
            .setLabel(engine.nightActions.witchHealUsed ? 'Hủy dùng bình cứu' : 'Dùng bình cứu')
            .setStyle(
              engine.nightActions.witchHealUsed ? ButtonStyle.Success : ButtonStyle.Secondary,
            )
            .setDisabled(!witch?.healPotion || !engine.nightActions.wolfTargetId),
        ),
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_witch_poison', guildId))
            .setPlaceholder('Chọn mục tiêu bình độc')
            .setDisabled(!witch?.poisonPotion)
            .addOptions([
              { label: 'Không dùng bình độc', value: '__none__' },
              ...alive.slice(0, 24).map((p) => ({
                label: p.displayName,
                description: formatRoleName(p.role),
                value: p.id,
                default: engine.nightActions.witchPoisonTargetId === p.id,
              })),
            ]),
        ),
      );
    } else {
      const seers = engine.getAliveByRole('seer');
      const resultText = engine.lastSeerCheck
        ? `\nKết quả: **${engine.lastSeerCheck.targetName}** → **${engine.lastSeerCheck.signalHint}**`
        : '';
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Tiên tri** ${seers.length === 0 ? '*(Đã chết hoặc không có trong ván - giả vờ gọi)*' : ''}\nĐọc: *"Tiên tri ơi, đêm nay bạn muốn soi ai?"*${resultText}`,
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_seer', guildId))
            .setPlaceholder('Chọn người được soi')
            .addOptions([
              { label: 'Bỏ qua lượt soi', value: '__none__' },
              ...alive.slice(0, 24).map((p) => ({
                label: p.displayName,
                value: p.id,
                default: engine.nightActions.seerTargetId === p.id,
              })),
            ]),
        ),
      );
    }

    const navRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(cid('off', 'n_prev', guildId))
        .setLabel('Quay lại')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(engine.currentStepIndex === 0),
      step === 'seer'
        ? new ButtonBuilder()
            .setCustomId(cid('off', 'n_finish', guildId))
            .setLabel('Tổng kết sáng')
            .setStyle(ButtonStyle.Primary)
        : new ButtonBuilder()
            .setCustomId(cid('off', 'n_next', guildId))
            .setLabel('Tiếp theo')
            .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'roles_peek', guildId))
        .setLabel(options.showRoles ? 'Ẩn bảng vai' : 'Xem bảng vai')
        .setStyle(ButtonStyle.Secondary),
    );
    components.push(navRow);

    if (options.showRoles) {
      embed.addFields({
        name: 'Bảng vai (chỉ Quản trò thấy)',
        value: formatPlayerRoster(engine.players, { showRoles: true }),
      });
    }

    return { embeds: [embed], components };
  }

  if (engine.phase === 'HUNTER_SHOT') {
    const hunter = engine.hunterPendingId ? engine.getPlayer(engine.hunterPendingId) : undefined;
    const alive = engine.getAlivePlayers();
    const embed = new EmbedBuilder()
      .setColor(COLORS.JUDGEMENT)
      .setTitle('Lượt bắn cuối của Thợ săn')
      .setDescription(
        `${noticePrefix}**${hunter?.displayName ?? 'Thợ săn'}** vừa bị loại khỏi ván đấu.\nHãy hỏi Thợ săn muốn kéo theo ai chết cùng.`,
      );

    const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(cid('off', 'hunter', guildId))
        .setPlaceholder('Chọn mục tiêu Thợ săn bắn')
        .addOptions([
          { label: 'Không bắn ai', value: '__none__' },
          ...alive.slice(0, 24).map((p) => ({
            label: p.displayName,
            description: formatRoleName(p.role),
            value: p.id,
          })),
        ]),
    );
    return { embeds: [embed], components: [row] };
  }

  if (engine.phase === 'MORNING_SUMMARY') {
    const res = engine.lastResolution;
    const embed = new EmbedBuilder()
      .setColor(COLORS.DAWN)
      .setTitle(`Tổng kết bình minh · Vòng ${engine.round}`)
      .setDescription(
        `${noticePrefix}**Câu thoại mẫu cho Quản trò:**\n> "${res?.narrationScript ?? 'Trời đã sáng.'}"`,
      )
      .addFields({
        name: 'Chi tiết nội bộ (chỉ Quản trò thấy)',
        value: res?.gmSummaryLines.map((l) => `${GLYPHS.SEP} ${l}`).join('\n') || 'Không có.',
      });

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(cid('off', 'to_day', guildId))
        .setLabel('Bắt đầu Ban ngày')
        .setStyle(ButtonStyle.Primary),
    );
    return { embeds: [embed], components: [row] };
  }

  if (engine.phase === 'DAY') {
    const alive = engine.getAlivePlayers();
    const timerText = engine.discussionEndsAt
      ? `Đếm giờ thảo luận kết thúc ${formatRelativeTime(engine.discussionEndsAt)}`
      : 'Chưa bật đồng hồ thảo luận.';
    const embed = new EmbedBuilder()
      .setColor(COLORS.DAY)
      .setTitle(`Bảng Quản Trò · Ban ngày ${engine.round}`)
      .setDescription(`${noticePrefix}${timerText}\n\nCòn sống: **${alive.length}/${engine.players.length}**`);

    if (options.showRoles) {
      embed.addFields({
        name: 'Bảng vai (chỉ Quản trò thấy)',
        value: formatPlayerRoster(engine.players, { showRoles: true }),
      });
    }

    const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(cid('off', 'day_lynch', guildId))
        .setPlaceholder('Ghi nhận người bị treo cổ ngoài đời')
        .addOptions(
          alive.slice(0, 25).map((p) => ({
            label: `Treo cổ: ${p.displayName}`,
            description: formatRoleName(p.role),
            value: p.id,
          })),
        ),
    );

    const btnRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(cid('off', 'day_timer', guildId))
        .setLabel(engine.discussionEndsAt ? 'Đặt lại 3 phút' : 'Bật đếm giờ 3 phút')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'day_skip', guildId))
        .setLabel('Không treo cổ · Sang đêm tiếp')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'roles_peek', guildId))
        .setLabel(options.showRoles ? 'Ẩn bảng vai' : 'Xem bảng vai')
        .setStyle(ButtonStyle.Secondary),
    );

    return { embeds: [embed], components: [selectRow, btnRow] };
  }

  const win = formatWinBanner(engine.winner);
  const embed = new EmbedBuilder()
    .setColor(win.color)
    .setTitle(win.title)
    .setDescription(win.subtitle)
    .addFields({
      name: 'Toàn bộ vai trò',
      value: formatPlayerRoster(engine.players, { showRoles: true }),
    });
  return { embeds: [embed], components: [] };
}

export function buildOfflineRemoveSelect(engine: OfflineEngine): ViewPayload {
  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(cid('off', 'remove_user', engine.guildId))
      .setPlaceholder('Chọn người chơi muốn xóa')
      .addOptions(
        engine.players.slice(0, 25).map((p) => ({
          label: p.displayName,
          value: p.id,
        })),
      ),
  );
  return {
    content: 'Chọn một người chơi để xóa khỏi danh sách:',
    components: [row],
  };
}
