# Block Ads and Trackers in Chrome (CleanWeb Shield Lite)

Tiện ích Chrome (Manifest V3) chặn quảng cáo, pop-under, xóa mã theo dõi trên đường dẫn và ẩn phần tử rác bằng Shadow DOM — nhẹ, không cần tài khoản, không giữ tiến trình nền nặng.

## Giao diện thực tế

<p align="center">
  <img src="docs/images/popup-home.png" alt="Popup CleanWeb Shield Lite — tab Trang này" width="320" />
  &nbsp;&nbsp;
  <img src="docs/images/popup-rules.png" alt="Popup CleanWeb Shield Lite — tab Quản lý" width="320" />
</p>

*Ảnh chụp trực tiếp từ popup chạy trong Chrome trên dữ liệu tên miền mẫu (`example.com`, `ads.example.net`, `docs.example.com`).*

## What it does

- Blocks common ads, pop-unders, and trackers using lightweight Chrome `declarativeNetRequest` rules (99 domains).
- Includes a 2-layer silent YouTube ad shield (`youtube-main.js` MAIN-world pruning + DOM fallback) with zero in-page toast overlays and honest per-video-ad counting.
- Cleans tracking parameters (`utm_*`, `fbclid`, `gclid`, `yclid`, `igshid`, `mc_eid`) from `GET` URLs without touching `POST` form requests.
- Includes Element Zapper (instant remove + `Ctrl+Z` undo) and Element Picker (`Alt + Shift + X`) isolated in a closed Shadow DOM.
- No account required; all settings, whitelists, and hidden selectors stay locally in your browser.

**Search terms:** block ads and trackers Chrome, ad blocker extension, tracker blocker, privacy extension.

## Tính năng & bản vá chính (v4.0.2)

- Bộ lọc `declarativeNetRequest` gọn nhẹ gồm **99 tên miền** quảng cáo, pop-under và tracker phổ biến (`minimum_chrome_version: "111"`).
- **Lá chắn YouTube 2 tầng hoạt động im lặng** (không hiện thông báo đè lên video):
  - Tầng 1 (`youtube-main.js`, `MAIN` world): làm sạch `adPlacements`, `playerAds`, `adSlots`, `adBreakHeartbeatParams` ngay từ sớm và bảo vệ khóa đóng băng; **chỉ cộng 1 lượt thật cho mỗi video đang xem** khi thực sự có mảng quảng cáo video bị loại bỏ (không đếm vống gói heartbeat ngầm hay video gợi ý cột bên).
  - Tầng 2 (`youtube.css` + `youtube.js`): ẩn banner/in-feed/overlay và dự phòng tắt tiếng, tua nhanh 16×, tự bấm Bỏ qua & lướt Shorts nếu quảng cáo vẫn lọt qua; trả lại âm lượng/tốc độ gốc ngay khi hết QC.
- **Tia xóa nhanh (Element Zapper)** (`Ctrl+Z` hoàn tác, `Esc` thoát) đặt cạnh nút **Ẩn vĩnh viễn** (`Alt + Shift + X`), hoàn toàn cô lập trong Shadow DOM đóng.
- **Gia cố bảo mật (`v4.0.1`):** kiểm tra fail-closed nguồn gửi `YT_AD_SKIPPED` kèm giới hạn nhịp `1200ms`/tab và hàng đợi cộng dồn; lọc chặt bộ chọn CSS tùy chỉnh (chặn `/*`, `*/`, `;`, `{`, `}`); sửa lỗi `Alt + lăn chuột` trong Zapper; bọc `try/catch` hoàn nguyên trạng thái khi lưu bộ nhớ lỗi; hỗ trợ tên miền punycode (IDN).
- **Giao diện popup mới:** vòng công tắc khiên trung tâm, 2 ô thống kê (`QC YouTube đã lướt` + ước tính `Tiết kiệm`) và thanh tab trượt mượt.

## Cài đặt

1. Tải hoặc clone thư mục này về máy.
2. Mở `chrome://extensions/` và bật **Chế độ dành cho nhà phát triển**.
3. Chọn **Tải tiện ích đã giải nén** → chọn thư mục chứa `manifest.json`.
4. Tải lại (`F5`) các tab đang mở.

Xem thêm [HUONG_DAN_SU_DUNG.txt](./HUONG_DAN_SU_DUNG.txt).

## Quyền truy cập & quyền riêng tư

- **Phạm vi hoạt động (`http://*/*`, `https://*/*`):** Tiện ích cần quyền chạy trên mọi trang web để áp dụng bộ lọc quảng cáo/tracker (`declarativeNetRequest`), xóa mã theo dõi trên URL và hỗ trợ chọn ẩn phần tử rác cục bộ theo thao tác của người dùng.
- **Quyền khác:** `storage` (lưu cài đặt, danh sách ngoại lệ whitelist và bộ chọn đã ẩn trên máy), `activeTab` (hỗ trợ đọc tên miền tab hiện hành kể cả khi người dùng giới hạn quyền truy cập trang).
- **Dữ liệu & kết nối mạng:** Tiện ích **không tự gửi yêu cầu mạng ra bên ngoài**, không thu thập lịch sử duyệt web và không gửi dữ liệu người dùng tới máy chủ nào. Toàn bộ quy tắc lọc và tùy chọn đều lưu cục bộ trong trình duyệt.

> Lưu ý khi đăng lên Chrome Web Store: do cần quyền rộng trên mọi trang web, bạn sẽ cần khai báo giải trình quyền và trang chính sách riêng tư (privacy policy) nêu rõ tiện ích chỉ xử lý cục bộ trên trình duyệt.

## Giấy phép

Phát hành theo giấy phép [MIT](./LICENSE).
