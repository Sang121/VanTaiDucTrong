import { db } from './db.js';
import { hashPassword } from './auth.js';

function isoDateDaysAgo(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isoDateDaysAhead(daysAhead) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function seedDatabaseIfEmpty() {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (userCount === 0) {
    const adminUser = process.env.ADMIN_USERNAME;
    const adminPass = process.env.ADMIN_PASSWORD;
    if (!adminUser || !adminPass || adminPass.length < 16) {
      throw new Error('Thiếu thông tin admin an toàn: đặt ADMIN_USERNAME và ADMIN_PASSWORD (tối thiểu 16 ký tự) trước khi seed database.');
    }
    db.prepare(
      'INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)'
    ).run(adminUser, hashPassword(adminPass), 'Chủ xe Vận Tải Đức Trọng', 'owner');
  }

  const vehicleCount = db.prepare('SELECT COUNT(*) as c FROM vehicles').get().c;
  if (vehicleCount > 0) return;

  // 1. Đội xe mẫu (4 xe đa dạng: 1.5 tấn, 3.5 tấn, 8 tấn, 16 chỗ)
  const insertVehicle = db.prepare(`
    INSERT INTO vehicles (
      plate_number, name, vehicle_type, capacity_label,
      driver_name, driver_phone, current_odo, next_maintenance_odo,
      registration_expiry, insurance_expiry, status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const v1 = insertVehicle.run(
    '51D-482.19',
    'Hyundai Porter H150',
    'truck',
    'Xe tải 1.5 tấn (Thùng kín)',
    'Trần Minh Tâm',
    '0903 112 456',
    84650,
    85000, // Sắp đến hạn thay dầu (còn 350km) -> kích hoạt cảnh báo!
    isoDateDaysAhead(95),
    isoDateDaysAhead(140),
    'active',
    'Chạy giao nội thành TP.HCM & Bình Dương'
  ).lastInsertRowid;

  const v2 = insertVehicle.run(
    '51D-739.04',
    'Isuzu NPR85KE4',
    'truck',
    'Xe tải 3.5 tấn (Mui bạt)',
    'Lê Quốc Bảo',
    '0918 554 221',
    132400,
    138000,
    isoDateDaysAhead(12), // Sắp hết hạn đăng kiểm (12 ngày nữa) -> kích hoạt cảnh báo!
    isoDateDaysAhead(60),
    'active',
    'Chuyên tuyến Miền Tây & Đồng Nai'
  ).lastInsertRowid;

  const v3 = insertVehicle.run(
    '50H-195.88',
    'Hino FG8JT7A',
    'truck',
    'Xe tải 8 tấn (Thùng dài 8m6)',
    'Phạm Hoàng Dũng',
    '0989 774 330',
    214800,
    220000,
    isoDateDaysAhead(180),
    isoDateDaysAhead(7), // Sắp hết hạn bảo hiểm (7 ngày nữa) -> kích hoạt cảnh báo!
    'active',
    'Chạy hàng nặng liên tỉnh Đà Lạt, Nha Trang, Đà Nẵng'
  ).lastInsertRowid;

  const v4 = insertVehicle.run(
    '51B-316.72',
    'Ford Transit Luxury',
    'van',
    'Xe khách 16 chỗ',
    'Nguyễn Hữu Nghĩa',
    '0909 887 104',
    96200,
    100000,
    isoDateDaysAhead(210),
    isoDateDaysAhead(190),
    'active',
    'Xe hợp đồng đưa đón công nhân & du lịch cuối tuần'
  ).lastInsertRowid;

  // 2. Khách hàng & Ghi chú CRM mini
  const insertCustomer = db.prepare(`
    INSERT INTO customers (name, phone, company, address, tags, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const c1 = insertCustomer.run(
    'Chị Lan Hương',
    '0909123456',
    'Xưởng Bao Bì Minh Tâm',
    'KCN Tân Bình, Q. Tân Phú, TP.HCM',
    'Khách quen,Công nợ tháng,Ưu tiên',
    'Chốt công nợ cuối tháng (ngày 30). Giao hàng cổng số 2, gọi trước 30 phút để bảo vệ mở cổng. Yêu cầu xe thùng kín chống ẩm.'
  ).lastInsertRowid;

  const c2 = insertCustomer.run(
    'Anh Tuấn Kiệt',
    '0913456789',
    'Nội Thất Gỗ Việt',
    '142 Quốc Lộ 13, Thuận An, Bình Dương',
    'Khách quen,Giao gấp',
    'Thường thuê xe 3.5 tấn hoặc 8 tấn chở hàng đi Cần Thơ, Đồng Nai. Hay cần thêm 2 người bốc xếp đi kèm, thanh toán chuyển khoản ngay sau khi giao.'
  ).lastInsertRowid;

  const c3 = insertCustomer.run(
    'Anh Hoàng Nam',
    '0987654321',
    'Nông Sản Đà Lạt Xanh',
    'Chợ đầu mối Thủ Đức, TP.HCM',
    'Hàng tươi sống,Chạy đêm',
    'Ưu tiên chạy chuyến đêm Đà Lạt -> Thủ Đức kịp 4h sáng. Cần bạt phủ kín gió, giữ liên lạc sát với đầu nhận hàng.'
  ).lastInsertRowid;

  const c4 = insertCustomer.run(
    'Chị Thu Thủy',
    '0938221144',
    'Công ty May Mặc Á Châu',
    'KCN Sóng Thần 2, Dĩ An, Bình Dương',
    'Xe 16 chỗ,Hợp đồng',
    'Thường đặt xe 16 chỗ đưa đón đoàn đi khảo sát xưởng hoặc về quê dịp lễ. Thích tài xế Nghĩa vì lái êm, đúng giờ.'
  ).lastInsertRowid;

  const c5 = insertCustomer.run(
    'Anh Minh Đức',
    '0977334455',
    'Cửa hàng VLXD Đức Phát',
    'P. Long Bình, Biên Hòa, Đồng Nai',
    'Công nợ',
    'Còn dư nợ 1 chuyến giao gạch men tuần trước. Khi giao cần kiểm biên bản ký nhận rõ ràng.'
  ).lastInsertRowid;

  // 3. Chuyến xe & Doanh thu (trải đều 40 ngày gần nhất để biểu đồ và bộ lọc đẹp ngay)
  const insertTrip = db.prepare(`
    INSERT INTO trips (
      tracking_code, customer_id, customer_name, customer_phone,
      origin, destination, cargo_type, cargo_weight, desired_time,
      customer_note, vehicle_id, driver_name, trip_date,
      status, revenue, payment_status, owner_note, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const tripRows = [
    // Tháng trước / hơn 20 ngày trước (để so sánh lịch sử)
    ['DT-2611-01', c1, 'Chị Lan Hương', '0909123456', 'KCN Tân Bình, TP.HCM', 'KCN Long Hậu, Long An', 'Thùng carton & bao bì', '1.2 tấn', '08:00', 'Xe thùng kín', v1, 'Trần Minh Tâm', isoDateDaysAgo(32), 'completed', 1200000, 'paid', 'Đã đối soát', 'admin'],
    ['DT-2611-02', c2, 'Anh Tuấn Kiệt', '0913456789', 'Thuận An, Bình Dương', 'TP. Cần Thơ', 'Bàn ghế gỗ thành phẩm', '3.2 tấn', '06:30', 'Bọc xốp kỹ', v2, 'Lê Quốc Bảo', isoDateDaysAgo(27), 'completed', 3800000, 'paid', 'Kèm 1 phụ xe', 'admin'],
    ['DT-2611-03', c3, 'Anh Hoàng Nam', '0987654321', 'Đức Trọng, Lâm Đồng', 'Chợ đầu mối Thủ Đức', 'Rau củ Đà Lạt', '6.5 tấn', '19:00', 'Giao trước 4h sáng', v3, 'Phạm Hoàng Dũng', isoDateDaysAgo(22), 'completed', 5400000, 'paid', 'Chuyến đêm', 'admin'],
    ['DT-2611-04', c4, 'Chị Thu Thủy', '0938221144', 'Dĩ An, Bình Dương', 'TP. Vũng Tàu', 'Đưa đón 14 nhân viên', '14 khách', '07:00', 'Khứ hồi trong ngày', v4, 'Nguyễn Hữu Nghĩa', isoDateDaysAgo(18), 'completed', 2400000, 'paid', 'Đã xuất phiếu thu', 'admin'],

    // Trong 15 ngày gần đây (Tháng hiện tại)
    ['DT-2612-01', c1, 'Chị Lan Hương', '0909123456', 'KCN Tân Bình, TP.HCM', 'VSIP 1, Bình Dương', 'Bao bì giấy', '1.4 tấn', '09:00', 'Giao cổng số 2', v1, 'Trần Minh Tâm', isoDateDaysAgo(13), 'completed', 1100000, 'paid', '', 'admin'],
    ['DT-2612-02', c3, 'Anh Hoàng Nam', '0987654321', 'TP. Đà Lạt, Lâm Đồng', 'Chợ đầu mối Thủ Đức', 'Khoai tây & bắp cải', '7.2 tấn', '18:30', 'Phủ bạt 2 lớp', v3, 'Phạm Hoàng Dũng', isoDateDaysAgo(11), 'completed', 5800000, 'paid', 'Khách chuyển khoản VCB', 'admin'],
    ['DT-2612-03', c5, 'Anh Minh Đức', '0977334455', 'KCN Nhơn Trạch, Đồng Nai', 'Biên Hòa, Đồng Nai', 'Gạch men & thiết bị vệ sinh', '3.4 tấn', '08:00', 'Cẩn thận dễ vỡ', v2, 'Lê Quốc Bảo', isoDateDaysAgo(9), 'completed', 1950000, 'unpaid', 'Hẹn thanh toán cuối tuần', 'admin'],
    ['DT-2612-04', c2, 'Anh Tuấn Kiệt', '0913456789', 'Thuận An, Bình Dương', 'TP. Mỹ Tho, Tiền Giang', 'Tủ gỗ & giường', '2.8 tấn', '07:30', 'Hỗ trợ bốc xếp', v2, 'Lê Quốc Bảo', isoDateDaysAgo(6), 'completed', 2900000, 'paid', '', 'admin'],
    ['DT-2612-05', c4, 'Chị Thu Thủy', '0938221144', 'Dĩ An, Bình Dương', 'KCN Long Thành, Đồng Nai', 'Đưa đón đoàn kiểm tra', '12 khách', '07:30', 'Đón tại cổng chính', v4, 'Nguyễn Hữu Nghĩa', isoDateDaysAgo(4), 'completed', 1900000, 'paid', '', 'admin'],
    ['DT-2612-06', c1, 'Chị Lan Hương', '0909123456', 'KCN Tân Bình, TP.HCM', 'Q. 7, TP.HCM', 'Màng co & cuộn nhãn', '1.1 tấn', '13:30', 'Ghi công nợ tháng 12', v1, 'Trần Minh Tâm', isoDateDaysAgo(2), 'completed', 750000, 'unpaid', 'Gộp công nợ cuối tháng', 'web'],
    ['DT-2612-07', c3, 'Anh Hoàng Nam', '0987654321', 'Đơn Dương, Lâm Đồng', 'Thủ Đức, TP.HCM', 'Cà chua & ớt chuông', '6.8 tấn', '19:00', 'Đang trên cao tốc Dầu Giây', v3, 'Phạm Hoàng Dũng', isoDateDaysAgo(0), 'in_transit', 5600000, 'unpaid', 'Dự kiến giao 04:00 sáng mai', 'admin'],
    ['DT-2612-08', c2, 'Anh Tuấn Kiệt', '0913456789', 'Thuận An, Bình Dương', 'TP. Phan Thiết, Bình Thuận', 'Nội thất resort', '3.5 tấn', '06:00 ngày mai', 'Cần xe mui bạt cao 2m2', null, '', isoDateDaysAhead(1), 'pending', 4200000, 'unpaid', 'Khách vừa đặt qua web, chờ gọi chốt giá', 'web'],
    ['DT-2612-09', null, 'Chị Ngọc Bích', '0902889911', 'Q. Gò Vấp, TP.HCM', 'Q. 9 (TP. Thủ Đức)', 'Chuyển văn phòng nhỏ (12 thùng + 3 bàn)', '1.2 tấn', '08:30 ngày mai', 'Chung cư có hầm cao 2.1m', null, '', isoDateDaysAhead(1), 'pending', 850000, 'unpaid', 'Đơn mới từ web', 'web'],
  ];

  for (const row of tripRows) {
    insertTrip.run(...row);
  }

  // 4. Chi phí vận hành chi tiết
  const insertExpense = db.prepare(`
    INSERT INTO expenses (
      expense_date, vehicle_id, trip_id, category, subcategory,
      fuel_liters, fuel_unit_price, odo_km, amount, description, vendor
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const expenseRows = [
    // Tháng trước
    [isoDateDaysAgo(31), v1, null, 'fuel', 'Dầu Diesel 0.05S', 42, 19800, 82900, 831600, 'Đổ đầy bình chạy nội thành', 'Petrolimex Q.12'],
    [isoDateDaysAgo(27), v2, null, 'fuel', 'Dầu Diesel 0.05S', 95, 19800, 130100, 1881000, 'Đổ dầu tuyến Cần Thơ khứ hồi', 'Petrolimex Cao tốc Trung Lương'],
    [isoDateDaysAgo(26), v2, null, 'toll', 'BOT Cao tốc', null, null, null, 340000, 'Vé cao tốc TP.HCM – Trung Lương – Mỹ Thuận', 'VETC'],
    [isoDateDaysAgo(22), v3, null, 'fuel', 'Dầu Diesel 0.001S', 145, 20400, 211500, 2958000, 'Đổ dầu đèo Bảo Lộc – Đà Lạt', 'Petrolimex Dầu Giây'],
    [isoDateDaysAgo(21), v3, null, 'salary', 'Lương chuyến tài xế', null, null, null, 1100000, 'Công chạy đêm Đà Lạt (tài xế Dũng)', 'Nội bộ'],
    [isoDateDaysAgo(18), v4, null, 'fuel', 'Dầu Diesel 0.05S', 55, 19800, 95400, 1089000, 'Chạy Vũng Tàu khứ hồi', 'Cây xăng Long Thành'],

    // Tháng hiện tại (15 ngày gần đây)
    [isoDateDaysAgo(13), v1, null, 'fuel', 'Dầu Diesel 0.05S', 45, 19900, 83850, 895500, 'Đổ dầu định kỳ xe 1.5 tấn', 'Petrolimex Ngã Tư Ga'],
    [isoDateDaysAgo(12), v1, null, 'parking', 'Gửi bãi tháng', null, null, null, 1200000, 'Tiền gửi bãi xe tháng 12 (Q.12)', 'Bãi xe An Sương'],
    [isoDateDaysAgo(11), v3, null, 'fuel', 'Dầu Diesel 0.001S', 150, 20300, 213100, 3045000, 'Đổ dầu chuyến Đà Lạt – Thủ Đức', 'Petrolimex Thủ Đức'],
    [isoDateDaysAgo(11), v3, null, 'toll', 'Nạp thẻ ePass / VETC', null, null, null, 500000, 'Nạp ví ePass qua trạm cao tốc + QL20', 'ePass'],
    [isoDateDaysAgo(10), v2, null, 'maintenance', 'Thay/vá lốp xe', null, null, 131600, 1450000, 'Thay 1 lốp sau bên phụ bị dính đinh to', 'Gara Lốp Minh Quân'],
    [isoDateDaysAgo(9), v2, null, 'salary', 'Tiền bốc xếp hàng', null, null, null, 400000, 'Thuê 1 phụ bốc gạch men ở Nhơn Trạch', 'Nội bộ'],
    [isoDateDaysAgo(7), v4, null, 'maintenance', 'Thay dầu & lọc nhớt', null, null, 95900, 980000, 'Thay nhớt 10W-40 + lọc nhớt xe 16 chỗ', 'Gara Ford Thủ Đức'],
    [isoDateDaysAgo(6), v2, null, 'fuel', 'Dầu Diesel 0.05S', 80, 19900, 132050, 1592000, 'Đổ dầu tuyến Mỹ Tho', 'Petrolimex Bình Chánh'],
    [isoDateDaysAgo(5), v3, null, 'fine', 'Phí chờ giờ / lưu xe', null, null, null, 250000, 'Phí vào chợ đầu mối & đậu chờ bốc', 'BQL Chợ Thủ Đức'],
    [isoDateDaysAgo(4), v4, null, 'toll', 'BOT Cao tốc', null, null, null, 220000, 'Cao tốc Long Thành – Dầu Giây', 'VETC'],
    [isoDateDaysAgo(2), v1, null, 'fuel', 'Dầu Diesel 0.05S', 38, 19900, 84500, 756200, 'Đổ thêm dầu chạy giao Q.7', 'Petrolimex Q.12'],
    [isoDateDaysAgo(1), v3, null, 'salary', 'Lương chuyến tài xế', null, null, null, 1200000, 'Tạm ứng công chuyến Đà Lạt – Thủ Đức', 'Nội bộ'],
  ];

  for (const row of expenseRows) {
    insertExpense.run(...row);
  }
}
