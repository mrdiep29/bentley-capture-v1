# Bentley Capture V1 (bản 1.0.2) — Công cụ chụp & chú thích màn hình

## Thay đổi ở bản 1.0.2
- Chuyển bản macOS sang **Universal (`.dmg`)** chạy native trên cả **chip Intel (`x86_64`)** lẫn **Apple Silicon (`arm64` — M1/M2/M3/M4)**.
- Bật ad-hoc code signing (`"identity": "-"`) để Apple Silicon chấp nhận chạy file binary `arm64`.
- Nâng cấp icon Menu Bar macOS lên **Retina 1x/2x (18px & 36px)** sắc nét trên màn hình Retina / Liquid Retina.
- Thêm nút **Mở Cài đặt hệ thống** nhảy thẳng tới quyền *Screen Recording* trên macOS nếu chưa được cấp quyền.
- Tách riêng 2 job `build-mac-universal` và `build-win` trong GitHub Actions (có thể chọn chỉ build riêng `mac`, `win` hoặc `all` ở **Actions → Run workflow**).

## 1. Xuất file `.dmg` Universal trực tiếp trên máy Mac
Mở Terminal ngay trong thư mục `bentley-capture-v1` và chạy:
```bash
chmod +x build-mac-dmg.sh && ./build-mac-dmg.sh
```
File xuất ra tại: `dist/Bentley Capture V1-1.0.2-universal.dmg` (kèm dòng kiểm tra `x86_64 arm64`).

Nếu muốn xuất riêng từng chip cho nhẹ hơn:
- Chỉ chip Intel: `npm run build:mac:intel`
- Chỉ Apple Silicon: `npm run build:mac:silicon`

## 2. Xử lý lần đầu mở app trên macOS (Intel & Apple Silicon)
- Nếu macOS báo *"App is damaged"* hoặc không xác minh được nhà phát triển:
  ```bash
  xattr -cr "/Applications/Bentley Capture V1.app"
  ```
- Riêng trên máy Apple Silicon nếu vẫn bị chặn chữ ký sau khi giải nén/di chuyển:
  ```bash
  codesign --force --deep --sign - "/Applications/Bentley Capture V1.app"
  ```
- Lần đầu chụp: vào **System Settings → Privacy & Security → Screen Recording**, bật quyền cho **Bentley Capture V1**, rồi thoát và mở lại ứng dụng.

## 3. Xuất file `.exe` trên Windows
Chạy `build-win-exe.bat` (hoặc `npm run build:win`). File xuất ra tại `dist/Bentley Capture V1 Setup 1.0.2.exe`.

## 4. Phím tắt nhanh
- **Chụp màn hình:** `Cmd + Shift + A` (macOS) / `Ctrl + Shift + A` (Windows)
- **Công cụ:** `V` Chọn/Di chuyển | `P` Bút | `L` Đường thẳng | `A` Mũi tên | `R` Khung vuông | `O` Khung tròn | `H` Highlight | `T` Chữ | `N` Đánh số 1-2-3 | `M` Che mờ Mosaic
- **Hoàn tác / Làm lại:** `Cmd/Ctrl + Z` | `Cmd/Ctrl + Shift + Z`
- **Sao chép vào Clipboard:** `Enter` hoặc `Cmd/Ctrl + C`
- **Lưu file PNG:** `Cmd/Ctrl + S`
- **Hủy:** `Esc`
