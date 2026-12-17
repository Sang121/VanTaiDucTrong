export const COMPANY_INFO = {
  name: 'Vận Tải Đức Trọng',
  shortName: 'Đức Trọng',
  slogan: 'Vận chuyển hàng hóa 24h nội thành Hà Nội và đi tỉnh. Tận tâm - Uy tín - Chuyên nghiệp.',
  service_area: 'Nội thành Hà Nội và các tỉnh',
  hotline: '0868667673',
  phone_secondary: '0386785780',
  zalo: '0868667673',
  email: '',
  address: '172 ngõ 211 Khương Trung, Thanh Xuân, Hà Nội',
  working_hours: '',
  tax_code: '',
};

export const TRIP_STATUSES = {
  pending: { label: 'Chờ xác nhận', color: 'amber' },
  in_transit: { label: 'Đang vận chuyển', color: 'blue' },
  completed: { label: 'Hoàn thành', color: 'emerald' },
  cancelled: { label: 'Đã hủy', color: 'rose' },
};

export const PAYMENT_STATUSES = {
  paid: { label: 'Đã thu', color: 'emerald' },
  unpaid: { label: 'Công nợ', color: 'rose' },
};

export const EXPENSE_CATEGORIES = [
  {
    key: 'fuel',
    label: 'Xăng dầu',
    color: '#f59e0b',
    subcategories: ['Dầu Diesel 0.05S', 'Dầu Diesel 0.001S', 'Xăng RON95', 'Nhớt châm thêm'],
  },
  {
    key: 'maintenance',
    label: 'Bảo dưỡng & Sửa chữa',
    color: '#ef4444',
    subcategories: ['Thay dầu & lọc nhớt', 'Thay/vá lốp xe', 'Bảo dưỡng phanh', 'Đăng kiểm định kỳ', 'Sửa chữa đột xuất', 'Ắc quy & điện xe'],
  },
  {
    key: 'toll',
    label: 'Phí cầu đường / BOT',
    color: '#3b82f6',
    subcategories: ['BOT Cao tốc', 'Trạm thu phí QL1A', 'Nạp thẻ ePass / VETC'],
  },
  {
    key: 'salary',
    label: 'Lương & Phụ cấp tài xế',
    color: '#8b5cf6',
    subcategories: ['Lương chuyến tài xế', 'Phụ cấp ăn/ngủ đường dài', 'Tiền bốc xếp hàng'],
  },
  {
    key: 'parking',
    label: 'Bến bãi / Đỗ xe',
    color: '#06b6d4',
    subcategories: ['Gửi bãi tháng', 'Phí bến bãi/vào cảng', 'Đỗ xe qua đêm'],
  },
  {
    key: 'insurance',
    label: 'Bảo hiểm & Giấy tờ',
    color: '#10b981',
    subcategories: ['Bảo hiểm TNDS bắt buộc', 'Bảo hiểm thân vỏ', 'Phù hiệu / Định vị GPS'],
  },
  {
    key: 'fine',
    label: 'Phạt nguội / Phát sinh',
    color: '#f43f5e',
    subcategories: ['Phạt nguội giao thông', 'Phí chờ giờ / lưu xe', 'Bồi thường / phát sinh khác'],
  },
  {
    key: 'other',
    label: 'Chi phí khác',
    color: '#64748b',
    subcategories: ['Rửa xe / Vệ sinh thùng', 'Vật tư dây chằng / bạt phủ', 'Chi phí văn phòng bãi xe'],
  },
];

export const EXPENSE_CATEGORY_MAP = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.key, c])
);

export const PUBLIC_SERVICES = [
  {
    id: 'van-chuyen-hang-hoa',
    title: 'Vận chuyển hàng hóa 24h',
    subtitle: 'Nội thành Hà Nội và đi tỉnh',
    description: 'Nhận vận chuyển hàng hóa trong nội thành Hà Nội và các tỉnh. Gửi điểm nhận, điểm giao và thời gian để được xác nhận lịch trình, báo giá.',
    badge: 'Nhận yêu cầu 24h',
    highlights: ['Điều phối theo tuyến và thời gian', 'Liên hệ xác nhận trước chuyến', 'Hotline/Zalo 0868 667 673'],
  },
  {
    id: 'chuyen-nha-tro',
    title: 'Chuyển nhà, chuyển trọ trọn gói',
    subtitle: 'Nhận chuyển theo nhu cầu',
    description: 'Hỗ trợ chuyển nhà và chuyển trọ trọn gói. Vui lòng cung cấp địa chỉ, khối lượng đồ và thời gian dự kiến để nhận tư vấn.',
    badge: 'Trọn gói',
    highlights: ['Nhận yêu cầu trong nội thành Hà Nội và đi tỉnh', 'Thống nhất phạm vi công việc trước khi chuyển', 'Báo giá theo nhu cầu thực tế'],
  },
  {
    id: 'chuyen-van-phong',
    title: 'Chuyển văn phòng trọn gói',
    subtitle: 'Lên lịch theo nhu cầu doanh nghiệp',
    description: 'Nhận chuyển văn phòng trọn gói. Liên hệ để trao đổi địa điểm, thời gian và khối lượng cần vận chuyển.',
    badge: 'Trọn gói',
    highlights: ['Tiếp nhận thông tin điểm đi và điểm đến', 'Thống nhất lịch trước khi thực hiện', 'Báo giá theo khối lượng và lộ trình'],
  },
];

export const REFERENCE_PRICING = [
  {
    route: 'Nội thành Hà Nội',
    vehicle: 'Điều phối phương tiện theo tải trọng hàng hóa',
    priceRange: 'Liên hệ báo giá',
    note: 'Giá xác nhận theo tuyến đường và loại hàng',
  },
  {
    route: 'Đi các tỉnh',
    vehicle: 'Lựa chọn phương tiện theo cự ly và lộ trình',
    priceRange: 'Liên hệ báo giá',
    note: 'Xác nhận lộ trình, loại hàng và lịch vận chuyển trước khi nhận chuyến',
  },
];
