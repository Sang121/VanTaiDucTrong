import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from 'xlsx';
import { db, initDatabase } from './db.js';
import { seedDatabaseIfEmpty } from './seed.js';
import { clearSessionCookie, requireAuth, sessionCookie, signToken, verifyPassword } from './auth.js';
import {
  COMPANY_INFO,
  EXPENSE_CATEGORY_MAP,
  PAYMENT_STATUSES,
  PUBLIC_SERVICES,
  REFERENCE_PRICING,
  TRIP_STATUSES,
} from '../shared/companyConfig.js';
import {
  isValidPhone,
  normalizePhone,
  validateBooking,
  validateCustomer,
  validateDateRange,
  validateExpense,
  validateTrip,
  validateVehicle,
  TRIP_STATUS_VALUES,
  PAYMENT_STATUS_VALUES,
} from '../shared/validation.js';
import { randomBytes, createHash } from 'node:crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadLocalEnvFile() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator < 1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadLocalEnvFile();
initDatabase();
seedDatabaseIfEmpty();

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(express.json({ limit: '64kb' }));
app.disable('x-powered-by');
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const rateBuckets = new Map();
function allowRateLimit(identity, limit, windowMs) {
  const now = Date.now();
  const bucket = rateBuckets.get(identity);
  if (!bucket || bucket.expiresAt <= now) {
    rateBuckets.set(identity, { count: 1, expiresAt: now + windowMs });
  } else {
    bucket.count += 1;
    if (bucket.count > limit) return false;
  }
  if (rateBuckets.size > 5000) {
    for (const [key, entry] of rateBuckets) if (entry.expiresAt <= now) rateBuckets.delete(key);
  }
  return true;
}

function isSameOriginRequest(req) {
  const origin = req.get('origin');
  if (!origin) return false;
  const expected = `${req.protocol}://${req.get('host')}`;
  if (origin === expected) return true;
  return process.env.NODE_ENV !== 'production' && origin === 'http://localhost:5173';
}

function rejectCrossOriginWrite(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isSameOriginRequest(req)) {
    return res.status(403).json({ error: 'Yêu cầu không hợp lệ.' });
  }
  next();
}

app.use('/api/admin', rejectCrossOriginWrite, requireAuth);

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function defaultRange() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const from = `${y}-${m}-01`;
  const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
  const to = `${y}-${m}-${String(lastDay).padStart(2, '0')}`;
  return { from, to };
}

function generateTrackingCode() {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(-2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = `DT-${yy}${mm}-${randomBytes(8).toString('hex').toUpperCase()}`;
    if (!db.prepare('SELECT id FROM trips WHERE tracking_code = ?').get(code)) return code;
  }
  throw new Error('Không thể tạo mã chuyến. Vui lòng thử lại.');
}

function upsertCustomerByPhone({ name, phone, note }) {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) return null;
  const existing = db
    .prepare("SELECT * FROM customers WHERE replace(replace(replace(phone, ' ', ''), '.', ''), '-', '') = ?")
    .get(cleanPhone);
  if (existing) {
    return existing.id;
  }
  const res = db
    .prepare(
      `INSERT INTO customers (name, phone, tags, notes) VALUES (?, ?, ?, ?)`
    )
    .run(name.trim(), phone.trim(), 'Khách mới', note ? `Yêu cầu đầu tiên: ${note}` : '');
  return res.lastInsertRowid;
}

// ==========================================
// 1. PUBLIC PORTAL ENDPOINTS
// ==========================================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: COMPANY_INFO.name, timestamp: new Date().toISOString() });
});

app.get('/api/public/info', (_req, res) => {
  const vehicleStats = db
    .prepare("SELECT COUNT(*) as vehicles_count FROM vehicles WHERE status = 'active'")
    .get();

  const stats = db
    .prepare(
      `SELECT
         COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_trips,
         COUNT(DISTINCT customer_id) as served_customers
       FROM trips`
    )
    .get();

  const settings = companySettingsRow();
  res.json({
    company: {
      ...COMPANY_INFO,
      ...settings,
      shortName: settings.short_name,
      workingHours: settings.working_hours,
      taxCode: settings.tax_code,
    },
    services: PUBLIC_SERVICES,
    pricing: REFERENCE_PRICING,
    stats: {
      completedTrips: stats?.completed_trips || 0,
      vehiclesCount: vehicleStats?.vehicles_count || 0,
    },
  });
});

app.post('/api/public/bookings', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!allowRateLimit(`booking:${ip}`, 12, 10 * 60 * 1000)) {
    return res.status(429).json({ error: 'Bạn gửi yêu cầu quá nhanh. Vui lòng chờ ít phút rồi thử lại.' });
  }
  const checked = validateBooking(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const booking = checked.values;
  const trackingCode = generateTrackingCode();
  const customerId = upsertCustomerByPhone({
    name: booking.customer_name,
    phone: booking.customer_phone,
    note: booking.customer_note,
  });
  const result = db.prepare(`INSERT INTO trips (
    tracking_code, customer_id, customer_name, customer_phone,
    origin, destination, cargo_type, cargo_weight, desired_time,
    customer_note, trip_date, status, revenue, payment_status, source
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 'unpaid', 'web')`).run(
    trackingCode, customerId, booking.customer_name, booking.customer_phone,
    booking.origin, booking.destination, booking.cargo_type, booking.cargo_weight,
    booking.desired_time, booking.customer_note, booking.trip_date || todayISO()
  );
  const created = db.prepare('SELECT * FROM trips WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({
    message: 'Đã tiếp nhận yêu cầu. Doanh nghiệp sẽ liên hệ để xác nhận lịch và báo giá.',
    booking: {
      id: created.id, tracking_code: created.tracking_code, status: created.status,
      origin: created.origin, destination: created.destination, trip_date: created.trip_date,
      created_at: created.created_at,
    },
  });
});

app.post('/api/public/track', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!allowRateLimit(`track:${ip}`, 20, 15 * 60 * 1000)) {
    return res.status(429).json({ error: 'Bạn tra cứu quá nhiều lần. Vui lòng chờ 15 phút rồi thử lại.' });
  }
  const code = typeof req.body?.tracking_code === 'string' ? req.body.tracking_code.trim().toUpperCase() : '';
  const phone = normalizePhone(req.body?.customer_phone);
  if (!/^DT-\d{4}-[A-Z0-9]{3,32}$/.test(code) || !isValidPhone(phone)) {
    return res.status(400).json({ error: 'Vui lòng nhập mã chuyến và số điện thoại đã dùng để đặt chuyến.' });
  }
  const trip = db.prepare(`SELECT t.tracking_code, t.trip_date, t.status, t.origin, t.destination
    FROM trips t WHERE UPPER(t.tracking_code) = ?
    AND replace(replace(replace(replace(replace(t.customer_phone, ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') = ?
    LIMIT 1`).get(code, phone);
  if (!trip) return res.json({ query: code, results: [] });
  return res.json({ query: code, results: [{ ...trip, status_label: TRIP_STATUSES[trip.status]?.label || trip.status }] });
});

// ==========================================
// 2. AUTHENTICATION ENDPOINTS
// ==========================================

app.post('/api/auth/login', rejectCrossOriginWrite, (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' });
  }
  if (username.length > 120 || password.length > 256) {
    return res.status(400).json({ error: 'Tên đăng nhập hoặc mật khẩu vượt quá giới hạn cho phép.' });
  }
  if (typeof process.env.AUTH_SECRET !== 'string' || Buffer.byteLength(process.env.AUTH_SECRET, 'utf8') < 32) {
    return res.status(503).json({ error: 'Cấu hình AUTH_SECRET chưa hợp lệ (cần ít nhất 32 ký tự). Vui lòng cấu hình máy chủ.' });
  }
  const clientIp = req.ip || 'unknown';
  const normalizedUsername = username.trim().toLowerCase();
  const identityHash = createHash('sha256').update(`${clientIp}:${normalizedUsername}`).digest('hex');
  if (!allowRateLimit(`login-ip:${clientIp}`, 40, 60 * 60 * 1000) || !allowRateLimit(`login-user:${identityHash}`, 5, 15 * 60 * 1000)) {
    return res.status(429).json({ error: 'Quá nhiều lần đăng nhập không thành công. Vui lòng thử lại sau.' });
  }
  const user = db.prepare('SELECT * FROM users WHERE lower(username) = ?').get(normalizedUsername);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Sai tên đăng nhập hoặc mật khẩu.' });
  }
  if (user.role !== 'owner') return res.status(403).json({ error: 'Tài khoản không có quyền quản trị.' });
  const token = signToken({ id: user.id, username: user.username, full_name: user.full_name, role: user.role });
  return res.status(200).setHeader('Set-Cookie', sessionCookie(token)).json({
    user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role },
  });
});

app.post('/api/auth/logout', rejectCrossOriginWrite, (_req, res) => {
  res.setHeader('Set-Cookie', clearSessionCookie());
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ user: req.user });
});

// ==========================================
// 3. ADMIN DASHBOARD & ANALYTICS
// ==========================================

function computeVehicleAlerts() {
  const vehicles = db.prepare("SELECT * FROM vehicles WHERE status != 'inactive'").all();
  const alerts = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const v of vehicles) {
    // 1. Cảnh báo ODO bảo dưỡng
    if (v.next_maintenance_odo > 0 && v.current_odo > 0) {
      const remainingKm = v.next_maintenance_odo - v.current_odo;
      if (remainingKm <= 1000) {
        alerts.push({
          id: `odo-${v.id}`,
          vehicle_id: v.id,
          plate_number: v.plate_number,
          vehicle_name: v.name,
          type: 'maintenance_odo',
          severity: remainingKm <= 0 ? 'high' : 'medium',
          title:
            remainingKm <= 0
              ? `Quá hạn bảo dưỡng ${Math.abs(remainingKm).toLocaleString('vi-VN')} km`
              : `Sắp đến hạn bảo dưỡng (còn ${remainingKm.toLocaleString('vi-VN')} km)`,
          detail: `ODO hiện tại: ${v.current_odo.toLocaleString('vi-VN')} km / Mốc: ${v.next_maintenance_odo.toLocaleString('vi-VN')} km`,
        });
      }
    }

    // 2. Cảnh báo đăng kiểm
    if (v.registration_expiry) {
      const exp = new Date(v.registration_expiry);
      const daysLeft = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 30) {
        alerts.push({
          id: `reg-${v.id}`,
          vehicle_id: v.id,
          plate_number: v.plate_number,
          vehicle_name: v.name,
          type: 'registration',
          severity: daysLeft <= 7 ? 'high' : 'medium',
          title:
            daysLeft < 0
              ? `Đã hết hạn đăng kiểm ${Math.abs(daysLeft)} ngày`
              : daysLeft === 0
              ? 'Hết hạn đăng kiểm hôm nay'
              : `Sắp hết hạn đăng kiểm (còn ${daysLeft} ngày)`,
          detail: `Hạn đăng kiểm: ${v.registration_expiry}`,
        });
      }
    }

    // 3. Cảnh báo bảo hiểm
    if (v.insurance_expiry) {
      const exp = new Date(v.insurance_expiry);
      const daysLeft = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 30) {
        alerts.push({
          id: `ins-${v.id}`,
          vehicle_id: v.id,
          plate_number: v.plate_number,
          vehicle_name: v.name,
          type: 'insurance',
          severity: daysLeft <= 7 ? 'high' : 'medium',
          title:
            daysLeft < 0
              ? `Đã hết hạn bảo hiểm ${Math.abs(daysLeft)} ngày`
              : `Sắp hết hạn bảo hiểm (còn ${daysLeft} ngày)`,
          detail: `Hạn bảo hiểm: ${v.insurance_expiry}`,
        });
      }
    }
  }

  return alerts;
}

const COMPANY_SETTING_FIELDS = [
  'name', 'short_name', 'slogan', 'service_area', 'hotline', 'phone_secondary',
  'zalo', 'email', 'address', 'working_hours', 'tax_code',
];

function companySettingsRow() {
  return db.prepare('SELECT * FROM company_settings WHERE id = 1').get() || {
    id: 1,
    name: COMPANY_INFO.name,
    short_name: COMPANY_INFO.shortName || '',
    slogan: COMPANY_INFO.slogan || '',
    service_area: COMPANY_INFO.service_area || '',
    hotline: COMPANY_INFO.hotline,
    phone_secondary: COMPANY_INFO.phone_secondary || '',
    zalo: COMPANY_INFO.zalo || '',
    email: COMPANY_INFO.email || '',
    address: COMPANY_INFO.address,
    working_hours: COMPANY_INFO.working_hours || '',
    tax_code: COMPANY_INFO.tax_code || '',
  };
}

function normalizeCompanySettings(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { error: 'Dữ liệu cài đặt không hợp lệ.' };
  const values = Object.fromEntries(COMPANY_SETTING_FIELDS.map((key) => [
    key,
    typeof body[key] === 'string' || typeof body[key] === 'number' ? String(body[key]).trim() : '',
  ]));
  if (!values.name || !values.hotline || !values.address) {
    return { error: 'Tên doanh nghiệp, số điện thoại chính và địa chỉ là bắt buộc.' };
  }
  const limits = { name: 120, short_name: 80, slogan: 180, service_area: 160, hotline: 40,
    phone_secondary: 40, zalo: 80, email: 120, address: 240, working_hours: 120, tax_code: 40 };
  for (const [key, max] of Object.entries(limits)) {
    if (values[key].length > max) return { error: `Trường ${key} vượt quá ${max} ký tự.` };
  }
  if (!isValidPhone(values.hotline) || !isValidPhone(values.phone_secondary, { optional: true })) {
    return { error: 'Số điện thoại doanh nghiệp chưa đúng định dạng Việt Nam.' };
  }
  if (values.email) {
    const parts = values.email.split('@');
    if (parts.length !== 2 || !parts[0] || !parts[1].includes('.') || parts[1].startsWith('.') || parts[1].endsWith('.')) {
      return { error: 'Email doanh nghiệp chưa đúng định dạng.' };
    }
  }
  return { values };
}

app.get('/api/admin/settings', requireAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ settings: companySettingsRow() });
});

app.put('/api/admin/settings', requireAuth, (req, res) => {
  const checked = normalizeCompanySettings(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const values = checked.values;
  db.prepare(`INSERT INTO company_settings (
    id, name, short_name, slogan, service_area, hotline, phone_secondary, zalo, email,
    address, working_hours, tax_code, updated_at
  ) VALUES (1, @name, @short_name, @slogan, @service_area, @hotline, @phone_secondary, @zalo, @email,
    @address, @working_hours, @tax_code, datetime('now', 'localtime'))
  ON CONFLICT(id) DO UPDATE SET
    name=excluded.name, short_name=excluded.short_name, slogan=excluded.slogan,
    service_area=excluded.service_area, hotline=excluded.hotline,
    phone_secondary=excluded.phone_secondary, zalo=excluded.zalo, email=excluded.email,
    address=excluded.address, working_hours=excluded.working_hours,
    tax_code=excluded.tax_code, updated_at=datetime('now', 'localtime')`).run(values);
  res.json({ settings: companySettingsRow() });
});

app.get('/api/admin/dashboard', requireAuth, (req, res) => {
  const def = defaultRange();
  const from = req.query.from || def.from;
  const to = req.query.to || def.to;
  const dateCheck = validateDateRange(from, to);
  if (dateCheck.error) return res.status(400).json({ error: dateCheck.error });

  const tripAgg = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status != 'cancelled' THEN revenue ELSE 0 END), 0) as total_revenue,
         COALESCE(SUM(CASE WHEN status != 'cancelled' AND payment_status = 'paid' THEN revenue ELSE 0 END), 0) as collected_revenue,
         COALESCE(SUM(CASE WHEN status != 'cancelled' AND payment_status = 'unpaid' THEN revenue ELSE 0 END), 0) as unpaid_revenue,
         COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_trips,
         COUNT(CASE WHEN status = 'in_transit' THEN 1 END) as in_transit_trips,
         COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_trips,
         COUNT(CASE WHEN status != 'cancelled' THEN 1 END) as active_trips
       FROM trips
       WHERE trip_date BETWEEN ? AND ?`
    )
    .get(from, to);

  // Also check all-time pending web requests so owner never misses new orders outside date filter
  const allPendingCount = db
    .prepare("SELECT COUNT(*) as c FROM trips WHERE status = 'pending'")
    .get().c;

  const expenseAgg = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) as total_expense
       FROM expenses
       WHERE expense_date BETWEEN ? AND ?`
    )
    .get(from, to);

  const expenseByCategory = db
    .prepare(
      `SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
       FROM expenses
       WHERE expense_date BETWEEN ? AND ?
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(from, to)
    .map((row) => ({
      ...row,
      label: EXPENSE_CATEGORY_MAP[row.category]?.label || row.category,
      color: EXPENSE_CATEGORY_MAP[row.category]?.color || '#64748b',
    }));

  // Build daily series comparing Revenue vs Expense
  const revByDay = db
    .prepare(
      `SELECT trip_date as date, COALESCE(SUM(revenue), 0) as revenue
       FROM trips
       WHERE status != 'cancelled' AND trip_date BETWEEN ? AND ?
       GROUP BY trip_date`
    )
    .all(from, to);

  const expByDay = db
    .prepare(
      `SELECT expense_date as date, COALESCE(SUM(amount), 0) as expense
       FROM expenses
       WHERE expense_date BETWEEN ? AND ?
       GROUP BY expense_date`
    )
    .all(from, to);

  const dayMap = new Map();
  for (const r of revByDay) {
    dayMap.set(r.date, { date: r.date, revenue: r.revenue, expense: 0 });
  }
  for (const e of expByDay) {
    const cur = dayMap.get(e.date) || { date: e.date, revenue: 0, expense: 0 };
    cur.expense = e.expense;
    dayMap.set(e.date, cur);
  }
  const chartSeries = Array.from(dayMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      ...d,
      profit: d.revenue - d.expense,
      label: d.date.slice(8, 10) + '/' + d.date.slice(5, 7),
    }));

  const recentTrips = db
    .prepare(
      `SELECT t.*, v.plate_number, v.name as vehicle_name
       FROM trips t
       LEFT JOIN vehicles v ON t.vehicle_id = v.id
       ORDER BY
         CASE t.status WHEN 'pending' THEN 0 WHEN 'in_transit' THEN 1 ELSE 2 END,
         t.trip_date DESC, t.id DESC
       LIMIT 8`
    )
    .all();

  const totalRevenue = tripAgg?.total_revenue || 0;
  const totalExpense = expenseAgg?.total_expense || 0;

  res.json({
    range: { from, to },
    kpis: {
      totalRevenue,
      collectedRevenue: tripAgg?.collected_revenue || 0,
      unpaidRevenue: tripAgg?.unpaid_revenue || 0,
      totalExpense,
      netProfit: totalRevenue - totalExpense,
      completedTrips: tripAgg?.completed_trips || 0,
      inTransitTrips: tripAgg?.in_transit_trips || 0,
      pendingTrips: tripAgg?.pending_trips || 0,
      allPendingCount,
      activeTrips: tripAgg?.active_trips || 0,
    },
    chartSeries,
    expenseByCategory,
    alerts: computeVehicleAlerts(),
    recentTrips,
  });
});

// ==========================================
// 4. VEHICLES ENDPOINTS
// ==========================================

app.get('/api/admin/vehicles', requireAuth, (_req, res) => {
  const vehicles = db.prepare('SELECT * FROM vehicles ORDER BY id ASC').all();
  res.json({ vehicles });
});

app.post('/api/admin/vehicles', requireAuth, (req, res) => {
  const checked = validateVehicle(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.values;
  const canonicalPlate = v.plate_number.toUpperCase().replace(/[\s.-]/g, '');
  const duplicate = db.prepare(`SELECT id FROM vehicles
    WHERE replace(replace(replace(upper(plate_number), '-', ''), '.', ''), ' ', '') = ?`).get(canonicalPlate);
  if (duplicate) return res.status(409).json({ error: 'Biển số xe này đã tồn tại trong hệ thống.' });
  try {
    const result = db.prepare(`INSERT INTO vehicles (
      plate_number, name, vehicle_type, capacity_label, driver_name, driver_phone,
      current_odo, next_maintenance_odo, registration_expiry, insurance_expiry, status, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      v.plate_number, v.name, v.vehicle_type, v.capacity_label, v.driver_name, v.driver_phone,
      v.current_odo, v.next_maintenance_odo, v.registration_expiry, v.insurance_expiry, v.status, v.notes
    );
    const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ vehicle });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: 'Biển số xe này đã tồn tại trong hệ thống.' });
    throw err;
  }
});

app.put('/api/admin/vehicles/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã xe không hợp lệ.' });
  const existing = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy xe.' });
  const checked = validateVehicle(req.body, existing);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.values;
  const canonicalPlate = v.plate_number.toUpperCase().replace(/[\s.-]/g, '');
  const duplicate = db.prepare(`SELECT id FROM vehicles WHERE id != ?
    AND replace(replace(replace(upper(plate_number), '-', ''), '.', ''), ' ', '') = ?`).get(id, canonicalPlate);
  if (duplicate) return res.status(409).json({ error: 'Biển số xe này đã tồn tại trong hệ thống.' });
  try {
    db.prepare(`UPDATE vehicles SET plate_number=?, name=?, vehicle_type=?, capacity_label=?,
      driver_name=?, driver_phone=?, current_odo=?, next_maintenance_odo=?, registration_expiry=?,
      insurance_expiry=?, status=?, notes=? WHERE id=?`).run(
      v.plate_number, v.name, v.vehicle_type, v.capacity_label, v.driver_name, v.driver_phone,
      v.current_odo, v.next_maintenance_odo, v.registration_expiry, v.insurance_expiry, v.status, v.notes, id
    );
    return res.json({ vehicle: db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: 'Biển số xe này đã tồn tại trong hệ thống.' });
    throw err;
  }
});

app.delete('/api/admin/vehicles/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã xe không hợp lệ.' });
  db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==========================================
// 5. CUSTOMERS & MINI-CRM ENDPOINTS
// ==========================================

app.get('/api/admin/customers', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const tag = String(req.query.tag || '').trim().toLowerCase();

  let customers = db
    .prepare(
      `SELECT c.*,
              COUNT(CASE WHEN t.status != 'cancelled' THEN 1 END) as trip_count,
              COALESCE(SUM(CASE WHEN t.status != 'cancelled' THEN t.revenue ELSE 0 END), 0) as total_revenue,
              COALESCE(SUM(CASE WHEN t.status != 'cancelled' AND t.payment_status = 'unpaid' THEN t.revenue ELSE 0 END), 0) as unpaid_amount,
              MAX(t.trip_date) as last_trip_date
       FROM customers c
       LEFT JOIN trips t ON t.customer_id = c.id
       GROUP BY c.id
       ORDER BY
         CASE WHEN unpaid_amount > 0 THEN 0 ELSE 1 END,
         total_revenue DESC, c.id DESC`
    )
    .all();

  if (q) {
    customers = customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q) ||
        c.tags.toLowerCase().includes(q)
    );
  }
  if (tag) {
    customers = customers.filter((c) => c.tags.toLowerCase().includes(tag));
  }

  res.json({ customers });
});

app.get('/api/admin/customers/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã khách hàng không hợp lệ.' });
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!customer) return res.status(404).json({ error: 'Không tìm thấy khách hàng.' });

  const trips = db
    .prepare(
      `SELECT t.*, v.plate_number, v.name as vehicle_name
       FROM trips t
       LEFT JOIN vehicles v ON t.vehicle_id = v.id
       WHERE t.customer_id = ?
       ORDER BY t.trip_date DESC, t.id DESC`
    )
    .all(id);

  res.json({ customer, trips });
});

app.post('/api/admin/customers', requireAuth, (req, res) => {
  const checked = validateCustomer(req.body);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.values;
  const duplicate = db.prepare(`SELECT id FROM customers
    WHERE replace(replace(replace(replace(replace(phone, ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') = ?`).get(v.phone);
  if (duplicate) return res.status(409).json({ error: 'Số điện thoại khách hàng này đã tồn tại.' });
  try {
    const result = db.prepare(`INSERT INTO customers (name, phone, company, address, tags, notes)
      VALUES (?, ?, ?, ?, ?, ?)`).run(v.name, v.phone, v.company, v.address, v.tags, v.notes);
    return res.status(201).json({ customer: db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid) });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: 'Số điện thoại khách hàng này đã tồn tại.' });
    throw err;
  }
});

app.put('/api/admin/customers/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã khách hàng không hợp lệ.' });
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy khách hàng.' });
  const checked = validateCustomer(req.body, existing);
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.values;
  const duplicate = db.prepare(`SELECT id FROM customers WHERE id != ?
    AND replace(replace(replace(replace(replace(phone, ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') = ?`).get(id, v.phone);
  if (duplicate) return res.status(409).json({ error: 'Số điện thoại bị trùng với khách hàng khác.' });
  try {
    db.prepare(`UPDATE customers SET name=?, phone=?, company=?, address=?, tags=?, notes=?,
      updated_at=datetime('now', 'localtime') WHERE id=?`).run(
      v.name, v.phone, v.company, v.address, v.tags, v.notes, id
    );
    return res.json({ customer: db.prepare('SELECT * FROM customers WHERE id = ?').get(id) });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) return res.status(409).json({ error: 'Số điện thoại bị trùng với khách hàng khác.' });
    throw err;
  }
});

app.delete('/api/admin/customers/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã khách hàng không hợp lệ.' });
  db.prepare('DELETE FROM customers WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==========================================
// 6. TRIPS & REVENUE ENDPOINTS
// ==========================================

app.get('/api/admin/trips', requireAuth, (req, res) => {
  const { from, to, status, payment_status, vehicle_id, q } = req.query;
  const dateCheck = validateDateRange(from, to);
  if (dateCheck.error || Boolean(from) !== Boolean(to)) return res.status(400).json({ error: dateCheck.error || 'Vui lòng chọn cả ngày bắt đầu và ngày kết thúc.' });
  if (status && status !== 'all' && !TRIP_STATUS_VALUES.includes(status)) return res.status(400).json({ error: 'Trạng thái chuyến không hợp lệ.' });
  if (payment_status && payment_status !== 'all' && !PAYMENT_STATUS_VALUES.includes(payment_status)) return res.status(400).json({ error: 'Trạng thái thanh toán không hợp lệ.' });
  const vehicleId = vehicle_id && vehicle_id !== 'all' ? Number(vehicle_id) : null;
  if (vehicle_id && vehicle_id !== 'all' && (!Number.isSafeInteger(vehicleId) || vehicleId <= 0)) return res.status(400).json({ error: 'Mã xe không hợp lệ.' });
  const conditions = [];
  const params = [];

  if (from && to) {
    conditions.push('t.trip_date BETWEEN ? AND ?');
    params.push(from, to);
  }
  if (status && status !== 'all') {
    conditions.push('t.status = ?');
    params.push(status);
  }
  if (payment_status && payment_status !== 'all') {
    conditions.push('t.payment_status = ?');
    params.push(payment_status);
  }
  if (vehicleId) {
    conditions.push('t.vehicle_id = ?');
    params.push(vehicleId);
  }

  const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  let trips = db
    .prepare(
      `SELECT t.*, v.plate_number, v.name as vehicle_name, c.company as customer_company
       FROM trips t
       LEFT JOIN vehicles v ON t.vehicle_id = v.id
       LEFT JOIN customers c ON t.customer_id = c.id
       ${whereClause}
       ORDER BY t.trip_date DESC, t.id DESC`
    )
    .all(...params);

  if (q && String(q).trim()) {
    const term = String(q).trim().toLowerCase();
    trips = trips.filter(
      (t) =>
        t.tracking_code.toLowerCase().includes(term) ||
        t.customer_name.toLowerCase().includes(term) ||
        t.customer_phone.toLowerCase().includes(term) ||
        t.origin.toLowerCase().includes(term) ||
        t.destination.toLowerCase().includes(term) ||
        (t.driver_name || '').toLowerCase().includes(term) ||
        (t.plate_number || '').toLowerCase().includes(term)
    );
  }

  res.json({ trips });
});

app.post('/api/admin/trips', requireAuth, (req, res) => {
  const checked = validateTrip(req.body, null, { today: todayISO() });
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.values;
  let customerId = v.customer_id;
  if (customerId) {
    const customer = db.prepare('SELECT id, phone FROM customers WHERE id = ?').get(customerId);
    if (!customer) return res.status(400).json({ error: 'Khách hàng đã chọn không tồn tại.' });
    if (normalizePhone(customer.phone) !== v.customer_phone) return res.status(400).json({ error: 'Số điện thoại không khớp khách hàng đã chọn.' });
  } else {
    customerId = upsertCustomerByPhone({ name: v.customer_name, phone: v.customer_phone, note: '' });
  }
  let driverName = v.driver_name;
  if (v.vehicle_id) {
    const vehicle = db.prepare('SELECT driver_name FROM vehicles WHERE id = ?').get(v.vehicle_id);
    if (!vehicle) return res.status(400).json({ error: 'Xe được chọn không tồn tại.' });
    if (!driverName) driverName = vehicle.driver_name || '';
  }
  const trackingCode = generateTrackingCode();
  const result = db.prepare(`INSERT INTO trips (
    tracking_code, customer_id, customer_name, customer_phone, origin, destination,
    cargo_type, cargo_weight, desired_time, customer_note, vehicle_id, driver_name,
    trip_date, status, revenue, payment_status, owner_note, source
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin')`).run(
    trackingCode, customerId, v.customer_name, v.customer_phone, v.origin, v.destination,
    v.cargo_type, v.cargo_weight, v.desired_time, v.customer_note, v.vehicle_id, driverName,
    v.trip_date, v.status, v.revenue, v.payment_status, v.owner_note
  );
  const created = db.prepare(`SELECT t.*, v.plate_number, v.name as vehicle_name
    FROM trips t LEFT JOIN vehicles v ON t.vehicle_id = v.id WHERE t.id = ?`).get(result.lastInsertRowid);
  return res.status(201).json({ trip: created });
});

app.put('/api/admin/trips/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã chuyến xe không hợp lệ.' });
  const existing = db.prepare('SELECT * FROM trips WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy chuyến xe.' });
  const checked = validateTrip(req.body, existing, { today: todayISO() });
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.values;
  let driverName = v.driver_name;
  if (v.vehicle_id) {
    const vehicle = db.prepare('SELECT driver_name FROM vehicles WHERE id = ?').get(v.vehicle_id);
    if (!vehicle) return res.status(400).json({ error: 'Xe được chọn không tồn tại.' });
    if (req.body?.driver_name === undefined && req.body?.vehicle_id !== undefined) driverName = vehicle.driver_name || '';
  }
  db.prepare(`UPDATE trips SET customer_name=?, customer_phone=?, origin=?, destination=?,
    cargo_type=?, cargo_weight=?, desired_time=?, customer_note=?, vehicle_id=?, driver_name=?,
    trip_date=?, status=?, revenue=?, payment_status=?, owner_note=?, updated_at=datetime('now', 'localtime')
    WHERE id=?`).run(
    v.customer_name, v.customer_phone, v.origin, v.destination, v.cargo_type, v.cargo_weight,
    v.desired_time, v.customer_note, v.vehicle_id, driverName, v.trip_date, v.status,
    v.revenue, v.payment_status, v.owner_note, id
  );
  const updated = db.prepare(`SELECT t.*, v.plate_number, v.name as vehicle_name
    FROM trips t LEFT JOIN vehicles v ON t.vehicle_id = v.id WHERE t.id = ?`).get(id);
  return res.json({ trip: updated });
});

app.delete('/api/admin/trips/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã chuyến xe không hợp lệ.' });
  db.prepare('DELETE FROM trips WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==========================================
// 7. EXPENSES ENDPOINTS
// ==========================================

app.get('/api/admin/expenses', requireAuth, (req, res) => {
  const { from, to, vehicle_id, category, q } = req.query;
  const dateCheck = validateDateRange(from, to);
  if (dateCheck.error || Boolean(from) !== Boolean(to)) return res.status(400).json({ error: dateCheck.error || 'Vui lòng chọn cả ngày bắt đầu và ngày kết thúc.' });
  const vehicleId = vehicle_id && vehicle_id !== 'all' ? Number(vehicle_id) : null;
  if (vehicle_id && vehicle_id !== 'all' && (!Number.isSafeInteger(vehicleId) || vehicleId <= 0)) return res.status(400).json({ error: 'Mã xe không hợp lệ.' });
  if (category && category !== 'all' && !Object.hasOwn(EXPENSE_CATEGORY_MAP, category)) return res.status(400).json({ error: 'Danh mục chi phí không hợp lệ.' });
  const conditions = [];
  const params = [];

  if (from && to) {
    conditions.push('e.expense_date BETWEEN ? AND ?');
    params.push(from, to);
  }
  if (vehicleId) {
    conditions.push('e.vehicle_id = ?');
    params.push(vehicleId);
  }
  if (category && category !== 'all') {
    conditions.push('e.category = ?');
    params.push(category);
  }

  const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  let expenses = db
    .prepare(
      `SELECT e.*, v.plate_number, v.name as vehicle_name, t.tracking_code
       FROM expenses e
       LEFT JOIN vehicles v ON e.vehicle_id = v.id
       LEFT JOIN trips t ON e.trip_id = t.id
       ${whereClause}
       ORDER BY e.expense_date DESC, e.id DESC`
    )
    .all(...params);

  if (q && String(q).trim()) {
    const term = String(q).trim().toLowerCase();
    expenses = expenses.filter(
      (e) =>
        e.description.toLowerCase().includes(term) ||
        e.subcategory.toLowerCase().includes(term) ||
        e.vendor.toLowerCase().includes(term) ||
        (e.plate_number || '').toLowerCase().includes(term)
    );
  }

  res.json({ expenses });
});

app.post('/api/admin/expenses', requireAuth, (req, res) => {
  const checked = validateExpense(req.body, null, { today: todayISO() });
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.values;
  if (v.vehicle_id && !db.prepare('SELECT id FROM vehicles WHERE id = ?').get(v.vehicle_id)) {
    return res.status(400).json({ error: 'Xe được chọn không tồn tại.' });
  }
  if (v.trip_id && !db.prepare('SELECT id FROM trips WHERE id = ?').get(v.trip_id)) {
    return res.status(400).json({ error: 'Chuyến xe được chọn không tồn tại.' });
  }
  const result = db.prepare(`INSERT INTO expenses (
    expense_date, vehicle_id, trip_id, category, subcategory, fuel_liters,
    fuel_unit_price, odo_km, amount, description, vendor
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    v.expense_date, v.vehicle_id, v.trip_id, v.category, v.subcategory,
    v.fuel_liters, v.fuel_unit_price, v.odo_km, v.amount, v.description, v.vendor
  );
  if (v.vehicle_id && v.odo_km !== null) {
    const vehicle = db.prepare('SELECT current_odo FROM vehicles WHERE id = ?').get(v.vehicle_id);
    if (vehicle && v.odo_km > vehicle.current_odo) db.prepare('UPDATE vehicles SET current_odo = ? WHERE id = ?').run(v.odo_km, v.vehicle_id);
  }
  const created = db.prepare(`SELECT e.*, v.plate_number, v.name as vehicle_name
    FROM expenses e LEFT JOIN vehicles v ON e.vehicle_id = v.id WHERE e.id = ?`).get(result.lastInsertRowid);
  return res.status(201).json({ expense: created });
});

app.put('/api/admin/expenses/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã chi phí không hợp lệ.' });
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Không tìm thấy khoản chi phí.' });
  const checked = validateExpense(req.body, existing, { today: todayISO() });
  if (checked.error) return res.status(400).json({ error: checked.error });
  const v = checked.values;
  if (v.vehicle_id && !db.prepare('SELECT id FROM vehicles WHERE id = ?').get(v.vehicle_id)) {
    return res.status(400).json({ error: 'Xe được chọn không tồn tại.' });
  }
  if (v.trip_id && !db.prepare('SELECT id FROM trips WHERE id = ?').get(v.trip_id)) {
    return res.status(400).json({ error: 'Chuyến xe được chọn không tồn tại.' });
  }
  db.prepare(`UPDATE expenses SET expense_date=?, vehicle_id=?, trip_id=?, category=?, subcategory=?,
    fuel_liters=?, fuel_unit_price=?, odo_km=?, amount=?, description=?, vendor=? WHERE id=?`).run(
    v.expense_date, v.vehicle_id, v.trip_id, v.category, v.subcategory, v.fuel_liters,
    v.fuel_unit_price, v.odo_km, v.amount, v.description, v.vendor, id
  );
  if (v.vehicle_id && v.odo_km !== null) {
    const vehicle = db.prepare('SELECT current_odo FROM vehicles WHERE id = ?').get(v.vehicle_id);
    if (vehicle && v.odo_km > vehicle.current_odo) db.prepare('UPDATE vehicles SET current_odo = ? WHERE id = ?').run(v.odo_km, v.vehicle_id);
  }
  const updated = db.prepare(`SELECT e.*, v.plate_number, v.name as vehicle_name
    FROM expenses e LEFT JOIN vehicles v ON e.vehicle_id = v.id WHERE e.id = ?`).get(id);
  return res.json({ expense: updated });
});

app.delete('/api/admin/expenses/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'Mã chi phí không hợp lệ.' });
  db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==========================================
// 8. REPORTS & CSV / EXCEL EXPORT
// ==========================================

function buildReportData(from, to) {
  const trips = db
    .prepare(
      `SELECT t.*, v.plate_number, v.name as vehicle_name
       FROM trips t
       LEFT JOIN vehicles v ON t.vehicle_id = v.id
       WHERE t.trip_date BETWEEN ? AND ?
       ORDER BY t.trip_date DESC, t.id DESC`
    )
    .all(from, to);

  const expenses = db
    .prepare(
      `SELECT e.*, v.plate_number, v.name as vehicle_name
       FROM expenses e
       LEFT JOIN vehicles v ON e.vehicle_id = v.id
       WHERE e.expense_date BETWEEN ? AND ?
       ORDER BY e.expense_date DESC, e.id DESC`
    )
    .all(from, to);

  const vehicles = db.prepare('SELECT * FROM vehicles ORDER BY id ASC').all();

  const activeTrips = trips.filter((t) => t.status !== 'cancelled');
  const totalRevenue = activeTrips.reduce((s, t) => s + (t.revenue || 0), 0);
  const collectedRevenue = activeTrips
    .filter((t) => t.payment_status === 'paid')
    .reduce((s, t) => s + (t.revenue || 0), 0);
  const unpaidRevenue = totalRevenue - collectedRevenue;
  const totalExpense = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const netProfit = totalRevenue - totalExpense;

  // Hiệu quả từng xe
  const vehiclePerformance = vehicles.map((v) => {
    const vTrips = activeTrips.filter((t) => t.vehicle_id === v.id);
    const vExpenses = expenses.filter((e) => e.vehicle_id === v.id);
    const vRev = vTrips.reduce((s, t) => s + (t.revenue || 0), 0);
    const vFuel = vExpenses.filter((e) => e.category === 'fuel').reduce((s, e) => s + e.amount, 0);
    const vMaint = vExpenses.filter((e) => e.category === 'maintenance').reduce((s, e) => s + e.amount, 0);
    const vOther = vExpenses
      .filter((e) => e.category !== 'fuel' && e.category !== 'maintenance')
      .reduce((s, e) => s + e.amount, 0);
    const vTotalExp = vFuel + vMaint + vOther;
    return {
      id: v.id,
      plate_number: v.plate_number,
      name: v.name,
      capacity_label: v.capacity_label,
      trip_count: vTrips.length,
      revenue: vRev,
      fuel_expense: vFuel,
      maintenance_expense: vMaint,
      other_expense: vOther,
      total_expense: vTotalExp,
      net_profit: vRev - vTotalExp,
    };
  });

  // Chi phí theo nhóm
  const categoryBreakdown = Object.values(
    expenses.reduce((acc, e) => {
      if (!acc[e.category]) {
        acc[e.category] = {
          category: e.category,
          label: EXPENSE_CATEGORY_MAP[e.category]?.label || e.category,
          color: EXPENSE_CATEGORY_MAP[e.category]?.color || '#64748b',
          total: 0,
          count: 0,
        };
      }
      acc[e.category].total += e.amount || 0;
      acc[e.category].count += 1;
      return acc;
    }, {})
  ).sort((a, b) => b.total - a.total);

  return {
    range: { from, to },
    summary: {
      totalRevenue,
      collectedRevenue,
      unpaidRevenue,
      totalExpense,
      netProfit,
      tripCount: activeTrips.length,
      completedCount: activeTrips.filter((t) => t.status === 'completed').length,
      expenseCount: expenses.length,
    },
    vehiclePerformance,
    categoryBreakdown,
    trips,
    expenses,
  };
}

app.get('/api/admin/reports', requireAuth, (req, res) => {
  const def = defaultRange();
  const from = req.query.from || def.from;
  const to = req.query.to || def.to;
  const dateCheck = validateDateRange(from, to);
  if (dateCheck.error) return res.status(400).json({ error: dateCheck.error });
  res.json(buildReportData(from, to));
});

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

app.get('/api/admin/export', requireAuth, (req, res) => {
  const def = defaultRange();
  const from = req.query.from || def.from;
  const to = req.query.to || def.to;
  const dateCheck = validateDateRange(from, to);
  if (dateCheck.error) return res.status(400).json({ error: dateCheck.error });
  const format = String(req.query.format || 'xlsx').toLowerCase();
  if (!['xlsx', 'csv'].includes(format)) return res.status(400).json({ error: 'Định dạng xuất báo cáo không hợp lệ.' });
  const report = buildReportData(from, to);

  if (format === 'csv') {
    const lines = [
      ['BÁO CÁO DOANH THU - CHI PHÍ - LỢI NHUẬN', COMPANY_INFO.name, `Từ ${from} đến ${to}`].join(','),
      [],
      ['TỔNG HỢP', 'Giá trị (VNĐ)'],
      ['Tổng doanh thu', report.summary.totalRevenue],
      ['Đã thu', report.summary.collectedRevenue],
      ['Công nợ chưa thu', report.summary.unpaidRevenue],
      ['Tổng chi phí', report.summary.totalExpense],
      ['Lợi nhuận ròng', report.summary.netProfit],
      [],
      ['--- CHI TIẾT CHUYẾN XE & DOANH THU ---'],
      ['Mã chuyến', 'Ngày', 'Khách hàng', 'SĐT', 'Điểm đi', 'Điểm đến', 'Hàng hóa', 'Xe', 'Tài xế', 'Trạng thái', 'Thanh toán', 'Doanh thu (VNĐ)'].join(','),
      ...report.trips.map((t) =>
        [
          t.tracking_code,
          t.trip_date,
          t.customer_name,
          t.customer_phone,
          t.origin,
          t.destination,
          t.cargo_type,
          t.plate_number || 'Chưa gán',
          t.driver_name || '',
          TRIP_STATUSES[t.status]?.label || t.status,
          PAYMENT_STATUSES[t.payment_status]?.label || t.payment_status,
          t.revenue,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
      [],
      ['--- CHI TIẾT CHI PHÍ VẬN HÀNH ---'],
      ['Ngày chi', 'Biển số xe', 'Danh mục', 'Hạng mục chi tiết', 'Số lít', 'Đơn giá', 'ODO (km)', 'Thành tiền (VNĐ)', 'Nhà cung cấp', 'Mô tả'].join(','),
      ...report.expenses.map((e) =>
        [
          e.expense_date,
          e.plate_number || 'Chi chung',
          EXPENSE_CATEGORY_MAP[e.category]?.label || e.category,
          e.subcategory,
          e.fuel_liters ?? '',
          e.fuel_unit_price ?? '',
          e.odo_km ?? '',
          e.amount,
          e.vendor,
          e.description,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const csvContent = '\uFEFF' + lines.join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="BaoCao_VanTai_${from}_${to}.csv"`);
    return res.send(csvContent);
  }

  // Default: Excel .xlsx multi-sheet workbook
  const wb = XLSX.utils.book_new();

  const summarySheetData = [
    { 'Chỉ tiêu': 'Đơn vị vận tải', 'Giá trị': COMPANY_INFO.name },
    { 'Chỉ tiêu': 'Khoảng thời gian', 'Giá trị': `${from} đến ${to}` },
    { 'Chỉ tiêu': 'Tổng số chuyến hoạt động', 'Giá trị': report.summary.tripCount },
    { 'Chỉ tiêu': 'Số chuyến hoàn thành', 'Giá trị': report.summary.completedCount },
    { 'Chỉ tiêu': 'Tổng doanh thu (VNĐ)', 'Giá trị': report.summary.totalRevenue },
    { 'Chỉ tiêu': 'Doanh thu đã thu (VNĐ)', 'Giá trị': report.summary.collectedRevenue },
    { 'Chỉ tiêu': 'Công nợ chưa thu (VNĐ)', 'Giá trị': report.summary.unpaidRevenue },
    { 'Chỉ tiêu': 'Tổng chi phí vận hành (VNĐ)', 'Giá trị': report.summary.totalExpense },
    { 'Chỉ tiêu': 'Lợi nhuận ròng (VNĐ)', 'Giá trị': report.summary.netProfit },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summarySheetData), 'Tong_Hop');

  const tripsSheetData = report.trips.map((t) => ({
    'Mã chuyến': t.tracking_code,
    'Ngày': t.trip_date,
    'Khách hàng': t.customer_name,
    'SĐT': t.customer_phone,
    'Điểm đi': t.origin,
    'Điểm đến': t.destination,
    'Hàng hóa': t.cargo_type,
    'Khối lượng': t.cargo_weight,
    'Biển số xe': t.plate_number || 'Chưa gán',
    'Tài xế': t.driver_name || '',
    'Trạng thái': TRIP_STATUSES[t.status]?.label || t.status,
    'Thanh toán': PAYMENT_STATUSES[t.payment_status]?.label || t.payment_status,
    'Doanh thu (VNĐ)': t.revenue,
    'Ghi chú nội bộ': t.owner_note || '',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(tripsSheetData.length ? tripsSheetData : [{ 'Thông báo': 'Không có dữ liệu chuyến xe' }]),
    'Doanh_Thu_Chuyen'
  );

  const expensesSheetData = report.expenses.map((e) => ({
    'Ngày chi': e.expense_date,
    'Biển số xe': e.plate_number || 'Chi chung',
    'Nhóm chi phí': EXPENSE_CATEGORY_MAP[e.category]?.label || e.category,
    'Chi tiết': e.subcategory,
    'Số lít': e.fuel_liters ?? '',
    'Đơn giá (VNĐ)': e.fuel_unit_price ?? '',
    'Số km ODO': e.odo_km ?? '',
    'Thành tiền (VNĐ)': e.amount,
    'Đơn vị cung cấp': e.vendor,
    'Diễn giải': e.description,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(expensesSheetData.length ? expensesSheetData : [{ 'Thông báo': 'Không có dữ liệu chi phí' }]),
    'Chi_Phi_Van_Hanh'
  );

  const vehicleSheetData = report.vehiclePerformance.map((v) => ({
    'Biển số': v.plate_number,
    'Tên xe': v.name,
    'Loại / Tải trọng': v.capacity_label,
    'Số chuyến': v.trip_count,
    'Doanh thu (VNĐ)': v.revenue,
    'Chi phí xăng dầu (VNĐ)': v.fuel_expense,
    'Bảo dưỡng & sửa chữa (VNĐ)': v.maintenance_expense,
    'Phí khác (VNĐ)': v.other_expense,
    'Tổng chi phí (VNĐ)': v.total_expense,
    'Lợi nhuận xe (VNĐ)': v.net_profit,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(vehicleSheetData), 'Hieu_Qua_Theo_Xe');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="BaoCao_VanTai_${from}_${to}.xlsx"`);
  res.send(buf);
});

// API fallback and safe error responses (never send exception details to clients).
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint không tồn tại.' }));
app.use((err, req, res, _next) => {
  console.error(JSON.stringify({ level: 'error', path: req.path, method: req.method, message: err?.message || 'Unknown error' }));
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Dữ liệu gửi lên quá lớn.' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dữ liệu JSON không hợp lệ.' });
  return res.status(500).json({ error: 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.' });
});

// ==========================================
// 9. PRODUCTION STATIC SERVE
// ==========================================
const DIST_DIR = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server Vận Tải Đức Trọng đang chạy tại http://localhost:${PORT}`);
});
