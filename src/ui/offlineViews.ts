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
import type { OfflineEngine, OfflineNightStep } from '../engine/offlineEngine.js';
import { getRole, getRoleList, OPTIONAL_ROLE_IDS } from '../engine/roles.js';
import type { PlayerState } from '../engine/types.js';
import {
  cid,
  COLORS,
  formatFactionDot,
  formatFactionLabel,
  formatPlayerRoster,
  formatRelativeTime,
  formatRoleComposition,
  formatRoleName,
  formatWinBanner,
  GLYPHS,
  PRESET_LABELS,
  type ViewPayload,
} from './theme.js';

const STEP_LABELS: Record<OfflineNightStep, string> = {
  cupid: 'Thần tình yêu',
  doppelganger: 'Nhân bản',
  hoodlum: 'Du côn',
  dire_wolf: 'Sói tuyết',
  werewolf: 'Sói',
  guard: 'Bảo vệ',
  priest: 'Tu sĩ',
  witch: 'Phù thủy',
  seer: 'Tiên tri',
  pi: 'Thám tử',
  spellcaster: 'Người phù phép',
  troublemaker: 'Kẻ phá rối',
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
    const win = formatWinBanner(engine.winner, engine.hoodlumWon);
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
      `Bộ bài: **${PRESET_LABELS[engine.roleConfig.preset]}**`,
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
      .setCustomId(`ww:help:modes:${guildId}:open`)
      .setLabel('Hướng dẫn')
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [row] };
}

export function buildOfflineRoleCard(player: PlayerState, engine?: OfflineEngine): EmbedBuilder {
  const role = player.role ? getRole(player.role) : null;
  if (!role) {
    return new EmbedBuilder()
      .setColor(COLORS.OFFLINE)
      .setTitle('Chưa được gán vai')
      .setDescription('Vui lòng chờ Quản trò hoàn tất phát bài.');
  }
  const pts = role.balancePoint >= 0 ? `+${role.balancePoint}` : `${role.balancePoint}`;
  const wakeTiming = role.wakesNight1Only
    ? 'Đêm đầu tiên'
    : role.wakesEveryNight
      ? 'Mỗi đêm'
      : role.id === 'hunter'
        ? 'Khi bị loại'
        : 'Thụ động';
  const lines = [
    `Phe: ${formatFactionDot(player.role)} **${formatFactionLabel(player.role)}** ${GLYPHS.SEP} Điểm: \`${pts}\``,
    `Trạng thái: **${player.alive ? 'Còn sống' : 'Đã bị loại'}** ${GLYPHS.SEP} Thời điểm: **${wakeTiming}**`,
    '',
    role.abilityDesc,
  ];
  if (player.role === 'witch') {
    lines.push('', `Bình cứu: **${player.healPotion ? 'Còn' : 'Hết'}** ${GLYPHS.SEP} Bình độc: **${player.poisonPotion ? 'Còn' : 'Hết'}**`);
  }
  if (player.role === 'drunk' && engine && engine.round < 3) {
    lines.push('', `Tỉnh rượu vào đầu Đêm 3 (còn **${Math.max(1, 3 - engine.round)}** đêm nữa).`);
  }
  return new EmbedBuilder()
    .setColor(role.cardColor)
    .setTitle(`Vai trò của bạn: ${role.name} (${role.englishName})`)
    .setDescription(lines.join('\n'))
    .setFooter({ text: 'Tin nhắn ẩn - gõ /role bất cứ lúc nào để xem lại.' });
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
        `${noticePrefix}Bộ bài: **${PRESET_LABELS[engine.roleConfig.preset]}**\nNgười chơi (${engine.players.length}):\n${formatPlayerRoster(engine.players)}\n\nCấu hình tự động:\n${formatRoleComposition(engine.players.length, engine.roleConfig)}`,
      )
      .setFooter({ text: `Tối thiểu ${MIN_PLAYERS} người để bắt đầu` });

    const userSelect = new ActionRowBuilder<UserSelectMenuBuilder>().addComponents(
      new UserSelectMenuBuilder()
        .setCustomId(cid('off', 'add_users', guildId))
        .setPlaceholder('Thêm người chơi từ Discord')
        .setMinValues(1)
        .setMaxValues(10),
    );

    const roleSelect = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(cid('off', 'toggle_role', guildId))
        .setPlaceholder('Bật / tắt nhanh từng vai trò chức năng')
        .addOptions(
          OPTIONAL_ROLE_IDS.slice(0, 25).map((id) => {
            const r = getRole(id);
            const on = engine.roleConfig.enabledRoles[id];
            const pts = r.balancePoint >= 0 ? `+${r.balancePoint}` : `${r.balancePoint}`;
            return {
              label: `${on ? GLYPHS.DONE : GLYPHS.DEAD} ${r.name} (${pts})`,
              description: r.shortDesc,
              value: id,
            };
          }),
        ),
    );

    const presetRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(cid('off', 'preset', guildId, 'classic'))
        .setLabel('Cơ bản')
        .setStyle(engine.roleConfig.preset === 'classic' ? ButtonStyle.Primary : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'preset', guildId, 'deluxe'))
        .setLabel('Mở rộng')
        .setStyle(engine.roleConfig.preset === 'deluxe' ? ButtonStyle.Primary : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'preset', guildId, 'chaos'))
        .setLabel('Hỗn loạn')
        .setStyle(engine.roleConfig.preset === 'chaos' ? ButtonStyle.Primary : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'open_names', guildId))
        .setLabel('Nhập tên')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(cid('off', 'clear_one', guildId))
        .setLabel('Xóa người')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(engine.players.length === 0),
    );

    const actionRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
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

    return { embeds: [embed], components: [userSelect, roleSelect, presetRow, actionRow] };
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
      .setTitle('Bảng Quản Trò · Gán vai thủ công (20 vai)')
      .setDescription(
        `${noticePrefix}Còn **${unassigned}** người chưa có vai.\n\n${engine.players
          .map((p) => {
            const active = p.id === selectedId ? GLYPHS.ACTIVE : p.role ? GLYPHS.DONE : GLYPHS.DEAD;
            return `${active} **${p.displayName}** ${GLYPHS.SEP} ${formatFactionDot(p.role)} ${formatRoleName(p.role)}`;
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
          getRoleList()
            .slice(0, 25)
            .map((r) => ({
              label: `${r.name} (${r.englishName})`,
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
    const steps = engine.getActiveNightSteps();
    const step = engine.currentStep;
    const isLastStep = engine.currentStepIndex >= steps.length - 1;
    const stepper = steps
      .map((s, idx) => {
        const label = `${idx + 1}. ${STEP_LABELS[s]}`;
        if (idx === engine.currentStepIndex) return `**${GLYPHS.ACTIVE} ${label}**`;
        if (idx < engine.currentStepIndex) return `${GLYPHS.DONE} ${label}`;
        return label;
      })
      .join(` ${GLYPHS.SEP} `);

    const alive = engine.getAlivePlayers();
    const embed = new EmbedBuilder()
      .setColor(COLORS.NIGHT)
      .setTitle(`Bảng Quản Trò · Ban đêm ${engine.round}`);

    const components: ActionRowBuilder<StringSelectMenuBuilder | ButtonBuilder>[] = [];

    if (step === 'werewolf') {
      const blocked = engine.wolvesBlockedTonight;
      const currentTarget = engine.nightActions.wolfTargetId
        ? engine.getPlayer(engine.nightActions.wolfTargetId)?.displayName
        : 'Chưa chọn';
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Sói** ${blocked ? '*(Bị Người bệnh khóa cắn đêm nay)*' : ''}\nĐọc: *"Sói ơi, thức dậy và chọn nạn nhân."*\nMục tiêu hiện tại: **${currentTarget}**`,
      );
      if (!blocked) {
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
      }
    } else if (step === 'guard') {
      const lastGuardName = engine.lastNightGuardTargetId
        ? engine.getPlayer(engine.lastNightGuardTargetId)?.displayName
        : null;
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
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Bảo vệ**\n${lastGuardName ? `Đêm trước: **${lastGuardName}** (đã ẩn)\n` : ''}Đang bảo vệ: **${engine.nightActions.guardTargetId ? engine.getPlayer(engine.nightActions.guardTargetId)?.displayName : 'Chưa chọn'}**`,
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_guard', guildId))
            .setPlaceholder('Chọn người được bảo vệ')
            .addOptions([{ label: 'Không bảo vệ ai', value: '__none__' }, ...optionsList]),
        ),
      );
    } else if (step === 'priest') {
      const priest = engine.getAliveByRole('priest')[0];
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Tu sĩ** ${!priest || priest.priestUsed ? '*(Đã dùng hoặc đã chết - giả vờ gọi)*' : ''}\nBan phước bất tử (chặn cả Sói lẫn Độc) trong đêm nay.`,
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_priest', guildId))
            .setPlaceholder('Chọn người được ban phước')
            .setDisabled(!priest || priest.priestUsed)
            .addOptions([
              { label: 'Không dùng đêm nay', value: '__none__' },
              ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
            ]),
        ),
      );
    } else if (step === 'witch') {
      const witch = engine.getAliveByRole('witch')[0];
      const wolfVictim = engine.nightActions.wolfTargetId
        ? engine.getPlayer(engine.nightActions.wolfTargetId)?.displayName
        : null;
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Phù thủy** ${!witch ? '*(Đã chết - giả vờ gọi)*' : ''}\nNạn nhân bị Sói cắn: **${wolfVictim ?? 'Không có'}**\nBình cứu: **${witch?.healPotion ? (engine.nightActions.witchHealUsed ? 'Đang chọn DÙNG' : 'Còn') : 'Hết'}**\nBình độc: **${witch?.poisonPotion ? (engine.nightActions.witchPoisonTargetId ? engine.getPlayer(engine.nightActions.witchPoisonTargetId)?.displayName : 'Chưa dùng') : 'Hết'}**`,
      );
      components.push(
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(cid('off', 'n_witch_heal', guildId))
            .setLabel(engine.nightActions.witchHealUsed ? 'Hủy bình cứu' : 'Dùng bình cứu')
            .setStyle(engine.nightActions.witchHealUsed ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setDisabled(!witch?.healPotion || !engine.nightActions.wolfTargetId),
        ),
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_witch_poison', guildId))
            .setPlaceholder('Chọn mục tiêu bình độc')
            .setDisabled(!witch?.poisonPotion)
            .addOptions([
              { label: 'Không dùng bình độc', value: '__none__' },
              ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
            ]),
        ),
      );
    } else if (step === 'seer') {
      const resultText = engine.lastSeerCheck
        ? `\nKết quả: **${engine.lastSeerCheck.targetName}** -> **${engine.lastSeerCheck.signalHint}**`
        : '';
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Tiên tri**${resultText}`,
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_seer', guildId))
            .setPlaceholder('Chọn người được soi')
            .addOptions([
              { label: 'Bỏ qua lượt soi', value: '__none__' },
              ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
            ]),
        ),
      );
    } else if (step === 'pi') {
      const pi = engine.getAliveByRole('pi')[0];
      const resultText = engine.lastPiCheck
        ? `\nCụm (${engine.lastPiCheck.checkedNames.join(', ')}) -> **${engine.lastPiCheck.signalHint}**`
        : '';
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Thám tử (P.I.)** ${!pi || pi.piUsed ? '*(Đã dùng hoặc đã chết)*' : ''}${resultText}`,
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_pi', guildId))
            .setPlaceholder('Chọn tâm cụm 3 người')
            .setDisabled(!pi || pi.piUsed)
            .addOptions([
              { label: 'Không dùng đêm nay', value: '__none__' },
              ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
            ]),
        ),
      );
    } else if (step === 'spellcaster') {
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Người phù phép**\nChọn người bị khóa miệng không được nói ngày hôm sau.`,
      );
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('off', 'n_spell', guildId))
            .setPlaceholder('Chọn người bị khóa miệng')
            .addOptions([
              { label: 'Bỏ qua', value: '__none__' },
              ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
            ]),
        ),
      );
    } else if (step === 'troublemaker') {
      const tm = engine.getAliveByRole('troublemaker')[0];
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt Kẻ phá rối** ${!tm || tm.troublemakerUsed ? '*(Đã dùng hoặc đã chết)*' : ''}\nTrạng thái: **${engine.nightActions.troublemakerActivated ? 'KÍCH HOẠT (mai treo cổ 2 người)' : 'Không kích hoạt'}**`,
      );
      components.push(
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(cid('off', 'n_tm_toggle', guildId))
            .setLabel(engine.nightActions.troublemakerActivated ? 'Hủy kích hoạt' : 'Kích hoạt treo cổ 2 người')
            .setStyle(engine.nightActions.troublemakerActivated ? ButtonStyle.Danger : ButtonStyle.Secondary)
            .setDisabled(!tm || tm.troublemakerUsed),
        ),
      );
    } else {
      const label = STEP_LABELS[step];
      const targetId =
        step === 'doppelganger'
          ? engine.doppelgangerTargetId
          : step === 'dire_wolf'
            ? engine.direWolfCompanionId
            : null;
      embed.setDescription(
        `${noticePrefix}${stepper}\n\n${GLYPHS.DIVIDER}\n**Lượt ${label} (Đêm 1)**\nChọn mục tiêu trực tiếp trên bàn chơi rồi bấm Tiếp theo.${targetId ? `\nĐã ghi nhận: **${engine.getPlayer(targetId)?.displayName ?? ''}**` : ''}`,
      );
      if (step === 'doppelganger' || step === 'dire_wolf') {
        components.push(
          new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
            new StringSelectMenuBuilder()
              .setCustomId(cid('off', step === 'doppelganger' ? 'n_dop' : 'n_dire', guildId))
              .setPlaceholder(`Chọn mục tiêu cho ${label}`)
              .addOptions([
                { label: 'Bỏ qua', value: '__none__' },
                ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
              ]),
          ),
        );
      }
    }

    const navRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(cid('off', 'n_prev', guildId))
        .setLabel('Quay lại')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(engine.currentStepIndex === 0),
      isLastStep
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
        `${noticePrefix}**${hunter?.displayName ?? 'Thợ săn'}** vừa bị loại.\nHãy hỏi Thợ săn muốn kéo theo ai chết cùng.`,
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

  const win = formatWinBanner(engine.winner, engine.hoodlumWon);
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
