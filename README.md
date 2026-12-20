<p align="center">
  <img src="assets/banner.png" alt="Ma Sói GM Banner" width="100%" />
</p>

<p align="center">
  <img src="assets/bot-icon.png" alt="Ma Sói GM Logo" width="88" />
</p>

<h1 align="center">Ma Sói GM · Discord Werewolf Bot</h1>

<p align="center">
  Bot Quản trò Ma Sói độc lập bằng tiếng Việt theo bộ <strong>Ultimate Werewolf Deluxe (20 vai trò phân màu theo phe)</strong> - hỗ trợ cả <strong>Trợ lý Offline</strong> lẫn <strong>Quản trò Online tự động</strong>.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-22%2B-1E2235?style=flat-square&labelColor=1E2235&color=D49B54" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-1E2235?style=flat-square&labelColor=1E2235&color=3B74B5" alt="TypeScript 5.7" />
  <img src="https://img.shields.io/badge/discord.js-v14-1E2235?style=flat-square&labelColor=1E2235&color=524A7A" alt="discord.js v14" />
  <img src="https://img.shields.io/badge/License-MIT-1E2235?style=flat-square&labelColor=1E2235&color=9E2A2B" alt="License MIT" />
</p>

> Xem sổ tay đầy đủ cho người chơi và Quản trò tại [docs/HUONG_DAN_NGUOI_CHOI.md](docs/HUONG_DAN_NGUOI_CHOI.md), gõ `/help` hoặc mở kênh `#phương-pháp-chơi` trực tiếp trong Discord.

---

## 1. Tính năng chính

- **20 vai trò Ultimate Werewolf Deluxe phân màu theo phe** kèm **Điểm cân bằng** tự động và 3 bộ bài chọn nhanh (**Cơ bản / Mở rộng / Hỗn loạn**).
- **Danh mục cố định `🐺 MA SÓI` + Phòng `#phương-pháp-chơi`** (chỉ đọc, tự động hiển thị luật chơi và bảng 20 vai trò cho người mới).
- **Thread riêng cho từng ván đấu**: Online tạo Thread trong `#sân-làng`, Offline tạo Thread tại kênh gọi lệnh; hết ván tự khóa và lưu trữ (archive) để kênh chính luôn gọn gàng.
- **Tự động gom người chơi vào Voice**: khi bắt đầu ván hoặc bấm **`[Gom vào Voice]`** (`/game gather`), bot tự kéo mọi người đã đăng ký từ kênh thoại khác về `Phòng Voice Chính`.
- **Cô lập chặt người chết & người không chơi**: trong lúc ván đấu đang diễn ra, cả `#sảnh-chờ`, `#sân-làng` lẫn `Phòng Voice Chính` đều khóa chat/mic đối với người đã chết và tài khoản không tham gia.
- **Tra cứu vai trò bất cứ lúc nào**: gõ **`/role`** hoặc bấm **`[Xem vai bí mật]`** để xem màu phe, kỹ năng, bình thuốc/lượt còn lại và cảnh báo trạng thái của riêng bạn.
- **Thao tác kín bằng Ephemeral Menu**: phe Sói bàn bạc tại `#hang-sói`; toàn bộ vai chức năng đơn bấm **`[Dùng kỹ năng đêm]`** ngay trên Thread ván đấu.
- **Bỏ phiếu 2 vòng & Nghĩa Địa**: Đề cử -> Biện hộ 60 giây (mở mic riêng) -> Phán quyết `🪢 Treo cổ` / `🕊️ Tha bổng`; người chết chuyển sang Voice `Nghĩa Địa` và xem nhật ký riêng.

---

## 2. Bộ vai trò (20 vai - phân màu theo phe)

| Màu & Phe | Vai trò | Điểm |
| --- | --- | --- |
| 🔵 **Phe Dân (Xanh dương)** | Dân làng (`+1`), Tiên tri (`+7`), Tiên tri tập sự (`+4`), Bảo vệ (`+3`), Phù thủy (`+4`), Thợ săn (`+3`), Tu sĩ (`+3`), Nhân bản (`-2`), Người bệnh (`+3`), Người phù phép (`+1`), Thám tử (`+3`), Kẻ phá rối (`-3`), Thần tình yêu (`-3`), Say rượu (`+4`) | Tổng dương = lợi Dân |
| 🔴 **Phe Sói (Đỏ)** | Sói (`-6`), Nanh sói (`-5`), Sói tuyết (`-4`), Bị nguyền (`-3`) | Tổng âm = lợi Sói |
| 🟤 **Phe thứ 3 (Nâu)** | Kẻ chán đời / Tanner (`-2`) - thắng ngay khi bị giết | Độc lập |
| 🟣 **Phe thứ 3 (Đỏ rượu)** | Du côn / Hoodlum (`0`) - thắng kèm khi còn sống và 2 mục tiêu đã chết | Độc lập |

Xem chi tiết kỹ năng từng vai trong [docs/HUONG_DAN_NGUOI_CHOI.md](docs/HUONG_DAN_NGUOI_CHOI.md).

---

## 3. Cơ cấu kênh cố định (`🐺 MA SÓI`)

| Kênh | Loại | Chức năng |
| --- | --- | --- |
| `#phương-pháp-chơi` | Text (Read-only) | Sổ tay luật chơi và danh sách 20 vai trò phân màu cố định. |
| `#sảnh-chờ` | Text | Tạo phòng `/game create`, chọn bộ bài, bật/tắt vai, gom Voice (khóa chat khi đang chơi). |
| `#sân-làng` | Text | Nơi chứa **Thread riêng** của từng ván đấu (khóa người chết / người ngoài). |
| `#hang-sói` | Text | Phòng riêng của phe Sói vào ban đêm (chỉ Sói sống được nhắn). |
| `#nghĩa-địa` | Text | Chat tự do cho người đã chết. |
| `Phòng Voice Chính` | Voice | Voice chung; bot tự kéo người đã đăng ký vào, khóa người chết và người không chơi. |
| `Nghĩa Địa` | Voice | Voice riêng cho người đã chết nói chuyện tự do. |

---

## 4. Cài đặt & Khởi chạy

### Yêu cầu
- Node.js `>= 22`
- Bật **Server Members Intent** (*Ý định thành viên máy chủ*) trong **Bot -> Privileged Gateway Intents**.
- Quyền khi mời bot (`scopes`: `bot`, `applications.commands`):
  - Chung: `Quản Lý Vai Trò`, `Quản Lý Kênh`, `Xem Các Kênh`
  - Văn bản: `Gửi Tin Nhắn`, `Quản Lý Tin Nhắn`, `Nhúng Liên Kết`, `Xem Lịch Sử Tin Nhắn`, `Tạo Chủ Đề Công Khai`, `Gửi Tin Nhắn Trong Chủ Đề`, `Quản Lý Chủ Đề`
  - Giọng nói: `Kết Nối`, `Nói`, `Tắt Tiếng Thành Viên`, `Di Chuyển Thành Viên`

### Chạy bot

```bash
npm install
cp .env.example .env
# Điền DISCORD_TOKEN, CLIENT_ID (và tùy chọn DEV_GUILD_ID để đăng ký lệnh tức thì)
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
| `/help` | Mở hướng dẫn tương tác (Tổng quan, Phe Dân, Sói & Phe thứ 3, Online & Offline). |
| `/role` | Xem vai trò, màu phe, kỹ năng và trạng thái hiện tại của riêng bạn. |
| `/game setup` | Tạo danh mục `🐺 MA SÓI`, tự đổi tên kênh có dấu tiếng Việt và điền `#phương-pháp-chơi`. |
| `/game create` | Tạo sảnh chờ ván Online mới tại `#sảnh-chờ`. |
| `/game start` | Bắt đầu ván đấu, gom Voice và tạo Thread riêng. |
| `/game gather` | Kéo toàn bộ người đã đăng ký từ kênh thoại khác vào `Phòng Voice Chính`. |
| `/game status` | Xem trạng thái ván đấu đang chạy. |
| `/game roles` | Xem nhanh danh sách 20 vai trò theo màu phe. |
| `/game cancel` | Hủy ván đấu, đóng Thread và đặt lại quyền kênh. |
| `/offline start` | Mở Thread riêng và Bảng điều khiển Quản trò Offline. |
| `/offline panel` | Mở lại Bảng điều khiển Quản trò. |
| `/offline cancel` | Kết thúc phiên Trợ lý Offline và lưu trữ Thread. |

---

## 6. Cấu trúc dự án

```text
assets/               # Biểu tượng (bot-icon.png) và biểu ngữ (banner.png)
docs/                 # Sổ tay hướng dẫn người chơi chi tiết
src/
├── config.ts         # Nạp biến môi trường và thời gian từng pha
├── deploy-commands.ts
├── index.ts          # Khởi tạo client và bắt sự kiện Discord
├── commands/         # Slash Commands (/game, /offline, /help)
├── engine/           # State Machine & Rule Engine 20 vai (thuần TypeScript)
├── ui/               # Màu phe, Embed, Buttons, Select Menus, Modals
└── discord/          # Quản lý danh mục, Thread, Voice gather và Controllers
tests/                # Unit tests cho balancer, resolver, gameEngine, offlineEngine
```

---

## 7. Giấy phép

Dự án được phát hành theo giấy phép **MIT License**. Bạn tự do sao chép, chỉnh sửa, phân phối và sử dụng lại mã nguồn (kể cả thương mại), với điều kiện **bắt buộc giữ nguyên thông báo bản quyền / ghi nguồn tác giả** (`Đặng Thái Minh Vũ · @ecotelVudtm`) theo nội dung trong tệp [LICENSE](LICENSE).
