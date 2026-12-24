# Bentley Capture V1 (bản 1.0.1) — Công cụ chụp & chú thích màn hình

## Thay đổi ở bản 1.0.1
- Cập nhật bộ icon mới **Bentley Capture** (`build/icon.png` cho macOS, `build/icon.ico` cho Windows).
- Tạo riêng `build/tray-icon.ico` và `build/tray-icon.png` (tách riêng cụm màn hình + máy ảnh, không kèm chữ nhỏ) để hiển thị rõ nét dưới mũi tên `^` trên Windows và trên Menu Bar macOS.
- Sửa lỗi mất icon khay hệ thống bằng `extraResources` (nằm ngoài `app.asar`) và bỏ SVG trong `createTrayIcon()`.
- Tích hợp sẵn `--publish never` trong `.github/workflows/build.yml` và thêm `author` vào `package.json`.

## Phím tắt nhanh
- **Chụp màn hình:** `Cmd + Shift + A` (macOS) / `Ctrl + Shift + A` (Windows)
- **Công cụ:** `V` Chọn/Di chuyển | `P` Bút | `L` Đường thẳng | `A` Mũi tên | `R` Khung vuông | `O` Khung tròn | `H` Highlight | `T` Chữ | `N` Đánh số 1-2-3 | `M` Che mờ Mosaic
- **Hoàn tác / Làm lại:** `Cmd/Ctrl + Z` | `Cmd/Ctrl + Shift + Z`
- **Sao chép vào Clipboard:** `Enter` hoặc `Cmd/Ctrl + C`
- **Lưu file PNG:** `Cmd/Ctrl + S`
- **Hủy:** `Esc`

## 1. Xuất file `.dmg` trên macOS (chip Intel)
Mở Terminal tại thư mục giải nén và chạy:
```bash
chmod +x build-mac-dmg.sh
./build-mac-dmg.sh
```
File cài đặt xuất ra tại: `dist/Bentley Capture V1-1.0.1.dmg`.

> Nếu cài sang máy Mac khác bị cảnh báo Gatekeeper, chạy:
> `xattr -cr "/Applications/Bentley Capture V1.app"`

## 2. Xuất file `.exe` trên Windows
Nhấp đúp vào `build-win-exe.bat` (hoặc chạy `npm install && npm run build:win` trong Terminal).
File cài đặt xuất ra tại: `dist/Bentley Capture V1 Setup 1.0.1.exe`.

## 3. Xuất đồng thời cả `.exe` và `.dmg` qua GitHub Actions
Đẩy thay đổi lên nhánh `main` của repo GitHub → mở tab **Actions** → tải 2 gói ở mục **Artifacts**.
