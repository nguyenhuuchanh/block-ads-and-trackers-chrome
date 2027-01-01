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

- Blocks common ads, pop-unders, and trackers using lightweight Chrome `declarativeNetRequest` rules (69 domains).
- Cleans tracking parameters (`utm_*`, `fbclid`, `gclid`, `yclid`, `igshid`, `mc_eid`) from `GET` URLs without touching `POST` form requests.
- Lets you whitelist sites (including subdomains) and manage hidden elements directly in the popup.
- Includes an element picker (`Alt + Shift + X`) isolated in a closed Shadow DOM with an iframe click shield and lock-before-hide controls.
- No account required; all settings, whitelists, and hidden selectors stay locally in your browser.

**Search terms:** block ads and trackers Chrome, ad blocker extension, tracker blocker, privacy extension.

## Tính năng & bản vá chính (v2.0.1)

- Bộ lọc `declarativeNetRequest` gọn nhẹ gồm **69 tên miền** quảng cáo, pop-under và tracker phổ biến (`minimum_chrome_version: "105"`).
- Tự động xóa tham số theo dõi trên URL **chỉ với yêu cầu `GET`** (`utm_*`, `fbclid`, `gclid`, `yclid`, `igshid`, `mc_eid`), không động vào biểu mẫu `POST`.
- Công cụ chọn ẩn phần tử rác (`Alt + Shift + X`):
  - Cô lập bằng Shadow DOM đóng (`mode: 'closed'`) kèm `!important` chống CSS phá trang (như `div:empty{display:none}`).
  - Màng chắn toàn màn hình chặn click lọt vào quảng cáo trong `<iframe>` (vẫn chuyển tiếp thao tác cuộn chuột).
  - Bấm lần 1 để **khóa lựa chọn**, sau đó mới bấm **Ẩn** (có nút **Chọn lại**, **↑ Cha**, **↓ Con**) tránh ẩn nhầm phần tử khác khi rê chuột lên thanh công cụ.
  - Từ chối tạo bộ chọn theo vị trí (`:nth-of-type`) và luôn loại trừ `html`/`body` (`:not(html):not(body)`) để giảm rủi ro ẩn nhầm nội dung thật.
  - Không cho mở công cụ chọn khi đang tắt chặn hoặc trên trang nằm trong whitelist.
- Quản lý rõ ràng trong popup: xóa từng bộ chọn đã ẩn (`#hidden-list`), quản lý & gỡ đúng tên miền cha khi tắt whitelist từ tên miền phụ, khóa công tắc với địa chỉ không hỗ trợ (`localhost`, tên miền có `_`), từ chối hậu tố công cộng phổ biến (như `com.vn`) và thêm bước xác nhận 2 lần khi chặn nhanh.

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
