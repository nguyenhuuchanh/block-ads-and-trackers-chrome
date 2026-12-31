# CleanWeb Shield Lite

Tiện ích Chrome (Manifest V3) chặn quảng cáo, pop-under, xóa mã theo dõi trên đường dẫn và ẩn phần tử rác bằng Shadow DOM — nhẹ, không giữ tiến trình nền nặng.

## Tính năng chính (v2.0.0)

- Bộ lọc `declarativeNetRequest` gọn nhẹ cho mạng quảng cáo, pop-under và tracker phổ biến.
- Tự động xóa tham số theo dõi trên URL (`utm_*`, `fbclid`, `gclid`, `yclid`, `igshid`, `mc_eid`).
- Công cụ chọn ẩn phần tử rác bằng Shadow DOM (`Alt + Shift + X`), hỗ trợ hoàn tác và quản lý danh sách ngoại lệ (whitelist).
- Huy hiệu trạng thái trực tiếp trên biểu tượng (`OFF`, `WL`).

## Cài đặt

1. Tải hoặc clone thư mục này về máy.
2. Mở `chrome://extensions/` và bật **Chế độ dành cho nhà phát triển**.
3. Chọn **Tải tiện ích đã giải nén** → chọn thư mục chứa `manifest.json`.
4. Tải lại (`F5`) các tab đang mở.

Xem thêm [HUONG_DAN_SU_DUNG.txt](./HUONG_DAN_SU_DUNG.txt).

## Quyền truy cập & quyền riêng tư

- **Phạm vi hoạt động (`http://*/*`, `https://*/*`):** Tiện ích cần quyền chạy trên mọi trang web để áp dụng bộ lọc quảng cáo/tracker (`declarativeNetRequest`), xóa mã theo dõi trên URL và hỗ trợ chọn ẩn phần tử rác cục bộ theo thao tác của người dùng.
- **Quyền khác:** `storage` (lưu cài đặt, danh sách ngoại lệ whitelist và bộ chọn đã ẩn trên máy), `activeTab` (áp dụng công cụ chọn phần tử rác trên tab đang mở).
- **Dữ liệu & kết nối mạng:** Tiện ích **không tự gửi yêu cầu mạng ra bên ngoài**, không thu thập lịch sử duyệt web và không gửi dữ liệu người dùng tới máy chủ nào. Toàn bộ quy tắc lọc và tùy chọn đều lưu cục bộ trong trình duyệt.

> Lưu ý khi đăng lên Chrome Web Store: do cần quyền rộng trên mọi trang web, bạn sẽ cần khai báo giải trình quyền và trang chính sách riêng tư (privacy policy) nêu rõ tiện ích chỉ xử lý cục bộ trên trình duyệt.

## Giấy phép

Phát hành theo giấy phép [MIT](./LICENSE).
