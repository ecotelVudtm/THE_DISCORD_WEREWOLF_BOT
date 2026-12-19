<p align="center">
  <img src="assets/banner.png" alt="Ma Sói GM Banner" width="100%" />
</p>

<p align="center">
  <img src="assets/bot-icon.png" alt="Ma Sói GM Logo" width="88" />
</p>

<h1 align="center">Ma Sói GM · Discord Werewolf Bot</h1>

<p align="center">
  Bot Quản trò Ma Sói độc lập bằng tiếng Việt - hỗ trợ cả <strong>Trợ lý Offline</strong> ngoài đời lẫn <strong>Quản trò Online tự động</strong> trên Discord.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-22%2B-1E2235?style=flat-square&labelColor=1E2235&color=D49B54" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-1E2235?style=flat-square&labelColor=1E2235&color=4C6B8A" alt="TypeScript 5.7" />
  <img src="https://img.shields.io/badge/discord.js-v14-1E2235?style=flat-square&labelColor=1E2235&color=524A7A" alt="discord.js v14" />
  <img src="https://img.shields.io/badge/License-MIT-1E2235?style=flat-square&labelColor=1E2235&color=3E8E68" alt="License MIT" />
</p>

---

> Xem hướng dẫn đầy đủ cho người mới và Quản trò tại [docs/HUONG_DAN_NGUOI_CHOI.md](docs/HUONG_DAN_NGUOI_CHOI.md) hoặc gõ `/help` trực tiếp trong Discord.

## 1. Hai chế độ hoạt động

- **Chế độ Offline (`/offline`) - Trợ lý Quản trò trực tiếp**
  - Hỗ trợ **Bốc bài ngẫu nhiên qua bot** (mỗi người tự bấm `[Xem vai bí mật]` trên điện thoại) hoặc **Gán vai thủ công** cho bộ bài giấy thật ngoài đời.
  - Checklist ban đêm chống nhầm lẫn theo đúng thứ tự (`Sói → Bảo vệ → Phù thủy → Tiên tri`), có nút quay lại, tự chặn Bảo vệ chọn trùng 2 đêm liên tiếp và trả ngay kết quả soi + gợi ý ra hiệu cho Quản trò.
  - Tự động giải quyết xung đột kỹ năng đêm, sinh câu thoại mẫu buổi sáng, hỗ trợ lượt bắn Thợ săn và đồng hồ đếm ngược 3 phút thảo luận.

- **Chế độ Online (`/game`) - Quản trò tự động 100% trên Discord**
  - Tương tác hoàn toàn qua Slash Commands, Buttons, Select Menus, Modals và tin nhắn ẩn (Ephemeral) để tránh gõ sai cú pháp hoặc lộ vai.
  - Tự động tắt/mở mic Voice theo từng pha (Ban đêm tắt toàn bộ, Ban ngày mở người sống, Biện hộ 60 giây chỉ mở riêng người bị đề cử).
  - Bỏ phiếu 2 vòng (**Đề cử → Biện hộ 60 giây → Phán quyết `🪢 Treo cổ` / `🕊️ Tha bổng`**).
  - Cơ chế **Nghĩa Địa**: tự chuyển người chết sang Voice `Nghĩa Địa` (mở mic nói chuyện tự do) và đặt quyền **chỉ đọc (Read-only)** trên các kênh khác để chống spoil thông tin.

---

## 2. Bộ vai trò (v1 - Classic Core)

| Phe | Vai trò | Chức năng |
| --- | --- | --- |
| Phe Dân | **Dân làng** | Không có kỹ năng đêm; tham gia thảo luận và bỏ phiếu ban ngày. |
| Phe Dân | **Tiên tri** | Mỗi đêm soi 1 người để biết thuộc phe Dân hay phe Sói. |
| Phe Dân | **Bảo vệ** | Mỗi đêm bảo vệ 1 người khỏi bị Sói cắn (không trùng 2 đêm liên tiếp). |
| Phe Dân | **Phù thủy** | Sở hữu 1 bình cứu nạn nhân của Sói và 1 bình độc (xuyên Bảo vệ). |
| Phe Dân | **Thợ săn** | Khi bị loại khỏi ván đấu, được quyền kéo theo 1 người chơi khác chết cùng. |
| Phe Sói | **Sói** | Thức dậy cùng đồng đội vào ban đêm để bàn bạc và thống nhất cắn 1 người. |

Hệ thống vai được thiết kế dạng module trong [src/engine/roles.ts](src/engine/roles.ts) để dễ dàng bổ sung Cupid, Bán sói, Sói trắng, Thổi sáo ở phiên bản v2.

---

## 3. Cơ cấu kênh cố định & Luồng ván đấu

Bot sử dụng **1 Category cố định (`🐺 MA SÓI`)** và chỉ thay đổi `Permission Overwrites` thay vì tạo/xóa kênh mỗi ván, giúp tránh giới hạn API (Rate Limit 429) của Discord:

| Kênh | Loại | Quyền hạn & vai trò |
| --- | --- | --- |
| `#sanh-cho` | Text | Tạo sảnh `/game create`, hiển thị người chơi, nút `[Tham gia]` và `[Bắt đầu]`. |
| `#san-lang` | Text | Thông báo ngày/đêm, đếm giờ, bỏ phiếu công khai; khóa chat ban đêm, người chết chỉ đọc. |
| `#hang-soi` | Text | Phòng riêng phe Sói bàn bạc và thống nhất nạn nhân. |
| `#nha-tien-tri` · `#nha-bao-ve` · `#nha-phu-thuy` | Text | Phòng thao tác bí mật ban đêm của từng vai đặc biệt. |
| `Phòng Voice Chính` | Voice | Voice thảo luận chung; bot tự động Server Mute / Unmute theo từng pha. |
| `#nghia-dia` · `Nghĩa Địa` | Text + Voice | Khu vực riêng cho người đã chết trao đổi tự do. |

```mermaid
flowchart LR
    A["Sảnh chờ<br/>#sanh-cho"] --> B["Chia vai & Cấp quyền"]
    B --> C["Ban đêm<br/>Mute Voice"]
    C --> D["Giải quyết kỹ năng"]
    D --> E["Ban ngày<br/>Unmute · 3 phút"]
    E --> F["Đề cử"]
    F --> G["Biện hộ<br/>60 giây"]
    G --> H["Phán quyết<br/>Treo cổ / Tha bổng"]
    H --> I["Nghĩa Địa"]
    I --> C
```

---

## 4. Cài đặt & Khởi chạy

### Yêu cầu
- Node.js `>= 22`
- Ứng dụng & Bot Token tạo tại [Discord Developer Portal](https://discord.com/developers/applications)
- Bật **Server Members Intent** trong mục **Bot → Privileged Gateway Intents**
- Cấp quyền khi mời Bot qua **OAuth2 → URL Generator** (scopes: `bot`, `applications.commands`):
  - `Manage Channels`, `Manage Roles`, `Mute Members`, `Move Members`
  - `View Channels`, `Send Messages`, `Embed Links`, `Read Message History`, `Manage Messages`

### Cấu hình `.env`

```env
DISCORD_TOKEN=your_bot_token_here
CLIENT_ID=your_application_client_id_here
DEV_GUILD_ID=
```

> `DEV_GUILD_ID` là tùy chọn: điền ID máy chủ test để lệnh `/` hiển thị ngay lập tức; để trống để đăng ký toàn cầu (Global).

### Chạy bot

```bash
npm install
cp .env.example .env
# Điền DISCORD_TOKEN, CLIENT_ID (và tùy chọn DEV_GUILD_ID)
npm run deploy
npm run build
npm start
```

### Phát triển & kiểm thử

```bash
npm run dev        # Chạy dev với tsx watch
npm run typecheck  # Kiểm tra kiểu TypeScript strict
npm test           # Chạy bộ unit test (node:test)
```

---

## 5. Danh sách lệnh Slash

| Lệnh | Mô tả |
| --- | --- |
| `/help` | Mở bảng hướng dẫn tương tác (Tổng quan, Vai trò & Luật, Online, Offline). |
| `/offline start` | Mở bàn chơi công khai và Bảng điều khiển ẩn cho Quản trò. |
| `/offline panel` | Mở lại Bảng điều khiển Quản trò. |
| `/offline cancel` | Kết thúc phiên Trợ lý Offline hiện tại. |
| `/game setup` | Khởi tạo hoặc kiểm tra khu vực kênh `🐺 MA SÓI`. |
| `/game create` | Tạo sảnh chờ ván Ma Sói Online mới. |
| `/game start` | Bắt đầu ván đấu trong sảnh chờ hiện tại. |
| `/game status` | Xem trạng thái ván đấu đang chạy. |
| `/game roles` | Xem danh sách và kỹ năng các vai trò. |
| `/game cancel` | Hủy ván đấu và đặt lại quyền các kênh. |

---

## 6. Cấu trúc dự án

```text
assets/               # Biểu tượng (bot-icon.png) và biểu ngữ (banner.png)
docs/                 # Sổ tay hướng dẫn người chơi chi tiết
src/
├── config.ts         # Nạp biến môi trường và cấu hình thời gian từng pha
├── deploy-commands.ts
├── index.ts          # Khởi tạo client và bắt sự kiện Discord
├── commands/         # Định nghĩa Slash Commands (/game, /offline)
├── engine/           # State Machine & Rule Engine thuần TypeScript
├── ui/               # Bảng màu chạng vạng, Embed, Buttons, Select Menus, Modals
└── discord/          # Quản lý kênh cố định, Voice, mutex và Controllers
tests/                # Unit tests (balancer, resolver, gameEngine, offlineEngine)
```

---

## 7. Giấy phép

Dự án được phát hành theo giấy phép **MIT License**. Bạn hoàn toàn tự do sao chép, chỉnh sửa, phân phối và sử dụng lại mã nguồn (kể cả thương mại), với điều kiện **bắt buộc giữ nguyên thông báo bản quyền / ghi nguồn tác giả** (`Đặng Thái Minh Vũ · @ecotelVudtm`) theo nội dung trong tệp [LICENSE](LICENSE).
