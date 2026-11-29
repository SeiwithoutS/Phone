# Sao lưu và khôi phục dữ liệu Phone

Phone lưu dữ liệu vào `data/eephone.json`, cạnh `start.bat` và `start.sh`. Nếu đã đặt `EEPHONE_DATA_DIR`, Phone dùng thư mục đó.

## Xuất bản sao lưu

1. Lưu các mục đang chỉnh sửa rồi mở **Backup**.
2. Giữ tất cả nhóm được chọn để xuất đầy đủ, hoặc chỉ chọn nhóm muốn mang sang thiết bị khác.
3. Bấm **Export backup ZIP**. Bản đầy đủ được tải dưới tên `EPhone-Backup-YYYY-MM-DD.zip`. Bản theo nhóm có thêm chữ `Selected`.

Bản đầy đủ chứa dữ liệu chat, nhân vật, ảnh cục bộ, sách và highlight, sticker, lịch, giao diện và cấu hình API. Ảnh nhập bằng URL được lưu dưới dạng URL. Giữ bản sao đầy đủ ở nơi riêng vì có thể chứa khóa API.

## Khôi phục trong app

1. Mở **Backup → Restore from ZIP or JSON** và chọn file ZIP hoặc JSON.
2. Kiểm tra cảnh báo rồi xác nhận. Bản đầy đủ thay thế dữ liệu hiện tại. Bản theo nhóm chỉ thay thế các nhóm có trong file.
3. Mở lại app sau khi khôi phục và kiểm tra dữ liệu cần dùng.

## Khôi phục ZIP đầy đủ qua thư mục dữ liệu

1. Nhấn **Ctrl+C** trong cửa sổ chạy server để dừng Phone.
2. Giải nén ZIP đầy đủ. Giữ một bản sao của file `eephone.json` đang dùng trước khi chép file đã giải nén vào đúng thư mục dữ liệu.
3. Chạy lại Phone bằng `bash start.sh` trên Termux hoặc `start.bat` trên Windows.

Khi chuyển thiết bị hoặc cập nhật, dùng [bản sao đầy đủ theo hướng dẫn trong README](README.md#cập-nhật-và-lưu-dữ-liệu).
