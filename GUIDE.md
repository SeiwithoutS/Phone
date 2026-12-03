# Guide – Tính năng của Phone

Thiết lập **API Connections**, mở **Edit** để tạo hoặc nhập nhân vật, rồi vào **Chat (QQ)**. Bấm **Send message** để gửi nội dung và yêu cầu nhân vật trả lời.

## Trò chuyện

| Tính năng | Công dụng |
| --- | --- |
| **Edit** | Tạo hoặc nhập nhân vật từ PNG, JSON, CHARX. Chỉnh lời chào, hồ sơ và ảnh đại diện. **Delete character** xóa nhân vật, lịch sử chat riêng, các nhánh và dữ liệu riêng của nhân vật. |
| **Chat (QQ)** | Trò chuyện riêng hoặc nhóm. Tìm lịch sử, trích dẫn, lưu, sửa, xóa, nhập và xuất hội thoại. Tạo phiên mới hoặc tách nhánh từ một tin nhắn. |
| **Generate Reply, Regen và Swipe** | Tạo phản hồi, tạo lại lượt vừa trả lời hoặc chuyển giữa các phiên bản của lượt AI. Trong lúc chờ, bấm **Stop reply** tại nút Generate Reply để hủy yêu cầu. Tin đã gửi và các bong bóng đã hiện vẫn nằm trong lịch sử. Có thể quay về danh sách chat khi đang Regen. |
| **Persona và NPC** | Persona đổi vai, tên, ảnh và thông tin của bạn trong chat. NPC thêm nhân vật phụ cho nhóm và hoạt động mô phỏng. |
| **Chat Settings** | Chỉnh ngoại hình, avatar, múi giờ, tính năng của từng chat, bộ nhớ dài hạn và liên kết các bộ prompt. **Diary** lưu nhật ký của nhân vật trong chat riêng. |
| **Thanh công cụ +** | Gửi ảnh, mô tả ảnh, thoại, vị trí, bình chọn, lì xì, chuyển tiền, quà và yêu cầu thanh toán. Có nút gọi video, gọi nhóm, Nudge, Plot, thông báo nhóm và danh sách việc cần làm. |
| **Listen Together** | Nghe nhạc trong chat từ file, URL hoặc kết quả tìm bài. |
| **Read together** | Gửi tên sách, tác giả, mô tả và đoạn trích vào chat. Có thể chọn đoạn ngẫu nhiên, bôi đen đoạn mới hoặc chọn từ danh sách highlight. |
| **Screenshot** | Chọn các tin nhắn để tải ảnh PNG dài bằng **Long Screenshot**. |
| **Calendar trong QQ** | Bật nhắc lịch riêng cho từng chat. AI nhận ngày trong lịch và các sự kiện có bật nhắc khi tạo phản hồi. |

Trong SillyTavern, mở **Persona Management** và bấm **Backup** để tải `personas_*.json`. Sau đó mở **Chat (QQ) → Persona → Import personas** trong eephone và chọn tệp JSON. Nếu có ảnh từ thư mục `User Avatars`, đặt chúng cùng thư mục với JSON rồi chọn chung trong hộp chọn tệp để ghép theo tên. Bạn cũng có thể thêm ảnh sau bằng **Edit persona**. **Export personas** xuất một JSON để nhập lại vào eephone, kèm ảnh đã tải lên, URL ảnh, vị trí và múi giờ.

## Cấu hình AI

| Tính năng | Công dụng |
| --- | --- |
| **API Connections** | Thêm kết nối OpenAI-compatible hoặc Gemini, chọn model, lấy danh sách model và thử kết nối. Khu vực bảo trì hỗ trợ nhập sao lưu và quản lý dữ liệu. |
| **World Info** | Lưu thông tin thế giới hoặc nhân vật. Entry đã liên kết được đưa vào ngữ cảnh theo từ khóa hoặc chế độ luôn bật. |
| **Mini Prompts** | Gom các chỉ dẫn ngắn để gắn riêng cho từng chat. |
| **Presets** | Lưu hoặc nhập bộ prompt, chỉnh vai trò và thứ tự các mục. |
| **Context** | Chọn nguồn dữ liệu, giới hạn ngữ cảnh, preset dùng chung và **Reply Rules**. **Last sent** cho xem nội dung yêu cầu AI đã nhận trong phiên hiện tại. |

## Các app và giao diện

| Tính năng | Công dụng |
| --- | --- |
| **Home, Widgets và Arrange** | Chuyển trang, xếp lại app và thanh dock, thêm widget theo mẫu hoặc tùy chỉnh CSS. |
| **Appearance và Fonts** | Đổi hình nền, tên và ảnh biểu tượng app, âm báo, kiểu chữ, cỡ chữ và CSS. Dùng nút mặt trời hoặc mặt trăng để đổi giao diện sáng/tối. |
| **Social** | Đăng bài kèm ảnh, thích, phản hồi, đăng lại, lưu bài, tìm kiếm và chỉnh hồ sơ. Có thể bật bình luận tự động từ AI. |
| **Cphone** | Mở điện thoại mô phỏng của nhân vật, gồm QQ, Album, Browser, Shopping, Notes, Maps, App Activity, Music và Bank. |
| **Book** | Tạo sách thủ công hoặc nhập TXT/EPUB. Thay bìa và ảnh gáy, chỉnh kích thước gáy với bản xem trước, đọc, lưu vị trí, tạo và xóa highlight. Có ô CSS riêng cho Book. |
| **Calendar** | Tạo sự kiện cả ngày hoặc có giờ, lặp hằng năm, đặt nhắc ngày hôm đó hoặc từ hôm trước. Có thể chọn ngày hiện tại của lịch và dùng đồng hồ theo múi giờ đã chọn. |
| **Stickers** | Tạo thư mục, đặt màu hoặc bìa, thêm bằng URL hoặc tải nhiều ảnh cục bộ, đổi tên, lọc theo ngày và gán thư mục cho chat. Mở **Library → Sticker packs** để cài bộ từ GitHub và dùng ngoại tuyến sau khi cài. |
| **Bank** | Xem số dư và lịch sử tiền mô phỏng, chọn đơn vị hiển thị và theo dõi giao dịch từ chat hoặc đơn hàng. |
| **Marketplace** | Mua hàng mô phỏng, xem đơn và tiến độ giao. Có thể gửi thiệp cho người trong chat, hẹn gửi khi giao đến hoặc bật cho nhân vật đặt hàng trong Chat Settings. |
| **Backup** | Xuất ZIP toàn bộ hoặc theo nhóm. ZIP tách hội thoại, hồ sơ và media để lấy từng tệp. Nhập nguyên ZIP qua **Restore from ZIP or JSON**. |
| **Guide** | Xem các bước bắt đầu nhanh ngay trong app. |

[Cài đặt và cập nhật Phone](README.md) · [Sao lưu dữ liệu](HUONG-DAN-SAO-LUU.md) · [Tùy chỉnh CSS](HUONG-DAN-CSS.md)
