import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { COLORS, GLYPHS, type ViewPayload } from './theme.js';

export type HelpTab = 'overview' | 'roles' | 'online' | 'offline';

const HELP_TABS: ReadonlyArray<{ id: HelpTab; label: string }> = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'roles', label: 'Vai trò & Luật' },
  { id: 'online', label: 'Chế độ Online' },
  { id: 'offline', label: 'Chế độ Offline' },
];

export function isHelpTab(value: string): value is HelpTab {
  return value === 'overview' || value === 'roles' || value === 'online' || value === 'offline';
}

function buildEmbedForTab(tab: HelpTab): EmbedBuilder {
  if (tab === 'roles') {
    return new EmbedBuilder()
      .setColor(COLORS.OFFLINE)
      .setTitle('Hướng dẫn · Vai trò & Luật giải quyết đêm')
      .setDescription(
        [
          '**Thứ tự hành động ban đêm:**',
          '`1. Sói -> 2. Bảo vệ -> 3. Phù thủy -> 4. Tiên tri`',
          '',
          '**Bộ vai trò v1 (Classic Core):**',
          `${GLYPHS.ACTIVE} **Dân làng (Phe Dân):** Không có kỹ năng đêm; thảo luận và bỏ phiếu ban ngày.`,
          `${GLYPHS.ACTIVE} **Tiên tri (Phe Dân):** Mỗi đêm soi 1 người để biết thuộc Phe Dân hay Phe Sói.`,
          `${GLYPHS.ACTIVE} **Bảo vệ (Phe Dân):** Che chắn 1 người khỏi bị Sói cắn. Không được bảo vệ cùng 1 người 2 đêm liên tiếp.`,
          `${GLYPHS.ACTIVE} **Phù thủy (Phe Dân):** Có 1 bình cứu (cứu nạn nhân bị Sói cắn) và 1 bình độc (hạ 1 người bất kỳ, xuyên Bảo vệ).`,
          `${GLYPHS.ACTIVE} **Thợ săn (Phe Dân):** Khi bị Sói cắn, trúng độc hoặc bị treo cổ, được quyền bắn kéo theo 1 người khác.`,
          `${GLYPHS.ACTIVE} **Sói (Phe Sói):** Thức dậy cùng đồng đội vào ban đêm để bàn bạc và thống nhất cắn 1 người.`,
        ].join('\n'),
      )
      .addFields({
        name: 'Một số tình huống thường gặp',
        value: [
          `${GLYPHS.SEP} Sói cắn A và Bảo vệ chọn A -> **A sống**.`,
          `${GLYPHS.SEP} Sói cắn A và Phù thủy cứu A -> **A sống** (mất bình cứu).`,
          `${GLYPHS.SEP} Bảo vệ chọn A nhưng Phù thủy ném độc A -> **A chết** (độc xuyên Bảo vệ).`,
          `${GLYPHS.SEP} Cả Bảo vệ lẫn Phù thủy cùng cứu A -> **A sống** (Phù thủy vẫn mất bình cứu nếu đã bấm dùng).`,
          `${GLYPHS.SEP} Tối thiểu **4 người chơi**. Số Sói mặc định: 4-5 (1), 6-8 (2), 9-11 (3), 12-15 (4).`,
        ].join('\n'),
      })
      .setFooter({ text: 'Bấm các nút bên dưới để chuyển mục hướng dẫn.' });
  }

  if (tab === 'online') {
    return new EmbedBuilder()
      .setColor(COLORS.DAY)
      .setTitle('Hướng dẫn · Chế độ Online (/game)')
      .setDescription(
        [
          '**Chuẩn bị trước khi chơi:**',
          '1. Quản trị viên gõ `/game setup` (1 lần duy nhất) để tạo khu vực `🐺 MA SÓI`.',
          '2. Mọi người vào kênh `Phòng Voice Chính` để nói chuyện bằng mic.',
          '3. Chủ phòng gõ `/game create` tại `#sanh-cho`, người chơi bấm `[Tham gia]`.',
          '4. Chủ phòng chỉnh vai đặc biệt (nếu muốn) và bấm `[Bắt đầu]`.',
          '',
          '**Trong mỗi vòng chơi:**',
          `${GLYPHS.ACTIVE} **Nhận vai:** Bot gửi vai bí mật qua tin nhắn riêng (DM) và tự mở phòng chức năng tương ứng.`,
          `${GLYPHS.ACTIVE} **Ban đêm:** Bot tắt mic toàn bộ người sống. Các vai vào \`#hang-soi\`, \`#nha-bao-ve\`, \`#nha-tien-tri\`, \`#nha-phu-thuy\` để chọn mục tiêu. Cả bầy Sói cùng chọn 1 người sẽ khóa mục tiêu ngay.`,
          `${GLYPHS.ACTIVE} **Thảo luận ban ngày (3 phút):** Bot mở mic cho người còn sống. Bấm \`[Sẵn sàng bỏ phiếu]\` nếu muốn qua vòng vote sớm.`,
          `${GLYPHS.ACTIVE} **Đề cử -> Biện hộ -> Phán quyết:** Người bị nghi nhiều nhất có **60 giây biện hộ** (chỉ mở mic riêng người đó). Sau đó cả làng bấm \`🪢 Treo cổ\` hoặc \`🕊️ Tha bổng\`.`,
          `${GLYPHS.ACTIVE} **Nghĩa Địa:** Người đã chết được tự động chuyển xuống Voice \`Nghĩa Địa\` (mở mic nói chuyện tự do) và chỉ đọc (Read-only) ở các kênh khác để tránh lộ thông tin.`,
        ].join('\n'),
      )
      .setFooter({ text: 'Mẹo: Hòa phiếu hoặc đa số bỏ qua sẽ sang thẳng đêm mới.' });
  }

  if (tab === 'offline') {
    return new EmbedBuilder()
      .setColor(COLORS.DAWN)
      .setTitle('Hướng dẫn · Chế độ Offline (/offline)')
      .setDescription(
        [
          'Dành cho nhóm bạn chơi trực tiếp ngoài đời - Quản trò dùng Discord để theo dõi không nhầm lẫn.',
          '',
          '**Dành cho Quản trò:**',
          '1. Gõ `/offline start` để mở bàn chơi công khai và Bảng Quản Trò ẩn (chỉ mình Quản trò thấy).',
          '2. Thêm người chơi bằng menu chọn thành viên Discord hoặc nút `[Nhập tên thủ công]`.',
          '3. Chọn **1 trong 2 cách phát bài**:',
          `   ${GLYPHS.SEP} \`[Bốc bài ngẫu nhiên]\`: Bot tự chia vai cân bằng; người chơi tự bấm \`[Xem vai bí mật]\` trên điện thoại.`,
          `   ${GLYPHS.SEP} \`[Gán vai thủ công]\`: Dùng khi nhóm đã chia bài giấy thật ngoài đời.`,
          '4. Ban đêm làm lần lượt theo Checklist 4 bước (`Sói -> Bảo vệ -> Phù thủy -> Tiên tri`). Với vai đã chết, hãy giả vờ gọi rồi bấm `[Tiếp theo]` để tránh lộ.',
          '5. Bấm `[Tổng kết sáng]` để bot tự tính xung đột và sinh sẵn câu thoại mẫu đọc cho cả nhóm.',
          '6. Ban ngày bấm `[Bật đếm giờ 3 phút]` và ghi nhận người bị treo cổ ngoài đời.',
          '',
          '**Dành cho người chơi:**',
          `${GLYPHS.SEP} Nếu chơi bốc bài qua bot, chỉ cần bấm \`[Xem vai bí mật]\` trên bàn chơi công khai (tin nhắn ẩn, người khác không thấy).`,
          `${GLYPHS.SEP} Lỡ tắt bảng điều khiển? Quản trò bấm \`[Mở Bảng Quản Trò]\` hoặc gõ \`/offline panel\`.`,
        ].join('\n'),
      )
      .setFooter({ text: 'Kết thúc sớm bất cứ lúc nào bằng /offline cancel.' });
  }

  return new EmbedBuilder()
    .setColor(COLORS.LOBBY)
    .setTitle('Hướng dẫn · Ma Sói GM')
    .setDescription(
      [
        'Bot hỗ trợ **2 chế độ chơi** hoàn toàn bằng nút bấm và menu, hạn chế gõ lệnh:',
        '',
        `${GLYPHS.ACTIVE} **Chế độ Online (\`/game\`):** Bot tự quản trò 100% trên Discord (chia vai, phòng riêng, tắt/mở mic Voice, bỏ phiếu 2 vòng, Nghĩa Địa).`,
        `${GLYPHS.ACTIVE} **Chế độ Offline (\`/offline\`):** Trợ lý cho Quản trò ngoài đời (phát bài ngẫu nhiên hoặc nhập bài giấy, checklist đêm, tính xung đột, đếm giờ 3 phút).`,
        '',
        '**Điều kiện thắng:**',
        `${GLYPHS.SEP} **Phe Dân thắng** khi loại hết toàn bộ Sói.`,
        `${GLYPHS.SEP} **Phe Sói thắng** khi số Sói còn sống lớn hơn hoặc bằng số người Phe Dân còn sống.`,
        '',
        '**Lệnh nhanh:**',
        '`/help` - Mở bảng hướng dẫn này',
        '`/game setup` · `/game create` · `/game roles` · `/game status` · `/game cancel`',
        '`/offline start` · `/offline panel` · `/offline cancel`',
      ].join('\n'),
    )
    .setFooter({ text: 'Chọn các nút bên dưới để xem hướng dẫn chi tiết từng phần.' });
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
