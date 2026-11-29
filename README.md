# Phone

Phone là dự án trò chuyện với nhân vật AI và mô phỏng điện thoại chạy cục bộ trong trình duyệt. Ứng dụng dùng API do bạn cấu hình để tạo phản hồi. Hội thoại, sách, lịch và các tùy chọn được lưu trên thiết bị.

- [Guide – Các tính năng và công dụng](GUIDE.md)
- [Sao lưu và khôi phục](HUONG-DAN-SAO-LUU.md)
- [Tùy chỉnh giao diện bằng CSS](HUONG-DAN-CSS.md)
- [Đổi địa chỉ cục bộ và avatar](HOST-VA-AVATAR.md)
- [Cấu trúc mã nguồn](README-CAU-TRUC.md) · [Quy ước đóng góp](CONTRIBUTING.md)
- [Sticker Studio trên nhánh `stickers`](https://github.com/SeiwithoutS/Phone/tree/stickers)

## Chạy trên Android bằng Termux

```bash
pkg update
pkg install git nodejs-lts
cd ~
git clone --branch THuong https://github.com/SeiwithoutS/Phone.git
cd Phone
bash start.sh
```

Mở [127.0.0.1:8017](http://127.0.0.1:8017) trong trình duyệt trên cùng điện thoại và giữ Termux chạy. Nếu dùng [ZIP mã nguồn của nhánh THuong](https://github.com/SeiwithoutS/Phone/archive/refs/heads/THuong.zip), cài thêm `unzip`, chạy `termux-setup-storage` để đọc thư mục Downloads rồi giải nén vào thư mục home của Termux. Vào thư mục đã giải nén và chạy `bash start.sh`.

## Chạy trên Windows

Cài Node.js 22 trở lên. Mở PowerShell trong thư mục dự án và chạy `.\start.bat`, hoặc mở trực tiếp file `start.bat`. Mở địa chỉ mà cửa sổ lệnh in ra. Mặc định là [127.0.0.1:8017](http://127.0.0.1:8017).

Bộ khởi động cài gói còn thiếu, build giao diện rồi chạy server. Mỗi server cho phép một tab sử dụng Phone tại một thời điểm. Nếu thấy nút **Retry**, quay về tab đang mở hoặc đóng tab đó rồi thử lại. Tin nhắn QQ đang soạn được giữ khi tải lại cùng tab.

## Cập nhật và lưu dữ liệu

1. Lưu các mục đang chỉnh sửa, xuất ZIP đầy đủ trong **Backup**, rồi nhấn **Ctrl+C** trong cửa sổ đang chạy server.
2. Nếu dùng Git, chạy `git pull --ff-only` trong thư mục dự án. Nếu cài từ ZIP mã nguồn, giải nén bản mới vào thư mục riêng rồi chép thư mục `data/` sang hoặc nhập ZIP sao lưu bằng **Backup**.
3. Chạy lại `bash start.sh` hoặc `.\start.bat`. Mở một hội thoại cũ để kiểm tra dữ liệu.

File dữ liệu mặc định là `data/eephone.json`. Git bỏ qua thư mục `data/`. Nếu dùng biến `EEPHONE_DATA_DIR`, tiếp tục trỏ đến đúng thư mục dữ liệu. Bản sao đầy đủ có thể chứa khóa API và thông tin riêng trong chat. [Hướng dẫn sao lưu](HUONG-DAN-SAO-LUU.md)

| Hiện tượng | Cách xử lý |
| --- | --- |
| Cổng 8017 đang bận | Dừng server đang chạy hoặc đổi cổng. Trên Termux dùng `PORT=8018 bash start.sh`. Trên PowerShell đặt `$env:PORT = '8018'` rồi chạy `.\start.bat`. |
| Cài gói lỗi `EPERM` hoặc `EBUSY` | Đóng các cửa sổ Phone hoặc Vite đang dùng thư mục dự án. Chạy lại với `bash start.sh --install` hoặc `.\start.bat --install`. |
| Không mở được tên host hoặc trình duyệt báo thiếu API lưu trữ | Chạy bằng bộ khởi động và dùng địa chỉ `127.0.0.1` cùng cổng được in trong terminal. |

## Phát triển

```bash
npm ci
npm run dev
npm run typecheck
npm test
npm run build
```

`npm run build` tạo giao diện trong `dist/` và server trong `build/server/`. `npm start` dùng bản build hiện có. Chạy lại bộ khởi động hoặc `npm run build` khi cần áp dụng mã mới. Dùng `EEPHONE_DATA_DIR` riêng khi thử thay đổi lưu trữ.
