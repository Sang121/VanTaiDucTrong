import { EXPENSE_CATEGORY_MAP } from './companyConfig.js';

export const TRIP_STATUS_VALUES = ['pending', 'in_transit', 'completed', 'cancelled'];
export const PAYMENT_STATUS_VALUES = ['paid', 'unpaid'];
export const VEHICLE_STATUS_VALUES = ['active', 'maintenance', 'inactive'];
export const VEHICLE_TYPE_VALUES = ['truck', 'van', 'other'];
export const MAX_MONEY = 1_000_000_000_000;

const TRANSITIONS = {
  pending: ['pending', 'in_transit', 'completed', 'cancelled'],
  in_transit: ['in_transit', 'completed', 'cancelled'],
  completed: ['completed'],
  cancelled: ['cancelled'],
};

export function allowedTripStatuses(currentStatus = null) {
  return currentStatus ? [...(TRANSITIONS[currentStatus] || [])] : [...TRIP_STATUS_VALUES];
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value, max, label, required = false) {
  if (typeof value !== 'string') return { error: `${label} không hợp lệ.` };
  const normalized = value.trim();
  if (required && !normalized) return { error: `Vui lòng nhập ${label.toLowerCase()}.` };
  if (normalized.length > max) return { error: `${label} không được vượt quá ${max} ký tự.` };
  return { value: normalized };
}

function optionalText(value, max, label) {
  return text(value == null ? '' : String(value), max, label);
}

function positiveId(value, label) {
  if (value === null || value === undefined || value === '') return { value: null };
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return { error: `${label} không hợp lệ.` };
  return { value: parsed };
}

function finiteInteger(value, { label, min = 0, max = Number.MAX_SAFE_INTEGER, optional = false } = {}) {
  if ((value === null || value === undefined || value === '') && optional) return { value: null };
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return { error: `${label} phải là số nguyên từ ${min.toLocaleString('vi-VN')} đến ${max.toLocaleString('vi-VN')}.` };
  }
  return { value: parsed };
}

function finiteNumber(value, { label, min = 0, max = Number.MAX_SAFE_INTEGER, optional = false } = {}) {
  if ((value === null || value === undefined || value === '') && optional) return { value: null };
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return { error: `${label} phải là số từ ${min.toLocaleString('vi-VN')} đến ${max.toLocaleString('vi-VN')}.` };
  }
  return { value: parsed };
}

export function normalizePhone(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  let phone = String(value).trim().replace(/[\s().-]/g, '');
  if (phone.startsWith('+84')) phone = `0${phone.slice(3)}`;
  else if (phone.startsWith('84')) phone = `0${phone.slice(2)}`;
  return phone;
}

export function isValidPhone(value, { optional = false } = {}) {
  if (optional && (value === null || value === undefined || value === '')) return true;
  return /^0\d{8,10}$/.test(normalizePhone(value));
}

export function isValidISODate(value, { optional = false } = {}) {
  if (optional && (value === null || value === undefined || value === '')) return true;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function validateDateRange(from, to) {
  if ((from && !isValidISODate(from)) || (to && !isValidISODate(to))) {
    return { error: 'Ngày bắt đầu hoặc ngày kết thúc không hợp lệ.' };
  }
  if (from && to && from > to) return { error: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.' };
  return { ok: true };
}

export function validateBooking(input) {
  if (!isRecord(input)) return { error: 'Dữ liệu yêu cầu không hợp lệ.' };
  const required = [
    ['customer_name', 120, 'Họ tên'],
    ['origin', 240, 'Điểm lấy hàng'],
    ['destination', 240, 'Điểm giao hàng'],
  ];
  const values = {};
  for (const [key, max, label] of required) {
    const result = text(input[key], max, label, true);
    if (result.error) return result;
    values[key] = result.value;
  }
  if (!isValidPhone(input.customer_phone)) return { error: 'Số điện thoại chưa đúng định dạng Việt Nam.' };
  values.customer_phone = normalizePhone(input.customer_phone);
  if (!isValidISODate(input.trip_date, { optional: true })) return { error: 'Ngày dự kiến không hợp lệ.' };
  values.trip_date = input.trip_date || '';
  for (const [key, max, label] of [
    ['cargo_type', 120, 'Loại hàng/dịch vụ'],
    ['cargo_weight', 80, 'Khối lượng'],
    ['desired_time', 120, 'Thời gian mong muốn'],
    ['customer_note', 1000, 'Ghi chú'],
  ]) {
    const result = optionalText(input[key], max, label);
    if (result.error) return result;
    values[key] = result.value;
  }
  return { values };
}

export function validateCustomer(input, current = null) {
  if (!isRecord(input)) return { error: 'Dữ liệu khách hàng không hợp lệ.' };
  const merged = { ...(current || {}), ...input };
  const name = text(merged.name, 120, 'Tên khách hàng', true);
  if (name.error) return name;
  if (!isValidPhone(merged.phone)) return { error: 'Số điện thoại chưa đúng định dạng Việt Nam.' };
  const company = optionalText(merged.company, 160, 'Tên công ty');
  const address = optionalText(merged.address, 240, 'Địa chỉ');
  const tags = optionalText(merged.tags, 240, 'Nhãn khách hàng');
  const notes = optionalText(merged.notes, 2000, 'Ghi chú khách hàng');
  for (const result of [company, address, tags, notes]) if (result.error) return result;
  return {
    values: {
      name: name.value,
      phone: normalizePhone(merged.phone),
      company: company.value,
      address: address.value,
      tags: tags.value,
      notes: notes.value,
    },
  };
}

export function validateVehicle(input, current = null) {
  if (!isRecord(input)) return { error: 'Dữ liệu xe không hợp lệ.' };
  const merged = { ...(current || {}), ...input };
  const plate = text(merged.plate_number, 20, 'Biển số xe', true);
  const name = text(merged.name, 100, 'Tên xe', true);
  const capacity = text(merged.capacity_label, 120, 'Tải trọng/loại xe', true);
  if (plate.error) return plate;
  if (name.error) return name;
  if (capacity.error) return capacity;
  const normalizedPlate = plate.value.toUpperCase().replace(/[\s.-]/g, '');
  if (!/^\d{2}[A-Z]{1,2}\d{4,6}$/.test(normalizedPlate)) {
    return { error: 'Biển số chưa đúng định dạng (ví dụ: 29E-54814 hoặc 51D-482.19).' };
  }
  const vehicleType = merged.vehicle_type || 'truck';
  if (!VEHICLE_TYPE_VALUES.includes(vehicleType)) return { error: 'Loại xe không hợp lệ.' };
  const status = merged.status || 'active';
  if (!VEHICLE_STATUS_VALUES.includes(status)) return { error: 'Trạng thái xe không hợp lệ.' };
  if (!isValidPhone(merged.driver_phone, { optional: true })) return { error: 'Số điện thoại tài xế chưa đúng định dạng.' };
  for (const [key, label] of [['registration_expiry', 'Ngày đăng kiểm'], ['insurance_expiry', 'Ngày bảo hiểm']]) {
    if (!isValidISODate(merged[key], { optional: true })) return { error: `${label} không hợp lệ.` };
  }
  const currentOdo = finiteInteger(merged.current_odo ?? 0, { label: 'ODO hiện tại', max: 1_000_000_000 });
  const nextOdo = finiteInteger(merged.next_maintenance_odo ?? 0, { label: 'ODO bảo dưỡng', max: 1_000_000_000 });
  if (currentOdo.error) return currentOdo;
  if (nextOdo.error) return nextOdo;
  const driverName = optionalText(merged.driver_name, 120, 'Tên tài xế');
  const notes = optionalText(merged.notes, 1000, 'Ghi chú xe');
  if (driverName.error) return driverName;
  if (notes.error) return notes;
  return {
    values: {
      plate_number: plate.value.toUpperCase().replace(/\s+/g, ''),
      name: name.value,
      vehicle_type: vehicleType,
      capacity_label: capacity.value,
      driver_name: driverName.value,
      driver_phone: normalizePhone(merged.driver_phone || ''),
      current_odo: currentOdo.value,
      next_maintenance_odo: nextOdo.value,
      registration_expiry: merged.registration_expiry || '',
      insurance_expiry: merged.insurance_expiry || '',
      status,
      notes: notes.value,
    },
  };
}

export function validateTrip(input, current = null, { today = null } = {}) {
  if (!isRecord(input)) return { error: 'Dữ liệu chuyến xe không hợp lệ.' };
  const merged = { ...(current || {}), ...input };
  const labels = [
    ['customer_name', 120, 'Tên khách hàng'],
    ['origin', 240, 'Điểm đi'],
    ['destination', 240, 'Điểm đến'],
  ];
  const values = {};
  for (const [key, max, label] of labels) {
    const result = text(merged[key], max, label, true);
    if (result.error) return result;
    values[key] = result.value;
  }
  if (!isValidPhone(merged.customer_phone)) return { error: 'Số điện thoại khách hàng chưa đúng định dạng Việt Nam.' };
  values.customer_phone = normalizePhone(merged.customer_phone);
  const dateValue = merged.trip_date || today;
  if (!isValidISODate(dateValue)) return { error: 'Ngày chạy chuyến không hợp lệ.' };
  values.trip_date = dateValue;
  for (const [key, max, label] of [
    ['cargo_type', 120, 'Loại hàng'], ['cargo_weight', 80, 'Khối lượng'],
    ['desired_time', 120, 'Thời gian mong muốn'], ['customer_note', 1000, 'Ghi chú khách hàng'],
    ['driver_name', 120, 'Tên tài xế'], ['owner_note', 1000, 'Ghi chú nội bộ'],
  ]) {
    const result = optionalText(merged[key], max, label);
    if (result.error) return result;
    values[key] = result.value;
  }
  const status = merged.status || 'completed';
  if (!TRIP_STATUS_VALUES.includes(status)) return { error: 'Trạng thái chuyến xe không hợp lệ.' };
  if (current?.status && !TRANSITIONS[current.status]?.includes(status)) {
    return { error: `Không thể chuyển chuyến từ trạng thái ${current.status} sang ${status}.` };
  }
  const paymentStatus = merged.payment_status || 'paid';
  if (!PAYMENT_STATUS_VALUES.includes(paymentStatus)) return { error: 'Trạng thái thanh toán không hợp lệ.' };
  const revenue = finiteInteger(merged.revenue ?? 0, { label: 'Doanh thu', max: MAX_MONEY });
  if (revenue.error) return revenue;
  const vehicleId = positiveId(merged.vehicle_id, 'Mã xe');
  if (vehicleId.error) return vehicleId;
  const customerId = positiveId(merged.customer_id, 'Mã khách hàng');
  if (customerId.error) return customerId;
  return {
    values: {
      ...values,
      customer_id: customerId.value,
      vehicle_id: vehicleId.value,
      status,
      revenue: revenue.value,
      payment_status: paymentStatus,
    },
  };
}

export function validateExpense(input, current = null, { today = null } = {}) {
  if (!isRecord(input)) return { error: 'Dữ liệu chi phí không hợp lệ.' };
  const merged = { ...(current || {}), ...input };
  const expenseDate = merged.expense_date || today;
  if (!isValidISODate(expenseDate)) return { error: 'Ngày chi phí không hợp lệ.' };
  const category = merged.category || '';
  if (!Object.hasOwn(EXPENSE_CATEGORY_MAP, category)) return { error: 'Danh mục chi phí không hợp lệ.' };
  const liters = finiteNumber(merged.fuel_liters, { label: 'Số lít', max: 1_000_000, optional: true });
  const unitPrice = finiteInteger(merged.fuel_unit_price, { label: 'Đơn giá nhiên liệu', max: MAX_MONEY, optional: true });
  const odo = finiteInteger(merged.odo_km, { label: 'ODO', max: 1_000_000_000, optional: true });
  if (liters.error) return liters;
  if (unitPrice.error) return unitPrice;
  if (odo.error) return odo;
  let amount = Number(merged.amount ?? 0);
  if ((!Number.isFinite(amount) || amount === 0) && liters.value > 0 && unitPrice.value > 0) amount = Math.round(liters.value * unitPrice.value);
  const checkedAmount = finiteInteger(amount, { label: 'Thành tiền', min: 1, max: MAX_MONEY });
  if (checkedAmount.error) return checkedAmount;
  const vehicleId = positiveId(merged.vehicle_id, 'Mã xe');
  if (vehicleId.error) return vehicleId;
  const tripId = positiveId(merged.trip_id, 'Mã chuyến');
  if (tripId.error) return tripId;
  const subcategory = optionalText(merged.subcategory, 120, 'Hạng mục chi tiết');
  const description = optionalText(merged.description, 1000, 'Mô tả');
  const vendor = optionalText(merged.vendor, 160, 'Nơi chi');
  for (const result of [subcategory, description, vendor]) if (result.error) return result;
  return {
    values: {
      expense_date: expenseDate,
      vehicle_id: vehicleId.value,
      trip_id: tripId.value,
      category,
      subcategory: subcategory.value,
      fuel_liters: liters.value,
      fuel_unit_price: unitPrice.value,
      odo_km: odo.value,
      amount: checkedAmount.value,
      description: description.value,
      vendor: vendor.value,
    },
  };
}
