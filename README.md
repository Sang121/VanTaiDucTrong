# Vận Tải Đức Trọng — Hệ Thống Quản Lý Vận Tải & Đặt Xe Trực Tuyến

Ứng dụng web full-stack (responsive mượt trên cả máy tính và điện thoại) dành cho doanh nghiệp vận tải quy mô nhỏ (xe tải, xe khách hợp đồng, giao nhận hàng hóa).

## 1. Kiến trúc & Cấu trúc thư mục

```text
vantai-anphat/
├── shared/
│   └── companyConfig.js        # Cấu hình thông tin doanh nghiệp, bảng giá, dịch vụ & danh mục chi phí
├── server/
│   ├── schema.sql              # Lược đồ CSDL quan hệ (SQLite, dễ chuyển sang PostgreSQL/MySQL)
│   ├── db.js                   # Khởi tạo kết nối SQLite (node:sqlite)
│   ├── auth.js                 # Mã hóa mật khẩu (scrypt) & xác thực token HMAC
│   ├── seed.js                 # Dữ liệu mẫu (xe, khách hàng, chuyến xe, chi phí, tài khoản demo)
│   ├── index.js                # Express REST API + xuất CSV/Excel (.xlsx) + phục vụ frontend build
│   └── data/
│       └── vantai.sqlite       # File cơ sở dữ liệu tự sinh khi chạy lần đầu
├── src/
│   ├── lib/
│   │   ├── api.js              # Client gọi REST API
│   │   └── format.js           # Định dạng tiền VNĐ, ngày Việt Nam, bộ lọc khoảng thời gian
│   ├── components/
│   │   ├── PublicPortal.jsx    # Phân hệ Khách hàng (Giới thiệu, Bảng giá, Đặt xe, Tra cứu)
│   │   ├── AdminLogin.jsx      # Đăng nhập quản trị bảo mật
│   │   ├── RevenueExpenseChart.jsx # Biểu đồ so sánh Doanh thu - Chi phí trực quan
│   │   ├── StatusBadge.jsx     # Nhãn trạng thái chuyến, thanh toán, nhóm chi phí
│   │   └── admin/
│   │       ├── AdminLayout.jsx # Khung quản trị + Dashboard tổng quan + Cảnh báo
│   │       ├── TripsView.jsx   # Quản lý chuyến xe, điều phối & doanh thu / công nợ
│   │       ├── TripModal.jsx   # Form thêm/sửa nhanh chuyến xe & doanh thu
│   │       ├── ExpensesView.jsx# Quản lý chi phí vận hành chi tiết
│   │       ├── ExpenseModal.jsx# Form nhập nhanh chi phí (tự tính tiền dầu theo lít)
│   │       ├── CustomersView.jsx # CRM mini: khách hàng, lịch sử chuyến, ghi chú riêng
│   │       ├── VehiclesView.jsx  # Đội xe, ODO bảo dưỡng, hạn đăng kiểm & bảo hiểm
│   │       └── ReportsView.jsx   # Báo cáo doanh thu-chi phí-lợi nhuận & Xuất CSV/Excel
│   ├── App.jsx
│   ├── main.jsx
│   └── index.css
├── .env.example                # Mẫu biến môi trường cấu hình tài khoản quản trị & port
├── package.json
└── vite.config.js
```

## 2. Cách chạy ứng dụng

### Chế độ phát triển (Frontend Vite + Backend API)
```bash
npm install
npm run dev
```
- Trang Khách hàng: `http://localhost:5173`
- Trang Quản trị Chủ xe: `http://localhost:5173/#/admin` (hoặc bấm nút **Quản trị** trên thanh menu)
- API Backend: `http://localhost:3001`

### Chế độ Production (Build gộp 1 server duy nhất)
```bash
npm run build
npm start
```
Sau khi build, truy cập trực tiếp tại `http://localhost:3001`.

## 3. Truy cập trang quản trị & bảo mật
- Trang khách hàng không hiển thị liên kết quản trị hoặc thông tin demo.
- Trang đăng nhập quản trị: `https://app.vantai-ductrong.workers.dev/#/admin` (chỉ chia sẻ nội bộ với chủ doanh nghiệp).
- Mật khẩu đã được đổi sang mật khẩu ngẫu nhiên mạnh. Bản sao ban đầu được lưu cục bộ trong file `.owner-credentials.txt` (đã loại khỏi Git). Hãy lưu vào password manager và xóa file bản sao an toàn sau khi xác nhận đăng nhập.
- API quản trị yêu cầu token HMAC; đăng nhập khóa tạm theo IP + tên đăng nhập sau 5 lần sai trong 15 phút.
- `AUTH_SECRET` đã được cấu hình bằng Wrangler secret, không nằm trong mã nguồn.
- Khi cần tăng bảo vệ ngoài mật khẩu, nên đặt Cloudflare Access/Zero Trust cho trang quản trị hoặc dùng một hostname admin riêng.
