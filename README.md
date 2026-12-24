# Bentley Capture V1 — Công cụ chụp & chú thích màn hình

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
File cài đặt xuất ra tại: `dist/Bentley Capture V1-1.0.0.dmg`.

> Nếu cài sang máy Mac khác bị cảnh báo Gatekeeper, chạy:
> `xattr -cr "/Applications/Bentley Capture V1.app"`

## 2. Xuất file `.exe` trên Windows
Nhấp đúp vào `build-win-exe.bat` (hoặc chạy `npm install && npm run build:win` trong Terminal).
File cài đặt xuất ra tại: `dist/Bentley Capture V1 Setup 1.0.0.exe`.

## 3. Xuất đồng thời cả `.exe` và `.dmg` tự động (không cần máy Windows)
1. Push thư mục này lên một repo GitHub bất kỳ (Private hay Public đều được).
2. Vào tab **Actions** → chạy workflow **Build Bentley Capture V1 (.exe & .dmg)**.
3. Sau ~3 phút, tải trực tiếp cả 2 file `.exe` và `.dmg` trong mục **Artifacts**.
