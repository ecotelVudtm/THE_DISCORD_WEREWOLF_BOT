# Hướng dẫn người chơi Ma Sói GM (Ultimate Werewolf Deluxe)

Bạn có thể xem hướng dẫn này ngay trong Discord bằng lệnh `/help` hoặc mở trực tiếp phòng **`#phương-pháp-chơi`** trong danh mục **`🐺 MA SÓI`**. Gõ `/role` bất cứ lúc nào khi đang chơi để xem lại vai trò, màu phe và kỹ năng của riêng mình.

---

## 1. Điều kiện thắng

- **Phe Dân (🔵 Xanh dương):** Loại hết toàn bộ bầy Sói.
- **Phe Sói (🔴 Đỏ):** Số Sói còn sống **>=** số người phe khác còn sống.
- **Kẻ chán đời (🟤 Nâu):** Thắng ngay lập tức nếu bị giết hoặc treo cổ.
- **Cặp đôi khác phe:** Thắng nếu là đúng 2 người cuối cùng còn sống.
- **Du côn (🟣 Đỏ rượu):** Thắng kèm khi ván đấu kết thúc mà Du côn còn sống và cả 2 mục tiêu bí mật đều đã chết.

Số lượng tối thiểu: **4 người chơi**. Tỷ lệ Sói mặc định: 4-5 (1), 6-8 (2), 9-11 (3), 12-15 (4), 16+ (`floor(số người / 4)`).

---

## 2. Danh sách 20 vai trò (phân màu theo phe)

### Phe Dân - Màu xanh dương (14 vai)

| Vai trò | Tên tiếng Anh | Điểm | Chức năng |
| --- | --- | --- | --- |
| **Dân làng** | Villager | `+1` | Không có kỹ năng đêm; suy luận và bỏ phiếu ban ngày. |
| **Tiên tri** | Seer | `+7` | Mỗi đêm soi 1 người để biết phe Dân hay phe Sói. |
| **Tiên tri tập sự** | Apprentice Seer | `+4` | Khi Tiên tri chết, bạn trở thành Tiên tri mới. |
| **Bảo vệ** | Bodyguard | `+3` | Mỗi đêm bảo vệ 1 người khỏi bị Sói cắn (không trùng 2 đêm liên tiếp). |
| **Phù thủy** | Witch | `+4` | 1 bình cứu nạn nhân của Sói và 1 bình độc hạ 1 người bất kỳ (xuyên Bảo vệ). |
| **Thợ săn** | Hunter | `+3` | Khi bị loại, được bắn kéo theo 1 người khác chết cùng. |
| **Tu sĩ** | Priest | `+3` | Dùng 1 lần cả ván: ban phước giúp 1 người miễn nhiễm cả Sói cắn lẫn bình độc trong đêm. |
| **Nhân bản** | Doppelganger | `-2` | Đêm đầu chọn 1 người khác; khi người đó chết, bạn nhận vai trò của họ. |
| **Người bệnh** | Diseased | `+3` | Nếu bị Sói cắn chết, bầy Sói không thể giết ai vào đêm kế tiếp. |
| **Người phù phép** | Spellcaster | `+1` | Mỗi đêm chọn 1 người bị khóa mic và chat suốt ngày hôm sau. |
| **Thám tử** | P.I. | `+3` | Dùng 1 lần cả ván: kiểm tra cụm 3 người cạnh nhau xem có ít nhất 1 Sói không. |
| **Kẻ phá rối** | Troublemaker | `-3` | Dùng 1 lần cả ván trong đêm: ngày mai làng bỏ phiếu treo cổ 2 người. |
| **Thần tình yêu** | Cupid | `-3` | Đêm đầu ghép đôi 2 người; nếu 1 người chết thì người kia chết theo. |
| **Say rượu** | Drunk | `+4` | 2 đêm đầu là Dân làng; đến đầu đêm 3 nhận vai bí mật dự phòng. |

### Phe Sói - Màu đỏ (4 vai)

| Vai trò | Tên tiếng Anh | Điểm | Chức năng |
| --- | --- | --- | --- |
| **Sói** | Werewolf | `-6` | Hằng đêm thức dậy cùng bầy Sói để chọn 1 nạn nhân. |
| **Nanh sói** | Fang Face | `-5` | Đêm 1 biết mặt bầy Sói; từ đêm 2 ngủ yên cho đến khi là Sói duy nhất còn sống. |
| **Sói tuyết** | Dire Wolf | `-4` | Đi săn cùng bầy Sói; đêm 1 chọn 1 bạn đồng hành (nếu bạn đó chết, bạn chết theo). |
| **Bị nguyền** | Cursed | `-3` | Ban đầu thuộc phe Dân (soi ra Dân); nếu bị Sói cắn sẽ sống và hóa thành Sói. |

### Phe thứ 3 / Độc lập

| Vai trò | Màu lá bài | Điểm | Chức năng |
| --- | --- | --- | --- |
| **Kẻ chán đời** (Tanner) | 🟤 Nâu | `-2` | Thắng ngay nếu bị treo cổ hoặc bị giết. |
| **Du côn** (Hoodlum) | 🟣 Đỏ rượu | `0` | Đêm 1 chọn 2 người khác; thắng kèm nếu hết ván mà bạn sống và cả 2 đã chết. |

---

## 3. Thứ tự hành động ban đêm

- **Đêm đầu tiên (khởi tạo):** `Thần tình yêu -> Nhân bản -> Du côn -> Sói tuyết`
- **Mỗi đêm:** `Sói -> Bảo vệ -> Tu sĩ -> Phù thủy -> Tiên tri -> Thám tử -> Người phù phép -> Kẻ phá rối`

---

## 4. Cách hoạt động của Thread, Phòng hướng dẫn & Voice

- **Chỉ hoạt động gọn trong `🐺 MA SÓI`:** Bot không đụng vào các kênh chat khác của server.
- **Phòng `#phương-pháp-chơi`:** Tự động được tạo và khóa chỉ đọc khi chạy `/game setup`.
- **Thread riêng cho mỗi ván:**
  - Chế độ **Online** tự tạo Thread trong `#sân-làng` (`Ván Ma Sói - HH:mm`).
  - Chế độ **Offline** tự tạo Thread tại kênh gọi `/offline start` (`Ma Sói Offline - HH:mm`).
  - Khi kết thúc hoặc hủy ván, bot tự khóa và lưu trữ (archive) Thread để kênh chính luôn sạch.
- **Tự động gom Voice:** Khi bấm **`[Bắt đầu]`** hoặc **`[Gom vào Voice]`** (`/game gather`), bot tự di chuyển mọi người đã đăng ký đang ở kênh thoại khác về **`Phòng Voice Chính`**.
- **Cô lập người chết & tài khoản không chơi:** Khi ván đấu diễn ra, người chết và người không tham gia bị khóa chat/phản hồi ở `#sảnh-chờ`, `#sân-làng` và không thể vào hoặc nói trong `Phòng Voice Chính`.
- **Chơi ban đêm bằng nút bấm kín:** Phe Sói thảo luận tại `#hang-sói`; các vai đơn bấm **`[Dùng kỹ năng đêm]`** trên Thread để thao tác bằng menu ẩn (chỉ mình người chơi thấy).
- **Cơ chế Nghĩa Địa:** Người chết được tự động chuyển xuống Voice **`Nghĩa Địa`** và mở mic nói chuyện tự do; có thể bấm **`[Nhật ký (Nghĩa Địa)]`** để theo dõi toàn bộ diễn biến.
