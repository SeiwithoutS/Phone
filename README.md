# Bộ sticker cho EPhone

Người dùng vào **Stickers → Library → Sticker packs** rồi bấm **Install** ở bộ muốn tải. EPhone lưu bộ đó vào một thư mục trên máy.

## Đăng một bộ mới

1. Trên nhánh `stickers`, tạo thư mục có mã riêng, ví dụ `meo-nho`. Mã gồm chữ thường tiếng Anh, chữ số và dấu gạch ngang.
2. Tải ảnh bạn có quyền chia sẻ vào thư mục đó. Tên tệp, bỏ phần đuôi, sẽ thành tên sticker. Có thể đặt tên có dấu tiếng Việt và khoảng trắng.
3. Mở `catalog.json` và thêm một mục vào mảng `packs`. Liệt kê đúng tên các tệp bạn muốn cài. Nếu có ảnh bìa, chọn tệp trong cùng thư mục.
4. Lưu thay đổi trên nhánh `stickers`. Trong EPhone, mở **Sticker packs** và bấm **Refresh packs** để lấy danh mục mới.

Ví dụ `catalog.json` cho thư mục `meo-nho/`

```json
{
  "packs": [
    {
      "id": "meo-nho",
      "name": "Mèo nhỏ",
      "color": "#9ca9dc",
      "cover": "Bìa.png",
      "files": ["Xin chào.png", "Buồn.gif"]
    }
  ]
}
```

Mỗi bộ tối đa 100 sticker, mỗi ảnh tối đa 2 MiB và tổng ảnh gồm bìa tối đa 16 MiB. Hỗ trợ PNG, APNG, GIF, JPG, JPEG, WebP, AVIF và BMP. Hai trường `color` và `cover` có thể bỏ qua.

Giữ nguyên `id` khi đổi tên bộ trên GitHub. Người đã cài vẫn giữ bản trên máy và các chỉnh sửa riêng. Dùng mã mới khi muốn đăng một bộ mới.
