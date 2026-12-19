# THE_DISCORD_WEREWOLF_BOT

Discord Bot độc lập chuyên làm **Quản trò Ma Sói** với 2 chế độ hoạt động, viết bằng **TypeScript + Node.js 22 + discord.js v14**.

## 1. Tính năng nổi bật

- **Chế độ Offline (`/offline`) — Trợ lý Quản trò trực tiếp**
  - Hỗ trợ **Bốc bài ngẫu nhiên qua bot** (người chơi tự bấm nút xem vai bí mật trên điện thoại) hoặc **Gán vai thủ công** cho bộ bài giấy ngoài đời.
  - Checklist ban đêm theo đúng thứ tự (`Sói → Bảo vệ → Phù thủy → Tiên tri`), có nút quay lại, tự chặn Bảo vệ chọn trùng 2 đêm liên tiếp và trả kết quả soi + gợi ý ra hiệu ngay cho Quản trò.
  - Tự động giải quyết xung đột kỹ năng, sinh câu thoại mẫu đọc vào buổi sáng, hỗ trợ lượt bắn Thợ săn và đồng hồ đếm ngược 3 phút thảo luận.
- **Chế độ Online (`/game`) — Quản trò tự động 100% trên Discord**
  - Dùng **1 Category cố định (`🐺 MA SÓI`)** và chỉ cập nhật Permission Overwrites để tránh giới hạn API tạo/xóa kênh của Discord.
  - Tự động tắt/mở mic Voice theo từng pha (Ban đêm tắt toàn bộ, Ban ngày mở người sống, Biện hộ 60s chỉ mở riêng người bị đề cử).
  - Bỏ phiếu 2 vòng (**Đề cử → Biện hộ 60 giây → Phán quyết `🪢 Treo cổ` / `🕊️ Tha bổng`**).
  - Cơ chế **Nghĩa Địa**: tự chuyển người đã chết sang Voice `Nghĩa Địa` (mở mic nói chuyện tự do) và đặt quyền **chỉ đọc (Read-only)** trên các kênh khác để chống lộ thông tin.

## 2. Bộ vai trò (v1 — Classic Core)

| Phe | Vai trò | Chức năng |
| --- | --- | --- |
| Phe Dân | Dân làng | Không có kỹ năng đêm; thảo luận và bỏ phiếu ban ngày. |
| Phe Dân | Tiên tri | Mỗi đêm soi 1 người để biết phe Dân hay phe Sói. |
| Phe Dân | Bảo vệ | Mỗi đêm bảo vệ 1 người khỏi bị Sói cắn (không trùng 2 đêm liên tiếp). |
| Phe Dân | Phù thủy | 1 bình cứu nạn nhân của Sói và 1 bình độc (xuyên Bảo vệ). |
| Phe Dân | Thợ săn | Khi bị loại, được quyền kéo theo 1 người chơi khác chết cùng. |
| Phe Sói | Sói | Thức dậy cùng đồng đội vào ban đêm để bàn bạc và thống nhất cắn 1 người. |

Hệ thống vai được thiết kế dạng module trong [`src/engine/roles.ts`](src/engine/roles.ts) để dễ dàng mở rộng thêm Cupid, Bán sói, Sói trắng, Thổi sáo ở v2.

## 3. Cài đặt & Khởi chạy

### Yêu cầu
- Node.js >= 22
- Ứng dụng & Bot Token tạo trên [Discord Developer Portal](https://discord.com/developers/applications)
- Bật **Server Members Intent** trong mục *Bot → Privileged Gateway Intents*
- Cấp quyền khi mời Bot vào server: `Manage Channels`, `Manage Roles`, `Mute Members`, `Move Members`, `View Channels`, `Send Messages`, `Embed Links`, `Read Message History`, `Manage Messages`

### Các bước chạy

```bash
npm install
cp .env.example .env
# Điền DISCORD_TOKEN, CLIENT_ID (và tùy chọn DEV_GUILD_ID để đăng ký lệnh tức thì)
npm run deploy
npm run build
npm start
```

### Lệnh phát triển & kiểm thử

```bash
npm run dev        # Chạy dev với tsx watch
npm run typecheck  # Kiểm tra kiểu TypeScript strict
npm test           # Chạy bộ unit test (node:test)
```

## 4. Danh sách lệnh Slash

- `/offline start` — Mở bàn chơi công khai và Bảng điều khiển ẩn cho Quản trò.
- `/offline panel` — Mở lại Bảng điều khiển Quản trò.
- `/offline cancel` — Kết thúc phiên Trợ lý Offline.
- `/game setup` — Khởi tạo hoặc kiểm tra khu vực kênh `🐺 MA SÓI`.
- `/game create` — Tạo sảnh chờ ván Ma Sói Online mới.
- `/game start` — Bắt đầu ván đấu.
- `/game status` — Xem trạng thái ván đấu đang chạy.
- `/game roles` — Xem danh sách và kỹ năng các vai trò.
- `/game cancel` — Hủy ván đấu và đặt lại quyền kênh.

## 5. Cấu trúc thư mục

```text
src/
├── config.ts
├── deploy-commands.ts
├── index.ts
├── commands/         # Định nghĩa Slash Commands (/game, /offline)
├── engine/           # State Machine & Rule Engine thuần TypeScript (không phụ thuộc discord.js)
├── ui/               # Hệ thống màu sắc, Embed, Buttons, Select Menus, Modals
└── discord/          # Quản lý kênh, Voice, Session mutex và Controllers
tests/                # Unit tests cho balancer, resolver, gameEngine, offlineEngine
```

## 6. Giấy phép

Dự án được phát hành theo giấy phép **MIT License**. Bạn hoàn toàn tự do sao chép, chỉnh sửa, phân phối và sử dụng lại mã nguồn, với điều kiện **bắt buộc giữ nguyên thông báo bản quyền / ghi nguồn tác giả** (`Đặng Thái Minh Vũ - @ecotelVudtm`) theo nội dung trong tệp [LICENSE](LICENSE).
