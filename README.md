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
