# Sao lưu và khôi phục dữ liệu Phone

Phone lưu dữ liệu vào `data/eephone.json`, cạnh `start.bat` và `start.sh`. Nếu đã đặt `EEPHONE_DATA_DIR`, Phone dùng thư mục đó.

## Xuất bản sao lưu

1. Lưu các mục đang chỉnh sửa rồi mở **Backup**.
2. Giữ tất cả nhóm được chọn để xuất đầy đủ, hoặc chỉ chọn nhóm muốn mang sang thiết bị khác.
3. Bấm **Export backup ZIP**. Bản đầy đủ được tải dưới tên `EPhone-Backup-YYYY-MM-DD.zip`. Bản theo nhóm có thêm chữ `Selected`.

Bản đầy đủ chứa dữ liệu đã lưu của cả 11 nhóm, gồm chat, phiên và nhánh đã lưu, nhân vật, persona, prompt, Social, album, sticker, giao diện, mua sắm, giao dịch, sách, nhạc, lịch và cấu hình API. Giữ ZIP đầy đủ ở nơi riêng vì có thể chứa khóa API.

## Bên trong ZIP

| Đường dẫn | Nội dung |
| --- | --- |
| `chats/` | Một JSON cho mỗi hội thoại, gồm tin nhắn và các phiên đã lưu. |
| `characters/` | Hồ sơ nhân vật hiện tại ở dạng JSON của Phone. Tên trùng với file hội thoại tương ứng. |
| `media/stickers/Mongmong/` | Ví dụ đường dẫn chứa sticker và ảnh bìa đã lưu cục bộ của bộ **Mongmong**. Sticker cũ thiếu thư mục được gom vào `media/stickers/_Unsorted/`. |
| `media/chats/`, `media/characters/`, `media/books/`, `media/albums/` | Media chia theo tên hội thoại, nhân vật, sách hoặc album, rồi theo loại tệp như `images/` và `audio/`. |
| `media/music/`, `media/social/`, `media/appearance/` | Ví dụ các thư mục media của nhạc, Social và giao diện. Tệp trùng trong cùng thư mục chỉ lưu một lần. Mục `path` trong JSON chỉ tới tệp tương ứng. |
| `data/` | Dữ liệu chia theo nhóm, ví dụ `data/stickers/`, `data/calendar/` và `data/settings/`. |
| `phone-backup.json` | Danh mục Phone dùng để ghép các tệp khi khôi phục. |

Ảnh, sticker và nhạc thêm bằng URL giữ đường dẫn gốc. ZIP lưu dữ liệu đã nhập và dùng trong Phone. Hãy giữ riêng tệp nhập nguyên bản như `.charx` hoặc EPUB nếu bạn cần dùng lại nguyên file. Bản nháp chỉ còn trong ô soạn tin của tab chưa được đưa vào ZIP.

## Khôi phục trong app

1. Mở **Backup → Restore from ZIP or JSON** và chọn cả file ZIP. Trình nhập cũng đọc ZIP cũ có `eephone.json` và hỗ trợ các bản sao JSON cũ.
2. Kiểm tra cảnh báo rồi xác nhận. Bản đầy đủ thay thế dữ liệu hiện tại. Bản theo nhóm chỉ thay thế các nhóm có trong file.
3. Mở lại app sau khi khôi phục và kiểm tra dữ liệu cần dùng.

## Khôi phục thủ công từ `eephone.json` cũ

1. Nhấn **Ctrl+C** trong cửa sổ chạy server để dừng Phone.
2. Nếu bạn có ZIP đầy đủ định dạng cũ, giải nén để lấy `eephone.json`. Giữ một bản sao của file đang dùng trước khi chép file đã giải nén vào đúng thư mục dữ liệu. Với ZIP có `phone-backup.json`, dùng mục khôi phục trong app.
3. Chạy lại Phone bằng `bash start.sh` trên Termux hoặc `start.bat` trên Windows.

Khi chuyển thiết bị hoặc cập nhật, dùng [bản sao đầy đủ theo hướng dẫn trong README](README.md#cập-nhật-và-lưu-dữ-liệu).
