# Sticker Studio cho Phone

Sticker Studio là công cụ soạn bộ sticker của dự án [Phone](https://github.com/SeiwithoutS/Phone/tree/THuong) trên nhánh `stickers`. Sau khi đăng thay đổi lên GitHub, người dùng Phone có thể mở **Stickers → Library → Sticker packs** và chọn bộ muốn cài.

## Chạy và soạn bộ

Cần Node.js 22 trở lên. Dùng Git để tải nhánh `stickers` rồi chạy Studio:

```sh
git clone --branch stickers https://github.com/SeiwithoutS/Phone.git Phone-stickers
cd Phone-stickers
bash start.sh
```

Mở [Sticker Studio](http://127.0.0.1:8021) trên cùng thiết bị. Trên Android, chạy lệnh trong Termux. Trên Windows, chạy bằng Git Bash hoặc dùng `node studio/server.mjs` trong PowerShell hay Command Prompt. Nhấn **Ctrl+C** trong terminal đang chạy để tắt Studio.

1. Chọn **Bộ sticker mới**, đặt tên và kiểm tra mã thư mục được đề xuất.
2. Chọn nhiều ảnh hoặc kéo thả. Thêm ảnh bìa, đổi màu thư mục và sửa tên từng sticker ngay dưới ảnh.
3. Chờ trạng thái **Đã lưu vào thư mục và catalog.json**. Ảnh nằm trong thư mục theo mã bộ. Tên hiển thị được lưu trong `names` và giữ nguyên khi cài trong Phone.

Bộ chưa có ảnh được lưu dưới dạng bản nháp trong `studio/.drafts.json`, tệp này được Git bỏ qua. Mỗi bộ hỗ trợ tối đa 100 sticker, 2 MiB mỗi ảnh và 16 MiB cho toàn bộ ảnh kể cả bìa. Định dạng gồm PNG, APNG, GIF, JPG, JPEG, WebP, AVIF, BMP và ICO.

## Đăng bản đã kiểm tra

Xem `git status` và kiểm tra ảnh trước khi commit. Mỗi lần đăng bộ, chọn `catalog.json` cùng thư mục ảnh của bộ đó. Chỉ đưa lên ảnh mà bạn có quyền chia sẻ.

```sh
git status
git add -- catalog.json ten-bo/
git commit -m "Add sticker pack"
git push origin stickers
```

Người dùng Phone chọn **Refresh packs** để xem danh mục mới. Bộ đã cài tiếp tục dùng bản cục bộ của người dùng.

Nếu hai phiên Studio đang lưu vào cùng một thư mục, đợi lượt lưu trước hoàn thành rồi bấm **Thử lại**. Nếu Studio bị tắt đột ngột và báo còn khóa, dừng các phiên Studio rồi xóa thư mục trống studio/.save-lock.tmp trước khi mở lại.

## Định dạng danh mục

Mỗi bộ trong `catalog.json` có `id`, `name`, `files` và tùy chọn `names`, `color`, `cover`. `id` trùng tên thư mục và `names` theo thứ tự của `files`. Các bộ cũ có thể dùng tên tệp làm tên hiển thị.
