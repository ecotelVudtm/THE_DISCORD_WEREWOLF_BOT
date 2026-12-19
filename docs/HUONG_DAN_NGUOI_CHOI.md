# Hướng dẫn người chơi Ma Sói GM

Tài liệu này dành cho cả **người mới chơi** lẫn **Quản trò**. Bạn cũng có thể mở hướng dẫn tương tác ngay trong Discord bằng lệnh `/help` hoặc bấm nút **`Hướng dẫn`** trên bàn chơi.

---

## 1. Mục tiêu & Điều kiện thắng

Người chơi được chia bí mật vào 2 phe:
- **Phe Dân** thắng khi loại bỏ hết toàn bộ **Sói**.
- **Phe Sói** thắng khi số Sói còn sống **lớn hơn hoặc bằng** số người Phe Dân còn sống.

Số lượng tối thiểu: **4 người chơi**. Tỷ lệ Sói tự động cân bằng:
- 4-5 người: **1 Sói**
- 6-8 người: **2 Sói**
- 9-11 người: **3 Sói**
- 12-15 người: **4 Sói**
- 16+ người: `floor(số người / 4)` Sói

---

## 2. Bộ vai trò (v1 - Classic Core)

| Phe | Vai trò | Kỹ năng | Lưu ý quan trọng |
| --- | --- | --- | --- |
| Phe Dân | **Dân làng** | Không có kỹ năng đêm. | Tập trung lắng nghe, suy luận và bỏ phiếu ban ngày. |
| Phe Dân | **Tiên tri** | Mỗi đêm soi 1 người để biết phe Dân hay phe Sói. | Không được tự soi chính mình. |
| Phe Dân | **Bảo vệ** | Mỗi đêm bảo vệ 1 người khỏi bị Sói cắn. | Không được bảo vệ cùng 1 người 2 đêm liên tiếp. |
| Phe Dân | **Phù thủy** | 1 bình cứu + 1 bình độc dùng cho cả ván. | Bình độc xuyên Bảo vệ; hết bình sẽ mất quyền dùng. |
| Phe Dân | **Thợ săn** | Khi bị loại, được kéo theo 1 người chết cùng. | Có hiệu lực cả khi bị Sói cắn, trúng độc hoặc bị treo cổ. |
| Phe Sói | **Sói** | Thức dậy cùng đồng đội để thống nhất cắn 1 người. | Không thể cắn đồng đội phe Sói. |

---

## 3. Thứ tự đêm & Xử lý xung đột

Thứ tự gọi chuẩn: **`1. Sói -> 2. Bảo vệ -> 3. Phù thủy -> 4. Tiên tri`**

Ví dụ các tình huống chồng chéo:
- **Sói cắn A + Bảo vệ chọn A**: A **sống**.
- **Sói cắn A + Phù thủy dùng bình cứu**: A **sống**, Phù thủy mất bình cứu.
- **Sói cắn A + Bảo vệ chọn A + Phù thủy dùng bình cứu**: A **sống**, Phù thủy vẫn mất bình cứu vì đã sử dụng.
- **Bảo vệ chọn A + Phù thủy ném bình độc vào A**: A **chết** (bình độc xuyên Bảo vệ).
- **Sói cắn A + Phù thủy ném độc vào A**: A **chết** (hệ thống chỉ ghi nhận 1 cái chết, không trùng lặp).
- **Thợ săn bị loại vào ban đêm hoặc ban ngày**: Bot mở lượt bắn cuối cho Thợ săn trước khi kiểm tra phe thắng.

---

## 4. Cách chơi Chế độ Online (`/game`)

### Chuẩn bị
1. Quản trị viên gõ `/game setup` (chỉ cần 1 lần) để bot tạo khu vực `🐺 MA SÓI`.
2. Mọi người tham gia kênh thoại **`Phòng Voice Chính`**.
3. Chủ phòng gõ `/game create` ở `#sanh-cho`.
4. Người chơi bấm **`[Tham gia]`**. Chủ phòng có thể bật/tắt vai đặc biệt (Tiên tri, Bảo vệ, Phù thủy, Thợ săn) hoặc chế độ lộ vai khi chết.
5. Chủ phòng bấm **`[Bắt đầu]`**.

### Các pha trong ván đấu
- **Nhận vai bí mật:** Bot gửi DM vai trò cho từng người và cấp quyền vào phòng riêng (`#hang-soi`, `#nha-bao-ve`, `#nha-tien-tri`, `#nha-phu-thuy`). Nếu bạn khóa DM, hãy xem trực tiếp trong phòng chức năng của mình.
- **Ban đêm:** Bot tự **Server Mute** toàn bộ người sống trong Voice chính và khóa chat `#san-lang`. Các vai có kỹ năng chọn mục tiêu trong phòng riêng. Ở `#hang-soi`, khi tất cả Sói còn sống chọn cùng 1 người thì mục tiêu khóa ngay; nếu hết giờ mà bất đồng, mục tiêu nhiều phiếu nhất sẽ được chọn.
- **Bình minh & Thảo luận ban ngày (3 phút):** Bot thông báo kết quả đêm qua, mở mic cho người còn sống và mở chat `#san-lang`. Bấm **`[Sẵn sàng bỏ phiếu]`** nếu đa số muốn chuyển sang vote sớm.
- **Bỏ phiếu 2 vòng:**
  1. **Đề cử:** Mỗi người sống chọn 1 nghi phạm (hoặc `Bỏ qua`). Hòa phiếu hoặc đa số bỏ qua sẽ sang thẳng đêm mới.
  2. **Biện hộ (60 giây):** Chỉ **người bị đề cử** được mở mic và quyền chat; những người khác bị tắt mic để lắng nghe.
  3. **Phán quyết:** Cả làng (trừ người bị xét xử) bấm **`🪢 Treo cổ`** hoặc **`🕊️ Tha bổng`**. Nếu số phiếu `Treo cổ` nhiều hơn `Tha bổng`, người đó bị loại.
- **Cơ chế Nghĩa Địa:** Người chết được bot tự động chuyển sang Voice **`Nghĩa Địa`** (mở mic nói chuyện tự do với những người chết khác) và chỉ có quyền **đọc (Read-only)** trên các kênh khác để chống spoil thông tin.

---

## 5. Cách chơi Chế độ Offline (`/offline`)

Dành cho nhóm bạn ngồi chơi trực tiếp ngoài đời nhưng muốn tránh quên vai, nhầm luật hoặc nhầm thứ tự đêm.

### Dành cho Quản trò
1. Gõ `/offline start` ở một kênh văn bản để mở **bàn chơi công khai** (không lộ vai) và **Bảng Quản Trò ẩn** (chỉ mình bạn thấy).
2. Thêm người chơi bằng menu chọn thành viên Discord hoặc nút **`[Nhập tên thủ công]`** (mỗi dòng 1 tên).
3. Chọn cách phát bài:
   - **`[Bốc bài ngẫu nhiên]`**: Bot tự cân bằng và chia vai. Từng người tự bấm **`[Xem vai bí mật]`** trên điện thoại.
   - **`[Gán vai thủ công]`**: Dùng khi cả nhóm đã chia bài giấy thật ngoài đời.
4. Vào ban đêm, đi theo Checklist 4 bước (`Sói -> Bảo vệ -> Phù thủy -> Tiên tri`).
   - Nút **`[Quay lại]`** giúp sửa nhanh nếu lỡ bấm nhầm.
   - Với vai đã chết hoặc không có trong ván, hãy giả vờ gọi như bình thường rồi bấm **`[Tiếp theo]`** để tránh lộ.
   - Ở bước **Tiên tri**, bot trả ngay kết quả và gợi ý ra hiệu (`gật đầu` / `lắc đầu`).
5. Bấm **`[Tổng kết sáng]`** để xem chi tiết nội bộ và đọc nguyên văn **câu thoại mẫu** bot tạo sẵn.
6. Vào ban ngày, bấm **`[Bật đếm giờ 3 phút]`** và dùng menu **`Ghi nhận người bị treo cổ ngoài đời`** (hoặc **`[Không treo cổ · Sang đêm tiếp]`**).

### Dành cho người chơi Offline
- Khi chơi bốc bài qua bot, bấm nút **`[Xem vai bí mật]`** trên bàn chơi công khai (tin nhắn ẩn, chỉ bạn thấy).
- Khi Quản trò lỡ tắt bảng điều khiển, bấm **`[Mở Bảng Quản Trò]`** hoặc gõ `/offline panel`.

---

## 6. Câu hỏi thường gặp (FAQ)

- **Bot có tạo/xóa kênh liên tục mỗi ván không?**
  Không. Bot dùng cố định 1 Category `🐺 MA SÓI` và chỉ đổi quyền truy cập (`Permission Overwrites`), tránh bị Discord giới hạn tốc độ API.
- **Lỡ tắt DM thì có chơi Online được không?**
  Có. Bot vẫn mở phòng riêng theo vai cho bạn thao tác bình thường (chỉ Dân làng và Thợ săn nhận vai qua DM).
- **Lệnh `/help` chưa hiện trên Discord sau khi cập nhật?**
  Chạy `npm run deploy` một lần để đồng bộ lại danh sách lệnh Slash với Discord.
- **Có thể kết thúc sớm ván bị kẹt không?**
  Có. Dùng `/game cancel` (chế độ Online) hoặc `/offline cancel` (chế độ Offline).
