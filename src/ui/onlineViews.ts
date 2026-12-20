import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
} from 'discord.js';
import { MIN_PLAYERS } from '../engine/balancer.js';
import { ABSTAIN_VOTE, type GameEngine } from '../engine/gameEngine.js';
import {
  canHuntTonight,
  getRole,
  isWolfPackMember,
  OPTIONAL_ROLE_IDS,
} from '../engine/roles.js';
import type {
  JudgementSummary,
  NightResolution,
  NominationSummary,
  PlayerState,
} from '../engine/types.js';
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

export function buildLobbyView(engine: GameEngine): ViewPayload {
  const guildId = engine.guildId;
  const embed = new EmbedBuilder()
    .setColor(COLORS.LOBBY)
    .setTitle('🐺 Ma Sói · Sảnh chờ')
    .setDescription(
      [
        `Chủ phòng: <@${engine.hostId}>`,
        `Bộ bài: **${PRESET_LABELS[engine.roleConfig.preset]}**`,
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
        name: 'Phân bổ vai dự kiến & Điểm cân bằng',
        value: formatRoleComposition(engine.players.length, engine.roleConfig),
      },
    )
    .setFooter({ text: 'Bắt đầu ván sẽ tự gom người đã đăng ký vào Phòng Voice Chính và mở Thread riêng.' });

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
      .setCustomId(cid('on', 'gather', guildId))
      .setLabel('Gom vào Voice')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(cid('on', 'cancel', guildId))
      .setLabel('Hủy phòng')
      .setStyle(ButtonStyle.Danger),
  );

  const presetRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(cid('on', 'preset', guildId, 'classic'))
      .setLabel('Cơ bản')
      .setStyle(engine.roleConfig.preset === 'classic' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(cid('on', 'preset', guildId, 'deluxe'))
      .setLabel('Mở rộng')
      .setStyle(engine.roleConfig.preset === 'deluxe' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(cid('on', 'preset', guildId, 'chaos'))
      .setLabel('Hỗn loạn')
      .setStyle(engine.roleConfig.preset === 'chaos' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(cid('on', 'reveal', guildId))
      .setLabel(engine.roleConfig.revealRoleOnDeath ? 'Lộ vai: Bật' : 'Lộ vai: Tắt')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`ww:help:overview:${guildId}:open`)
      .setLabel('Hướng dẫn')
      .setStyle(ButtonStyle.Secondary),
  );

  const toggleMenu = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(cid('on', 'toggle_role', guildId))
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

  return { embeds: [embed], components: [joinRow, presetRow, toggleMenu] };
}

export function buildPersonalRoleCard(engine: GameEngine, player: PlayerState): EmbedBuilder {
  if (!player.role) {
    return new EmbedBuilder()
      .setColor(COLORS.LOBBY)
      .setTitle('Chưa được chia vai')
      .setDescription('Vui lòng chờ ván đấu bắt đầu.');
  }
  const role = getRole(player.role);
  const pts = role.balancePoint >= 0 ? `+${role.balancePoint}` : `${role.balancePoint}`;
  const wakeTiming = role.wakesNight1Only
    ? 'Đêm đầu tiên'
    : role.wakesEveryNight
      ? 'Mỗi đêm'
      : role.id === 'hunter'
        ? 'Khi bị loại'
        : 'Thụ động';
  const lines = [
    `Phe: ${formatFactionDot(player.role)} **${formatFactionLabel(player.role)}** ${GLYPHS.SEP} Điểm cân bằng: \`${pts}\``,
    `Trạng thái: **${player.alive ? 'Còn sống' : 'Đã bị loại'}** ${GLYPHS.SEP} Thời điểm dùng kỹ năng: **${wakeTiming}**`,
    '',
    role.abilityDesc,
  ];

  if (player.role === 'witch') {
    lines.push(
      '',
      `Bình cứu: **${player.healPotion ? 'Còn' : 'Đã hết'}** ${GLYPHS.SEP} Bình độc: **${player.poisonPotion ? 'Còn' : 'Đã hết'}**`,
    );
  }
  if (player.role === 'priest') {
    lines.push('', `Lượt ban phước: **${player.priestUsed ? 'Đã dùng' : 'Còn 1 lần'}**`);
  }
  if (player.role === 'pi') {
    lines.push('', `Lượt điều tra: **${player.piUsed ? 'Đã dùng' : 'Còn 1 lần'}**`);
  }
  if (player.role === 'troublemaker') {
    lines.push('', `Lượt phá rối: **${player.troublemakerUsed ? 'Đã dùng' : 'Còn 1 lần'}**`);
  }
  if (player.role === 'drunk' && engine.round < 3) {
    lines.push('', `Tỉnh rượu vào đầu Đêm 3 (còn **${Math.max(1, 3 - engine.round)}** đêm nữa).`);
  }
  if (player.alive && engine.silencedPlayerId === player.id) {
    lines.push('', '**Cảnh báo:** Hôm nay bạn đang bị Người phù phép khóa mic và chat.');
  }
  if (player.alive && isWolfPackMember(player) && engine.wolvesBlockedTonight) {
    lines.push('', '**Cảnh báo:** Bầy Sói bị bỏ đói đêm nay do Người bệnh.');
  }
  if (
    player.alive &&
    player.role === 'fang_face' &&
    engine.phase === 'NIGHT_MAIN' &&
    !canHuntTonight(player, engine.players, engine.round)
  ) {
    lines.push('', '*Đêm nay bạn ngủ yên vì vẫn còn Sói khác sống sót.*');
  }
  if (engine.lovers && engine.lovers.includes(player.id)) {
    const partnerId = engine.lovers[0] === player.id ? engine.lovers[1]! : engine.lovers[0]!;
    const partnerName = engine.getPlayer(partnerId)?.displayName ?? partnerId;
    lines.push('', `Bạn đang là **Cặp đôi** với **${partnerName}** (chết cùng nhau).`);
  }
  if (player.role === 'hoodlum' && engine.hoodlumTargets) {
    const names = engine.hoodlumTargets.map((id) => engine.getPlayer(id)?.displayName ?? id);
    lines.push('', `2 mục tiêu phải chết: **${names.join(' và ')}**.`);
  }
  if (player.role === 'dire_wolf' && engine.direWolfCompanionId) {
    const name = engine.getPlayer(engine.direWolfCompanionId)?.displayName ?? engine.direWolfCompanionId;
    lines.push('', `Bạn đồng hành đã chọn: **${name}**.`);
  }
  if (player.role === 'doppelganger' && engine.doppelgangerTargetId) {
    const name = engine.getPlayer(engine.doppelgangerTargetId)?.displayName ?? engine.doppelgangerTargetId;
    lines.push('', `Người mẫu đã chọn: **${name}**.`);
  }

  return new EmbedBuilder()
    .setColor(role.cardColor)
    .setTitle(`Vai trò của bạn: ${role.name} (${role.englishName})`)
    .setDescription(lines.join('\n'))
    .setFooter({ text: 'Tin nhắn ẩn - gõ /role bất cứ lúc nào để xem lại.' });
}

export function buildNightStartedPublicView(engine: GameEngine, endsAtMs: number): ViewPayload {
  const guildId = engine.guildId;
  const blockedNote = engine.wolvesBlockedTonight
    ? '\n**Lưu ý:** Đêm nay có dấu hiệu bệnh dịch lan trong rừng.'
    : '';

  const embed = new EmbedBuilder()
    .setColor(COLORS.NIGHT)
    .setTitle(`Đêm thứ ${engine.round} đã xuống`)
    .setDescription(
      [
        `Màn đêm bao phủ ngôi làng. Voice chính đã được tắt mic.`,
        `Phe Sói mở \`#hang-sói\`. Các vai chức năng bấm **[Dùng kỹ năng đêm]** bên dưới để thao tác bí mật.`,
        `Hạn thao tác ${formatRelativeTime(endsAtMs)}${blockedNote}`,
      ].join('\n'),
    )
    .addFields({
      name: `Còn sống (${engine.getAlivePlayers().length}/${engine.players.length})`,
      value: formatPlayerRoster(engine.players, {
        revealDeadRoles: engine.roleConfig.revealRoleOnDeath,
        mentionDiscordUsers: true,
      }),
    });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(cid('on', 'night_action', guildId))
      .setLabel('Dùng kỹ năng đêm')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(cid('on', 'my_role', guildId))
      .setLabel('Xem vai bí mật')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(cid('on', 'grave_log', guildId))
      .setLabel('Nhật ký (Nghĩa Địa)')
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [row] };
}

export function buildWolfNightPrompt(engine: GameEngine, endsAtMs: number): ViewPayload {
  const hunters = engine.getActiveHunters();
  const candidates = engine.getAlivePlayers().filter((p) => !isWolfPackMember(p));
  const sleepingFangs = engine
    .getAliveWolves()
    .filter((w) => w.role === 'fang_face' && !canHuntTonight(w, engine.players, engine.round));

  const lines: string[] = [];
  if (engine.wolvesBlockedTonight) {
    lines.push('Bầy Sói đã cắn trúng **Người bệnh** đêm trước nên **không thể cắn ai đêm nay**.');
  } else {
    lines.push(
      'Bàn bạc và thống nhất 1 nạn nhân để cắn đêm nay.',
      'Khi tất cả Sói đi săn chọn cùng 1 người sẽ khóa mục tiêu ngay.',
      `Hạn chọn ${formatRelativeTime(endsAtMs)}`,
      '',
    );
    for (const w of hunters) {
      const pickId = engine.nightActions.wolfVotes[w.id];
      const pickName = pickId ? engine.getPlayer(pickId)?.displayName : 'Chưa chọn';
      lines.push(`${GLYPHS.ACTIVE} **${w.displayName}** (${formatRoleName(w.role)}) -> ${pickName}`);
    }
    if (sleepingFangs.length > 0) {
      lines.push(
        '',
        `*${sleepingFangs.map((f) => f.displayName).join(', ')} (Nanh sói) đang ngủ yên vì còn Sói khác sống.*`,
      );
    }
  }

  const embed = new EmbedBuilder()
    .setColor(COLORS.WOLF_WIN)
    .setTitle(`Hang Sói · Đêm ${engine.round}`)
    .setDescription(lines.join('\n') || 'Không còn Sói đi săn đêm nay.');

  if (engine.wolvesBlockedTonight || candidates.length === 0) {
    return { embeds: [embed], components: [] };
  }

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

export function buildPersonalNightActionView(
  engine: GameEngine,
  player: PlayerState,
  drafts: { firstPick?: string | null; witchHeal?: boolean; witchPoison?: string | null } = {},
): ViewPayload {
  const guildId = engine.guildId;
  const roleCard = buildPersonalRoleCard(engine, player);

  if (!player.alive) {
    return {
      embeds: [roleCard.setDescription('Bạn đã bị loại khỏi ván đấu. Hãy xuống Nghĩa Địa theo dõi diễn biến.')],
      components: [],
    };
  }

  if (engine.phase === 'NIGHT_WITCH') {
    if (player.role !== 'witch') {
      return {
        embeds: [roleCard.setDescription('Đang chờ **Phù thủy** hoàn tất lựa chọn bình cứu / bình độc.')],
        components: [],
      };
    }
    const witch = player;
    const heal = drafts.witchHeal ?? false;
    const poisonId = drafts.witchPoison ?? null;
    const wolfTarget =
      witch.healPotion && engine.nightActions.wolfTargetId
        ? engine.getPlayer(engine.nightActions.wolfTargetId)
        : undefined;
    const candidates = engine.getAlivePlayers().filter((p) => p.id !== witch.id);
    const poisonName = poisonId ? engine.getPlayer(poisonId)?.displayName : 'Không dùng';

    const embed = new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle(`Kỹ năng Phù thủy · Đêm ${engine.round}`)
      .setDescription(
        [
          witch.healPotion
            ? wolfTarget
              ? `Đêm nay Sói đã cắn: **${wolfTarget.displayName}**`
              : 'Đêm nay không có ai bị Sói cắn.'
            : 'Bạn đã dùng hết bình cứu.',
          `Bình cứu: **${witch.healPotion ? (heal ? 'Sẽ dùng' : 'Giữ lại') : 'Đã hết'}**`,
          `Bình độc: **${witch.poisonPotion ? poisonName : 'Đã hết'}**`,
          engine.nightActions.witchSubmitted ? `${GLYPHS.DONE} Đã xác nhận.` : 'Chọn rồi bấm [Xác nhận].',
        ].join('\n'),
      );

    const components: ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>[] = [];
    if (witch.poisonPotion && !engine.nightActions.witchSubmitted) {
      components.push(
        new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(cid('on', 'witch_poison', guildId))
            .setPlaceholder('Chọn mục tiêu bình độc (tùy chọn)')
            .addOptions([
              { label: 'Không dùng bình độc', value: '__none__', default: !poisonId },
              ...candidates.slice(0, 24).map((p) => ({
                label: p.displayName,
                value: p.id,
                default: p.id === poisonId,
              })),
            ]),
        ),
      );
    }
    components.push(
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
          .setCustomId(cid('on', 'witch_heal', guildId))
          .setLabel(heal ? 'Hủy dùng bình cứu' : 'Cứu người bị cắn')
          .setStyle(heal ? ButtonStyle.Success : ButtonStyle.Secondary)
          .setDisabled(engine.nightActions.witchSubmitted || !witch.healPotion || !wolfTarget),
        new ButtonBuilder()
          .setCustomId(cid('on', 'witch_confirm', guildId))
          .setLabel('Xác nhận')
          .setStyle(ButtonStyle.Primary)
          .setDisabled(engine.nightActions.witchSubmitted),
      ),
    );
    return { embeds: [embed], components };
  }

  if (engine.phase !== 'NIGHT_MAIN') {
    return { embeds: [roleCard], components: [] };
  }

  const alive = engine.getAlivePlayers();
  const others = alive.filter((p) => p.id !== player.id);

  if (player.role === 'guard') {
    const lastId = engine.lastNightGuardTargetId;
    const candidates = alive.filter((p) => p.id !== lastId);
    const embed = new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle(`Bảo vệ · Đêm ${engine.round}`)
      .setDescription(
        [
          'Chọn 1 người để che chắn khỏi bị Sói cắn đêm nay.',
          lastId
            ? `Đêm trước đã bảo vệ **${engine.getPlayer(lastId)?.displayName ?? ''}** (không thể chọn lại).`
            : 'Chưa có ràng buộc từ đêm trước.',
          engine.nightActions.guardSubmitted ? `${GLYPHS.DONE} Đã hoàn tất lượt bảo vệ.` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      );
    return {
      embeds: [embed],
      components: engine.nightActions.guardSubmitted
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_guard', guildId))
                .setPlaceholder('Chọn người cần bảo vệ')
                .addOptions(candidates.slice(0, 25).map((p) => ({ label: p.displayName, value: p.id }))),
            ),
          ],
    };
  }

  if (player.role === 'priest') {
    const done = player.priestUsed || engine.nightActions.priestSubmitted;
    const embed = new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle(`Tu sĩ · Đêm ${engine.round}`)
      .setDescription(
        done
          ? `${GLYPHS.DONE} Bạn đã hoàn tất / đã sử dụng quyền ban phước.`
          : 'Dùng **1 lần duy nhất cả ván**: chọn 1 người để miễn nhiễm cả Sói cắn lẫn bình độc đêm nay.',
      );
    return {
      embeds: [embed],
      components: done
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_priest', guildId))
                .setPlaceholder('Chọn người ban phước (hoặc Bỏ qua)')
                .addOptions([
                  { label: 'Bỏ qua đêm nay (giữ lượt)', value: '__skip__' },
                  ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
                ]),
            ),
          ],
    };
  }

  if (player.role === 'seer') {
    const embed = new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle(`Tiên tri · Đêm ${engine.round}`)
      .setDescription(
        engine.nightActions.seerSubmitted && engine.nightActions.seerTargetId
          ? `${GLYPHS.DONE} Kết quả: **${engine.getPlayer(engine.nightActions.seerTargetId)?.displayName ?? ''}** thuộc **${engine.nightActions.seerResult === 'werewolf' ? 'PHE SÓI' : 'PHE DÂN'}**.`
          : 'Chọn 1 người chơi khác để soi phe (Dân hay Sói).',
      );
    return {
      embeds: [embed],
      components: engine.nightActions.seerSubmitted
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_seer', guildId))
                .setPlaceholder('Chọn người muốn soi')
                .addOptions(others.slice(0, 25).map((p) => ({ label: p.displayName, value: p.id }))),
            ),
          ],
    };
  }

  if (player.role === 'pi') {
    const done = player.piUsed || engine.nightActions.piSubmitted;
    const embed = new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle(`Thám tử (P.I.) · Đêm ${engine.round}`)
      .setDescription(
        done
          ? engine.nightActions.piResult !== null
            ? `${GLYPHS.DONE} Kết quả điều tra: ${engine.nightActions.piResult ? '**CÓ ít nhất 1 Sói** trong cụm 3 người đó.' : '**KHÔNG có Sói** trong cụm 3 người đó.'}`
            : `${GLYPHS.DONE} Bạn đã bỏ qua hoặc đã dùng lượt điều tra.`
          : 'Dùng **1 lần duy nhất cả ván**: chọn 1 người để kiểm tra xem người đó và 2 người kế cạnh có ít nhất 1 Sói hay không.',
      );
    return {
      embeds: [embed],
      components: done
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_pi', guildId))
                .setPlaceholder('Chọn tâm cụm 3 người (hoặc Bỏ qua)')
                .addOptions([
                  { label: 'Bỏ qua đêm nay (giữ lượt)', value: '__skip__' },
                  ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
                ]),
            ),
          ],
    };
  }

  if (player.role === 'spellcaster') {
    const embed = new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle(`Người phù phép · Đêm ${engine.round}`)
      .setDescription(
        engine.nightActions.spellcasterSubmitted
          ? `${GLYPHS.DONE} Đã chọn khóa miệng **${engine.getPlayer(engine.nightActions.spellcasterTargetId ?? '')?.displayName ?? ''}** trong ngày mai.`
          : 'Chọn 1 người chơi sẽ bị **khóa mic và chat** suốt ban ngày hôm sau.',
      );
    return {
      embeds: [embed],
      components: engine.nightActions.spellcasterSubmitted
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_spell', guildId))
                .setPlaceholder('Chọn người bị khóa miệng')
                .addOptions(alive.slice(0, 25).map((p) => ({ label: p.displayName, value: p.id }))),
            ),
          ],
    };
  }

  if (player.role === 'troublemaker') {
    const done = player.troublemakerUsed || engine.nightActions.troublemakerSubmitted;
    const embed = new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle(`Kẻ phá rối · Đêm ${engine.round}`)
      .setDescription(
        done
          ? `${GLYPHS.DONE} ${engine.nightActions.troublemakerActivated ? 'Ngày mai làng sẽ treo cổ 2 người!' : 'Bạn đã giữ lượt phá rối.'}`
          : 'Dùng **1 lần duy nhất cả ván**: kích hoạt để ngày mai làng bỏ phiếu treo cổ **2 người** thay vì 1.',
      );
    return {
      embeds: [embed],
      components: done
        ? []
        : [
            new ActionRowBuilder<ButtonBuilder>().addComponents(
              new ButtonBuilder()
                .setCustomId(cid('on', 'act_tm', guildId, 'yes'))
                .setLabel('Kích hoạt treo cổ 2 người')
                .setStyle(ButtonStyle.Danger),
              new ButtonBuilder()
                .setCustomId(cid('on', 'act_tm', guildId, 'no'))
                .setLabel('Giữ lượt (bỏ qua)')
                .setStyle(ButtonStyle.Secondary),
            ),
          ],
    };
  }

  if (player.role === 'cupid' && engine.round === 1) {
    const first = drafts.firstPick ?? null;
    const embed = new EmbedBuilder()
      .setColor(COLORS.LOVERS_WIN)
      .setTitle('Thần tình yêu · Đêm đầu tiên')
      .setDescription(
        engine.nightActions.cupidSubmitted
          ? `${GLYPHS.DONE} Đã ghép đôi thành công.`
          : first
            ? `Đã chọn người thứ nhất: **${engine.getPlayer(first)?.displayName ?? ''}**. Hãy chọn người thứ hai.`
            : 'Chọn **2 người chơi** để ghép thành cặp đôi (chết cùng nhau).',
      );
    return {
      embeds: [embed],
      components: engine.nightActions.cupidSubmitted
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_cupid', guildId, first ?? 'first'))
                .setPlaceholder(first ? 'Chọn người thứ 2 trong cặp đôi' : 'Chọn người thứ 1 trong cặp đôi')
                .addOptions(
                  alive
                    .filter((p) => p.id !== first)
                    .slice(0, 25)
                    .map((p) => ({ label: p.displayName, value: p.id })),
                ),
            ),
          ],
    };
  }

  if (player.role === 'doppelganger' && engine.round === 1) {
    const embed = new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle('Nhân bản · Đêm đầu tiên')
      .setDescription(
        engine.nightActions.doppelgangerSubmitted
          ? `${GLYPHS.DONE} Đã chọn người mẫu: **${engine.getPlayer(engine.doppelgangerTargetId ?? '')?.displayName ?? ''}**.`
          : 'Chọn 1 người chơi khác làm mẫu. Khi người đó chết, bạn sẽ kế thừa vai trò của họ.',
      );
    return {
      embeds: [embed],
      components: engine.nightActions.doppelgangerSubmitted
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_dop', guildId))
                .setPlaceholder('Chọn người mẫu')
                .addOptions(others.slice(0, 25).map((p) => ({ label: p.displayName, value: p.id }))),
            ),
          ],
    };
  }

  if (player.role === 'hoodlum' && engine.round === 1) {
    const first = drafts.firstPick ?? null;
    const embed = new EmbedBuilder()
      .setColor(COLORS.HOODLUM_WIN)
      .setTitle('Du côn · Đêm đầu tiên')
      .setDescription(
        engine.nightActions.hoodlumSubmitted
          ? `${GLYPHS.DONE} Đã khóa 2 mục tiêu bí mật.`
          : first
            ? `Mục tiêu 1: **${engine.getPlayer(first)?.displayName ?? ''}**. Chọn mục tiêu thứ 2.`
            : 'Chọn **2 người chơi khác** phải chết để bạn giành chiến thắng kèm khi hết ván.',
      );
    return {
      embeds: [embed],
      components: engine.nightActions.hoodlumSubmitted
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_hoodlum', guildId, first ?? 'first'))
                .setPlaceholder(first ? 'Chọn mục tiêu thứ 2' : 'Chọn mục tiêu thứ 1')
                .addOptions(
                  others
                    .filter((p) => p.id !== first)
                    .slice(0, 25)
                    .map((p) => ({ label: p.displayName, value: p.id })),
                ),
            ),
          ],
    };
  }

  if (player.role === 'dire_wolf' && engine.round === 1) {
    const embed = new EmbedBuilder()
      .setColor(COLORS.WOLF_WIN)
      .setTitle('Sói tuyết · Chọn bạn đồng hành (Đêm 1)')
      .setDescription(
        engine.nightActions.direWolfSubmitted
          ? `${GLYPHS.DONE} Đã chọn bạn đồng hành: **${engine.getPlayer(engine.direWolfCompanionId ?? '')?.displayName ?? ''}**.`
          : 'Chọn 1 người đồng hành. Nếu người đó chết, bạn sẽ chết theo. (Cắn nạn nhân ở `#hang-sói`).',
      );
    return {
      embeds: [embed],
      components: engine.nightActions.direWolfSubmitted
        ? []
        : [
            new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId(cid('on', 'act_dire', guildId))
                .setPlaceholder('Chọn bạn đồng hành')
                .addOptions(others.slice(0, 25).map((p) => ({ label: p.displayName, value: p.id }))),
            ),
          ],
    };
  }

  if (isWolfPackMember(player)) {
    return {
      embeds: [roleCard.addFields({ name: 'Hành động đêm', value: 'Mở kênh `#hang-sói` để bàn bạc và chọn nạn nhân cùng bầy Sói.' })],
      components: [],
    };
  }

  return {
    embeds: [roleCard.addFields({ name: 'Hành động đêm', value: 'Bạn không có kỹ năng cần bấm đêm nay. Hãy chờ trời sáng.' })],
    components: [],
  };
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
                ? ` ${GLYPHS.SEP} ${formatFactionDot(p.role)} ${formatRoleName(p.role)}`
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
        `**${hunter?.displayName ?? 'Thợ săn'}** vừa bị loại và có quyền kéo theo 1 người chơi khác.`,
        `Hạn nổ súng ${formatRelativeTime(endsAtMs)}`,
      ].join('\n'),
    );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(cid('on', 'hunter_shot', engine.guildId))
      .setPlaceholder('Chỉ Thợ săn mới thao tác được')
      .addOptions([
        { label: 'Bỏ qua, không bắn ai', value: '__none__' },
        ...candidates.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
      ]),
  );

  return { embeds: [embed], components: [row] };
}

export function buildDayDiscussionView(engine: GameEngine, endsAtMs: number): ViewPayload {
  const aliveCount = engine.getAlivePlayers().length;
  const needed = Math.floor(aliveCount / 2) + 1;
  const silencedNote = engine.silencedPlayerId
    ? `\nBị phù phép im lặng hôm nay: <@${engine.silencedPlayerId}> (khóa mic & chat).`
    : '';
  const doubleLynchNote =
    engine.lynchesRemainingToday > 1
      ? `\n**Kẻ phá rối kích hoạt:** Hôm nay làng sẽ bỏ phiếu treo cổ **2 người**.`
      : '';

  const embed = new EmbedBuilder()
    .setColor(COLORS.DAY)
    .setTitle(`Thảo luận ban ngày · Ngày ${engine.round}`)
    .setDescription(
      [
        `Voice chính đã mở mic cho người còn sống.${silencedNote}${doubleLynchNote}`,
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
    new ButtonBuilder()
      .setCustomId(cid('on', 'my_role', engine.guildId))
      .setLabel('Xem vai bí mật')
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
  const lynchBadge = engine.lynchesRemainingToday > 1 ? ` (Lượt còn lại: ${engine.lynchesRemainingToday})` : '';

  const embed = new EmbedBuilder()
    .setColor(COLORS.DAY)
    .setTitle(`Bỏ phiếu đề cử · Ngày ${engine.round}${lynchBadge}`)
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
        ...alive.slice(0, 24).map((p) => ({ label: p.displayName, value: p.id })),
      ]),
  );

  const btnRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(cid('on', 'my_role', engine.guildId))
      .setLabel('Xem vai bí mật')
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [row, btnRow] };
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
    new ButtonBuilder()
      .setCustomId(cid('on', 'my_role', engine.guildId))
      .setLabel('Xem vai bí mật')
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
    new ButtonBuilder()
      .setCustomId(cid('on', 'my_role', engine.guildId))
      .setLabel('Xem vai bí mật')
      .setStyle(ButtonStyle.Secondary),
  );

  return { embeds: [embed], components: [row] };
}

export function buildJudgementResultEmbed(engine: GameEngine, summary: JudgementSummary): EmbedBuilder {
  const accused = engine.getPlayer(summary.accusedId);
  const roleSuffix =
    summary.lynched && engine.roleConfig.revealRoleOnDeath && accused?.role
      ? ` (${formatFactionDot(accused.role)} ${formatRoleName(accused.role)})`
      : '';
  const extraDeaths = summary.cascadeDeaths
    .filter((d) => d.playerId !== summary.accusedId)
    .map((d) => engine.getPlayer(d.playerId)?.displayName ?? d.playerId);
  const cascadeNote =
    extraDeaths.length > 0 ? `\nChết kèm theo: **${extraDeaths.join(', ')}**.` : '';
  return new EmbedBuilder()
    .setColor(summary.lynched ? COLORS.JUDGEMENT : COLORS.VILLAGE_WIN)
    .setTitle(summary.lynched ? 'Bản án đã được thực thi' : 'Đã được tha bổng')
    .setDescription(
      [
        `**${accused?.displayName ?? ''}**${roleSuffix} ${summary.lynched ? 'đã bị treo cổ và chuyển xuống Nghĩa Địa.' : 'được dân làng tha bổng.'}${cascadeNote}`,
        `Tỷ số phiếu: Treo cổ **${summary.guiltyCount}** ${GLYPHS.SEP} Tha bổng **${summary.innocentCount}**`,
      ].join('\n'),
    );
}

export function buildVictoryView(engine: GameEngine): ViewPayload {
  const win = formatWinBanner(engine.winner, engine.hoodlumWon);
  const embed = new EmbedBuilder()
    .setColor(win.color)
    .setTitle(win.title)
    .setDescription(win.subtitle)
    .addFields({
      name: 'Tổng kết vai trò ván đấu',
      value: formatPlayerRoster(engine.players, { showRoles: true, mentionDiscordUsers: true }),
    })
    .setFooter({ text: 'Thread ván đấu sẽ được lưu trữ và quyền các kênh được đặt lại.' });
  return { embeds: [embed], components: [] };
}

export function buildGraveyardWelcomeEmbed(playerNames: readonly string[]): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(COLORS.GRAVEYARD)
    .setTitle('Nghĩa Địa')
    .setDescription(
      [
        `Chào mừng **${playerNames.join(', ')}** xuống Nghĩa Địa.`,
        `Bạn có thể trò chuyện tự do tại đây và bấm **[Nhật ký (Nghĩa Địa)]** ở Thread ván đấu để xem toàn bộ diễn biến.`,
      ].join('\n'),
    );
}
