import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { getRolesByFaction } from '../engine/roles.js';
import { COLORS, GLYPHS, type ViewPayload } from './theme.js';

export type HelpTab = 'overview' | 'village' | 'wolves' | 'modes';

const HELP_TABS: ReadonlyArray<{ id: HelpTab; label: string }> = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'village', label: 'Phe Dân (Xanh)' },
  { id: 'wolves', label: 'Sói & Phe thứ 3' },
  { id: 'modes', label: 'Online & Offline' },
];

export function isHelpTab(value: string): value is HelpTab {
  return value === 'overview' || value === 'village' || value === 'wolves' || value === 'modes';
}

function formatRoleLines(
  roles: ReturnType<typeof getRolesByFaction>['village'],
): string {
  return roles
    .map((r) => {
      const pts = r.balancePoint >= 0 ? `+${r.balancePoint}` : `${r.balancePoint}`;
      return `${GLYPHS.ACTIVE} **${r.name}** (${r.englishName} · \`${pts}\`) - ${r.abilityDesc}`;
    })
    .join('\n');
}

function buildEmbedForTab(tab: HelpTab): EmbedBuilder {
  const grouped = getRolesByFaction();

  if (tab === 'village') {
    return new EmbedBuilder()
      .setColor(COLORS.VILLAGE_WIN)
      .setTitle('Phe Dân (Xanh dương) - 14 vai trò')
      .setDescription(formatRoleLines(grouped.village))
      .setFooter({ text: 'Điểm số dương càng cao càng lợi cho Phe Dân.' });
  }

  if (tab === 'wolves') {
    return new EmbedBuilder()
      .setColor(COLORS.WOLF_WIN)
      .setTitle('Phe Sói (Đỏ) & Phe thứ 3 (Nâu / Đỏ rượu)')
      .setDescription(
        [
          '**Phe Sói (Đỏ)**',
          formatRoleLines(grouped.werewolf),
          '',
          '**Phe thứ 3 / Solo**',
          `🟤 **Kẻ chán đời** (Tanner · \`-2\`) - ${grouped.solo[0]!.abilityDesc}`,
          `🟣 **Du côn** (Hoodlum · \`0\`) - ${grouped.solo[1]!.abilityDesc}`,
        ].join('\n'),
      )
      .addFields({
        name: 'Ghi chú màu sắc theo lá bài',
        value: [
          `🔵 **Xanh dương:** Phe Dân`,
          `🔴 **Đỏ:** Phe Sói (Bị nguyền soi ban đầu ra Dân, bị cắn mới hóa Sói)`,
          `🟤 **Nâu:** Kẻ chán đời (thắng riêng khi bị giết)`,
          `🟣 **Đỏ rượu:** Du côn (thắng kèm khi còn sống và 2 mục tiêu đã chết)`,
        ].join('\n'),
      })
      .setFooter({ text: 'Điểm số âm càng sâu càng lợi cho Phe Sói.' });
  }

  if (tab === 'modes') {
    return new EmbedBuilder()
      .setColor(COLORS.DAY)
      .setTitle('Cách chơi Online (/game) & Offline (/offline)')
      .setDescription(
        [
          '**1. Chế độ Online (`/game`) - Tự động 100%**',
          `${GLYPHS.ACTIVE} Toàn bộ ván đấu chạy gọn trong danh mục \`🐺 MA SÓI\`. Mỗi ván tự tạo 1 **Thread riêng trong \`#sân-làng\`** để không làm loạn kênh.`,
          `${GLYPHS.ACTIVE} Khi bấm \`[Bắt đầu]\` hoặc \`[Gom vào Voice]\`, bot tự di chuyển người đã đăng ký từ kênh thoại khác về \`Phòng Voice Chính\`.`,
          `${GLYPHS.ACTIVE} Ban đêm bot tự tắt mic toàn bộ. Phe Sói bàn bạc tại \`#hang-sói\`; các vai đơn bấm nút \`[Dùng kỹ năng đêm]\` ngay trên Thread để thao tác kín bằng menu ẩn.`,
          `${GLYPHS.ACTIVE} Người đã chết và tài khoản không chơi bị **khóa chat/phản hồi** ở mọi kênh của người sống và không vào được \`Phòng Voice Chính\`. Người chết xuống riêng Voice \`Nghĩa Địa\` nói chuyện tự do.`,
          `${GLYPHS.ACTIVE} Gõ \`/role\` (hoặc bấm \`[Xem vai bí mật]\`) bất cứ lúc nào để tra cứu vai trò, phe, kỹ năng và trạng thái hiện tại của riêng bạn.`,
          `${GLYPHS.ACTIVE} Ban ngày: thảo luận 3 phút -> Đề cử -> Biện hộ 60s (mở mic riêng) -> Phán quyết \`🪢 Treo cổ\` / \`🕊️ Tha bổng\`. Người chết tự chuyển sang Voice \`Nghĩa Địa\` và chỉ đọc ở kênh khác.`,
          '',
          '**2. Chế độ Offline (`/offline`) - Trợ lý Quản trò ngoài đời**',
          `${GLYPHS.ACTIVE} Gõ \`/offline start\` để bot tự tạo 1 Thread gọn gàng cho bàn chơi.`,
          `${GLYPHS.ACTIVE} Hỗ trợ chọn bộ bài (**Cơ bản / Mở rộng / Hỗn loạn**), xem điểm cân bằng, bốc bài ngẫu nhiên qua bot hoặc gán vai bài giấy thủ công.`,
          `${GLYPHS.ACTIVE} Checklist ban đêm tự động hiện đúng những vai có mặt trong ván (không dài dòng).`,
        ].join('\n'),
      )
      .setFooter({ text: 'Dùng /game cancel hoặc /offline cancel nếu cần kết thúc sớm.' });
  }

  return new EmbedBuilder()
    .setColor(COLORS.LOBBY)
    .setTitle('Phương pháp chơi · Ma Sói GM (Ultimate Werewolf Deluxe)')
    .setDescription(
      [
        'Chào mừng đến với **Ma Sói GM** - hỗ trợ đầy đủ **20 vai trò** theo bộ Ultimate Werewolf Deluxe, phân màu theo phe và tự tính điểm cân bằng.',
        '',
        '**Điều kiện thắng:**',
        `${GLYPHS.SEP} **Phe Dân (Xanh):** Loại hết toàn bộ bầy Sói.`,
        `${GLYPHS.SEP} **Phe Sói (Đỏ):** Số Sói còn sống >= số người phe khác còn sống.`,
        `${GLYPHS.SEP} **Kẻ chán đời (Nâu):** Bị treo cổ hoặc bị giết.`,
        `${GLYPHS.SEP} **Cặp đôi khác phe:** Hai người cuối cùng còn sống.`,
        `${GLYPHS.SEP} **Du côn (Đỏ rượu):** Thắng kèm khi hết ván mà còn sống và 2 mục tiêu đã chết.`,
        '',
        '**Lệnh nhanh:**',
        '`/help` - Mở bảng hướng dẫn tương tác này',
        '`/role` - Xem vai trò, phe, kỹ năng và trạng thái hiện tại của bạn',
        '`/game setup` · `/game create` · `/game gather` · `/game roles` · `/game cancel`',
        '`/offline start` · `/offline panel` · `/offline cancel`',
      ].join('\n'),
    )
    .setFooter({ text: 'Bấm các nút bên dưới để xem chi tiết từng phe và cách chơi.' });
}

export function buildHelpView(tab: HelpTab, scopeId: string): ViewPayload {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    ...HELP_TABS.map((t) =>
      new ButtonBuilder()
        .setCustomId(`ww:help:${t.id}:${scopeId}`)
        .setLabel(t.label)
        .setStyle(t.id === tab ? ButtonStyle.Primary : ButtonStyle.Secondary),
    ),
  );
  return {
    embeds: [buildEmbedForTab(tab)],
    components: [row],
  };
}

export function buildGuideChannelMessages(guildId: string): ViewPayload[] {
  const grouped = getRolesByFaction();
  const introEmbed = new EmbedBuilder()
    .setColor(COLORS.NIGHT)
    .setTitle('🐺 MA SÓI · Phương pháp chơi & Luật cơ bản')
    .setDescription(
      [
        'Kênh này luôn cố định để người chơi mới xem lại luật bất cứ lúc nào.',
        '',
        '**Cơ cấu phòng trong danh mục:**',
        `${GLYPHS.SEP} \`#phương-pháp-chơi\` - Sổ tay luật chơi và danh sách 20 vai trò`,
        `${GLYPHS.SEP} \`#sảnh-chờ\` - Tạo phòng \`/game create\`, chỉnh bộ bài và gom người vào Voice`,
        `${GLYPHS.SEP} \`#sân-làng\` - Tự tạo **Thread riêng** cho mỗi ván đấu để kênh luôn gọn`,
        `${GLYPHS.SEP} \`#hang-sói\` - Phòng riêng của phe Sói vào ban đêm`,
        `${GLYPHS.SEP} \`#nghĩa-địa\` & Voice \`Nghĩa Địa\` - Khu vực riêng cho người đã chết`,
        `${GLYPHS.SEP} \`Phòng Voice Chính\` - Bot tự kéo người chơi đã đăng ký vào và quản lý mic (khóa người chết / người không chơi)`,
        '',
        '**Thứ tự hành động ban đêm:**',
        '`Đêm 1: Thần tình yêu -> Nhân bản -> Du côn -> Sói tuyết`',
        '`Mỗi đêm: Sói -> Bảo vệ -> Tu sĩ -> Phù thủy -> Tiên tri -> Thám tử -> Người phù phép -> Kẻ phá rối`',
      ].join('\n'),
    );

  const villageEmbed = new EmbedBuilder()
    .setColor(COLORS.VILLAGE_WIN)
    .setTitle('Phe Dân (Màu xanh dương) - 14 vai trò')
    .setDescription(formatRoleLines(grouped.village));

  const wolfEmbed = new EmbedBuilder()
    .setColor(COLORS.WOLF_WIN)
    .setTitle('Phe Sói (Màu đỏ) - 4 vai trò')
    .setDescription(formatRoleLines(grouped.werewolf));

  const soloEmbed = new EmbedBuilder()
    .setColor(COLORS.TANNER_WIN)
    .setTitle('Phe thứ 3 (Màu nâu / đỏ rượu)')
    .setDescription(
      [
        `🟤 **Kẻ chán đời** (Tanner · \`-2\`) - ${grouped.solo[0]!.abilityDesc}`,
        `🟣 **Du côn** (Hoodlum · \`0\`) - ${grouped.solo[1]!.abilityDesc}`,
      ].join('\n'),
    )
    .setFooter({ text: 'Mẹo: Bấm nút bên dưới để mở bảng tra cứu tương tác riêng (chỉ bạn thấy).' });

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`ww:help:overview:${guildId}:open`)
      .setLabel('Mở hướng dẫn tương tác')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`ww:help:modes:${guildId}:open`)
      .setLabel('Cách chơi Online / Offline')
      .setStyle(ButtonStyle.Secondary),
  );

  return [
    { embeds: [introEmbed, villageEmbed] },
    { embeds: [wolfEmbed, soloEmbed], components: [row] },
  ];
}
