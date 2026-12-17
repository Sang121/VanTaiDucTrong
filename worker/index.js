import * as XLSX from 'xlsx';
import {
  COMPANY_INFO,
  EXPENSE_CATEGORY_MAP,
  PAYMENT_STATUSES,
  PUBLIC_SERVICES,
  REFERENCE_PRICING,
  TRIP_STATUSES,
} from '../shared/companyConfig.js';
import {
  isValidISODate,
  isValidPhone,
  normalizePhone,
  validateBooking,
  validateCustomer,
  validateDateRange,
  validateExpense,
  validateTrip,
  validateVehicle,
  MAX_MONEY,
} from '../shared/validation.js';

const TOKEN_TTL_MS = 60 * 60 * 1000;
const SESSION_COOKIE = 'vantai_session';

// ==========================================
// HELPERS (D1, DATES, CRYPTO AUTH)
// ==========================================

function sanitizeParams(params) {
  return params.map((p) => (p === undefined ? null : p));
}

async function d1All(db, sql, params = []) {
  const res = await db.prepare(sql).bind(...sanitizeParams(params)).all();
  return res.results || [];
}

async function d1First(db, sql, params = []) {
  return db.prepare(sql).bind(...sanitizeParams(params)).first();
}

async function d1Run(db, sql, params = []) {
  return db.prepare(sql).bind(...sanitizeParams(params)).run();
}

function vnNow() {
  return new Date(Date.now() + 7 * 3600 * 1000);
}

function todayISO() {
  const d = vnNow();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function defaultRange() {
  const now = vnNow();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const from = `${y}-${m}-01`;
  const lastDay = new Date(Date.UTC(y, now.getUTCMonth() + 1, 0)).getUTCDate();
  const to = `${y}-${m}-${String(lastDay).padStart(2, '0')}`;
  return { from, to };
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyPassword(password, storedHash) {
  if (!storedHash) return false;
  const parts = storedHash.split(':');
  if (parts[0] !== 'pbkdf2' || parts.length !== 4) return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 50_000 || iterations > 100_000) return false;
  if (!/^[0-9a-f]+$/i.test(parts[2]) || parts[2].length !== 32) return false;
  if (!/^[0-9a-f]+$/i.test(parts[3]) || parts[3].length !== 64) return false;
  const salt = hexToBytes(parts[2]);
  const expected = hexToBytes(parts[3]);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    expected.length * 8
  );
  return constantTimeEqual(new Uint8Array(bits), expected);
}

async function getHmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signToken(payload, secret) {
  const body = { ...payload, exp: Date.now() + TOKEN_TTL_MS };
  const encoded = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(body)));
  const key = await getHmacKey(secret);
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded));
  const sig = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${encoded}.${sig}`;
}

async function verifyToken(token, secret) {
  if (!token || typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  try {
    const key = await getHmacKey(secret);
    const sigBytes = base64UrlToBytes(sig);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(encoded)
    );
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encoded)));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

function companySettingsView(row) {
  if (!row) return { ...COMPANY_INFO };
  return {
    name: row.name,
    shortName: row.short_name,
    short_name: row.short_name,
    slogan: row.slogan,
    service_area: row.service_area,
    hotline: row.hotline,
    phone_secondary: row.phone_secondary,
    zalo: row.zalo,
    email: row.email,
    address: row.address,
    workingHours: row.working_hours,
    working_hours: row.working_hours,
    taxCode: row.tax_code,
    tax_code: row.tax_code,
  };
}

const COMPANY_SETTING_FIELDS = [
  'name', 'short_name', 'slogan', 'service_area', 'hotline', 'phone_secondary',
  'zalo', 'email', 'address', 'working_hours', 'tax_code',
];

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
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return { error: 'Email doanh nghiệp chưa đúng định dạng.' };
  return { values };
}

function httpError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function readJson(request, maxBytes = 64 * 1024) {
  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > maxBytes) throw httpError('Dữ liệu gửi lên quá lớn.', 413);
  let bytes;
  try {
    bytes = await request.arrayBuffer();
  } catch {
    throw httpError('Không đọc được dữ liệu gửi lên.', 400);
  }
  if (bytes.byteLength > maxBytes) throw httpError('Dữ liệu gửi lên quá lớn.', 413);
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw httpError('Dữ liệu JSON không hợp lệ.', 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw httpError('Dữ liệu gửi lên không hợp lệ.', 400);
  }
  return body;
}

function readCookie(request, name) {
  const raw = request.headers.get('Cookie') || '';
  for (const item of raw.split(';')) {
    const [key, ...rest] = item.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}

function sessionCookie(token) {
  return `${SESSION_COOKIE}=${token}; Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

async function consumeRateLimit(db, identity, limit, windowMs) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  await d1Run(db, `INSERT INTO public_rate_limits (identity_hash, request_count, window_started_at)
    VALUES (?, 1, ?) ON CONFLICT(identity_hash) DO UPDATE SET
      request_count = CASE WHEN window_started_at <= ? THEN 1 ELSE request_count + 1 END,
      window_started_at = CASE WHEN window_started_at <= ? THEN excluded.window_started_at ELSE window_started_at END`,
  [hash, now, now - windowMs, now - windowMs]);
  const row = await d1First(db, 'SELECT request_count FROM public_rate_limits WHERE identity_hash = ?', [hash]);
  if (randomIntRange(1, 100) === 1) {
    await d1Run(db, 'DELETE FROM public_rate_limits WHERE window_started_at < ?', [now - 24 * 60 * 60 * 1000]);
  }
  return (row?.request_count || 0) <= limit;
}

function isSameOrigin(request, url) {
  const origin = request.headers.get('Origin');
  return !origin || origin === url.origin;
}

async function requireAuth(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  const secret = env.AUTH_SECRET;
  if (typeof secret !== 'string' || new TextEncoder().encode(secret).byteLength < 32) {
    return { errorResponse: jsonResponse({ error: 'Cấu hình AUTH_SECRET chưa hợp lệ (cần ít nhất 32 ký tự). Vui lòng cấu hình máy chủ.' }, 503) };
  }
  const user = await verifyToken(token, secret);
  if (!user || !Number.isSafeInteger(user.id) || !user.username || user.role !== 'owner') {
    return {
      errorResponse: jsonResponse(
        { error: 'Phiên đăng nhập hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.' },
        401
      ),
    };
  }
  return { user };
}

function randomIntRange(min, max) {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return min + (arr[0] % (max - min + 1));
}

async function generateTrackingCode(db) {
  const d = vnNow();
  const yy = String(d.getUTCFullYear()).slice(-2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  for (let attempt = 0; attempt < 3; attempt++) {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const suffix = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const code = `DT-${yy}${mm}-${suffix}`;
    const exists = await d1First(db, 'SELECT id FROM trips WHERE tracking_code = ?', [code]);
    if (!exists) return code;
  }
  throw httpError('Không thể tạo mã chuyến. Vui lòng thử lại.', 503);
}

async function upsertCustomerByPhone(db, { name, phone, note }) {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) return null;
  const existing = await d1First(
    db,
    "SELECT * FROM customers WHERE replace(replace(replace(phone, ' ', ''), '.', ''), '-', '') = ?",
    [cleanPhone]
  );
  if (existing) return existing.id;
  const res = await d1Run(
    db,
    'INSERT INTO customers (name, phone, tags, notes) VALUES (?, ?, ?, ?)',
    [name.trim(), phone.trim(), 'Khách mới', note ? `Yêu cầu đầu tiên: ${note}` : '']
  );
  return res.meta?.last_row_id ?? null;
}

async function computeVehicleAlerts(db) {
  const vehicles = await d1All(db, "SELECT * FROM vehicles WHERE status != 'inactive'");
  const alerts = [];
  const todayStr = todayISO();
  const today = new Date(`${todayStr}T00:00:00Z`);

  for (const v of vehicles) {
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

    if (v.registration_expiry) {
      const exp = new Date(`${v.registration_expiry}T00:00:00Z`);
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

    if (v.insurance_expiry) {
      const exp = new Date(`${v.insurance_expiry}T00:00:00Z`);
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

async function buildReportData(db, from, to) {
  const [trips, expenses, vehicles] = await Promise.all([
    d1All(
      db,
      `SELECT t.*, v.plate_number, v.name as vehicle_name
       FROM trips t
       LEFT JOIN vehicles v ON t.vehicle_id = v.id
       WHERE t.trip_date BETWEEN ? AND ?
       ORDER BY t.trip_date DESC, t.id DESC`,
      [from, to]
    ),
    d1All(
      db,
      `SELECT e.*, v.plate_number, v.name as vehicle_name
       FROM expenses e
       LEFT JOIN vehicles v ON e.vehicle_id = v.id
       WHERE e.expense_date BETWEEN ? AND ?
       ORDER BY e.expense_date DESC, e.id DESC`,
      [from, to]
    ),
    d1All(db, 'SELECT * FROM vehicles ORDER BY id ASC'),
  ]);

  const activeTrips = trips.filter((t) => t.status !== 'cancelled');
  const totalRevenue = activeTrips.reduce((s, t) => s + (t.revenue || 0), 0);
  const collectedRevenue = activeTrips
    .filter((t) => t.payment_status === 'paid')
    .reduce((s, t) => s + (t.revenue || 0), 0);
  const unpaidRevenue = totalRevenue - collectedRevenue;
  const totalExpense = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const netProfit = totalRevenue - totalExpense;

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

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

// ==========================================
// ROUTER
// ==========================================

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const db = env.DB;

  // Health
  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({ ok: true, service: COMPANY_INFO.name, runtime: 'cloudflare-workers' });
  }

  // Public Info
  if (path === '/api/public/info' && method === 'GET') {
    const [settingsRow, vehicleStats, tripStats] = await Promise.all([
      d1First(db, 'SELECT * FROM company_settings WHERE id = 1'),
      d1First(db, "SELECT COUNT(*) as vehicles_count FROM vehicles WHERE status = 'active'"),
      d1First(
        db,
        `SELECT COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_trips
         FROM trips`
      ),
    ]);
    return jsonResponse({
      company: companySettingsView(settingsRow),
      services: PUBLIC_SERVICES,
      pricing: REFERENCE_PRICING,
      stats: {
        completedTrips: tripStats?.completed_trips || 0,
        vehiclesCount: vehicleStats?.vehicles_count || 0,
      },
    });
  }

  // Public Booking
  if (path === '/api/public/bookings' && method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!(await consumeRateLimit(db, `booking:${ip}`, 12, 10 * 60 * 1000))) {
      return jsonResponse({ error: 'Bạn gửi yêu cầu quá nhanh. Vui lòng chờ ít phút rồi thử lại.' }, 429);
    }
    const body = await readJson(request, 16 * 1024);
    const checked = validateBooking(body);
    if (checked.error) return jsonResponse({ error: checked.error }, 400);
    const booking = checked.values;

    const trackingCode = await generateTrackingCode(db);
    const customerId = await upsertCustomerByPhone(db, {
      name: booking.customer_name,
      phone: booking.customer_phone,
      note: booking.customer_note,
    });
    const tripDate = booking.trip_date || todayISO();
    const res = await d1Run(db, `INSERT INTO trips (
      tracking_code, customer_id, customer_name, customer_phone, origin, destination,
      cargo_type, cargo_weight, desired_time, customer_note, trip_date, status,
      revenue, payment_status, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 'unpaid', 'web')`, [
      trackingCode, customerId, booking.customer_name, booking.customer_phone,
      booking.origin, booking.destination, booking.cargo_type, booking.cargo_weight,
      booking.desired_time, booking.customer_note, tripDate,
    ]);
    const created = await d1First(db, 'SELECT * FROM trips WHERE id = ?', [res.meta?.last_row_id]);
    return jsonResponse({
      message: 'Đã tiếp nhận yêu cầu. Doanh nghiệp sẽ liên hệ để xác nhận lịch và báo giá.',
      booking: {
        id: created.id,
        tracking_code: created.tracking_code,
        status: created.status,
        origin: created.origin,
        destination: created.destination,
        trip_date: created.trip_date,
        created_at: created.created_at,
      },
    }, 201);
  }

  // Public Track: requires both tracking code and the booking phone.
  if (path === '/api/public/track' && method === 'POST') {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!(await consumeRateLimit(db, `track:${ip}`, 20, 15 * 60 * 1000))) {
      return jsonResponse({ error: 'Bạn tra cứu quá nhiều lần. Vui lòng chờ 15 phút rồi thử lại.' }, 429);
    }
    const body = await readJson(request, 4096);
    const code = String(body.tracking_code || '').trim().toUpperCase();
    const phone = normalizePhone(body.customer_phone);
    if (!/^DT-\d{4}-[A-Z0-9]{3,32}$/.test(code) || !isValidPhone(phone)) {
      return jsonResponse({ error: 'Vui lòng nhập mã chuyến và số điện thoại đã dùng để đặt chuyến.' }, 400);
    }
    const trip = await d1First(db, `SELECT t.tracking_code, t.trip_date, t.status, t.origin, t.destination
      FROM trips t WHERE UPPER(t.tracking_code) = ?
      AND replace(replace(replace(replace(replace(t.customer_phone, ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') = ?
      LIMIT 1`, [code, phone]);
    if (!trip) return jsonResponse({ query: code, results: [] });
    return jsonResponse({ query: code, results: [{ ...trip, status_label: TRIP_STATUSES[trip.status]?.label || trip.status }] });
  }

  // Auth Login — throttled by both IP and IP+username.
  if (path === '/api/auth/login' && method === 'POST') {
    if (!isSameOrigin(request, url)) return jsonResponse({ error: 'Yêu cầu không hợp lệ.' }, 403);
    const { username, password } = await readJson(request, 4096);
    if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
      return jsonResponse({ error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' }, 400);
    }
    if (username.length > 120 || password.length > 256) return jsonResponse({ error: 'Tên đăng nhập hoặc mật khẩu vượt quá giới hạn cho phép.' }, 400);
    if (typeof env.AUTH_SECRET !== 'string' || new TextEncoder().encode(env.AUTH_SECRET).byteLength < 32) {
      return jsonResponse({ error: 'Cấu hình AUTH_SECRET chưa hợp lệ (cần ít nhất 32 ký tự). Vui lòng cấu hình máy chủ.' }, 503);
    }

    const normalizedUsername = username.trim().toLowerCase();
    const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (!(await consumeRateLimit(db, `login-ip:${clientIp}`, 40, 60 * 60 * 1000))) {
      return jsonResponse({ error: 'Quá nhiều lần đăng nhập từ mạng này. Vui lòng thử lại sau.' }, 429);
    }
    const identityBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${clientIp}:${normalizedUsername}`));
    const identityHash = Array.from(new Uint8Array(identityBytes), (b) => b.toString(16).padStart(2, '0')).join('');
    const now = Date.now();
    const windowMs = 15 * 60 * 1000;
    await d1Run(db, 'DELETE FROM login_attempts WHERE window_started_at < ?', [now - 24 * 60 * 60 * 1000]);
    const attempts = await d1First(db, 'SELECT attempt_count, window_started_at FROM login_attempts WHERE identity_hash = ?', [identityHash]);
    if (attempts && attempts.window_started_at > now - windowMs && attempts.attempt_count >= 5) {
      return jsonResponse({ error: 'Quá nhiều lần đăng nhập không thành công. Vui lòng thử lại sau 15 phút.' }, 429);
    }
    const user = await d1First(db, 'SELECT * FROM users WHERE username = ?', [username.trim()]);
    if (!user || !(await verifyPassword(password, user.password_hash))) {
      if (!attempts || attempts.window_started_at <= now - windowMs) {
        await d1Run(db, `INSERT INTO login_attempts (identity_hash, attempt_count, window_started_at)
          VALUES (?, 1, ?) ON CONFLICT(identity_hash) DO UPDATE SET attempt_count = 1, window_started_at = excluded.window_started_at`, [identityHash, now]);
      } else {
        await d1Run(db, 'UPDATE login_attempts SET attempt_count = attempt_count + 1 WHERE identity_hash = ?', [identityHash]);
      }
      return jsonResponse({ error: 'Sai tên đăng nhập hoặc mật khẩu.' }, 401);
    }
    if (user.role !== 'owner') return jsonResponse({ error: 'Tài khoản không có quyền quản trị.' }, 403);
    await d1Run(db, 'DELETE FROM login_attempts WHERE identity_hash = ?', [identityHash]);
    const token = await signToken({ id: user.id, username: user.username, full_name: user.full_name, role: user.role }, env.AUTH_SECRET);
    return jsonResponse({ user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role } }, 200, { 'Set-Cookie': sessionCookie(token) });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    if (!isSameOrigin(request, url)) return jsonResponse({ error: 'Yêu cầu không hợp lệ.' }, 403);
    return jsonResponse({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
  }

  // Auth Me
  if (path === '/api/auth/me' && method === 'GET') {
    const auth = await requireAuth(request, env);
    if (auth.errorResponse) return auth.errorResponse;
    if (auth.user.role !== 'owner') return jsonResponse({ error: 'Tài khoản không có quyền quản trị.' }, 403);
    return jsonResponse({ user: auth.user });
  }

  // Every admin route is protected and owner-only.
  if (path.startsWith('/api/admin/')) {
    if (!isSameOrigin(request, url) && !['GET', 'HEAD'].includes(method)) return jsonResponse({ error: 'Yêu cầu không hợp lệ.' }, 403);
    const auth = await requireAuth(request, env);
    if (auth.errorResponse) return auth.errorResponse;
    if (auth.user.role !== 'owner') return jsonResponse({ error: 'Tài khoản không có quyền quản trị.' }, 403);

    if (path === '/api/admin/settings' && method === 'GET') {
      const settings = await d1First(db, 'SELECT * FROM company_settings WHERE id = 1');
      return jsonResponse({ settings: settings || { ...COMPANY_INFO, short_name: COMPANY_INFO.shortName, working_hours: COMPANY_INFO.working_hours || '', tax_code: COMPANY_INFO.tax_code || '' } });
    }
    if (path === '/api/admin/settings' && method === 'PUT') {
      const body = await readJson(request);
      const normalized = normalizeCompanySettings(body);
      if (normalized.error) return jsonResponse({ error: normalized.error }, 400);
      const v = normalized.values;
      await d1Run(db, `INSERT INTO company_settings (
        id, name, short_name, slogan, service_area, hotline, phone_secondary, zalo, email,
        address, working_hours, tax_code, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, short_name=excluded.short_name, slogan=excluded.slogan,
        service_area=excluded.service_area, hotline=excluded.hotline,
        phone_secondary=excluded.phone_secondary, zalo=excluded.zalo, email=excluded.email,
        address=excluded.address, working_hours=excluded.working_hours,
        tax_code=excluded.tax_code, updated_at=datetime('now')`, COMPANY_SETTING_FIELDS.map((key) => v[key]));
      const settings = await d1First(db, 'SELECT * FROM company_settings WHERE id = 1');
      return jsonResponse({ settings });
    }

    // Dashboard
    if (path === '/api/admin/dashboard' && method === 'GET') {
      const def = defaultRange();
      const from = url.searchParams.get('from') || def.from;
      const to = url.searchParams.get('to') || def.to;
      const dateCheck = validateDateRange(from, to);
      if (dateCheck.error) return jsonResponse({ error: dateCheck.error }, 400);

      const [tripAgg, pendingRow, expenseAgg, expCats, revByDay, expByDay, recentTrips, alerts] =
        await Promise.all([
          d1First(
            db,
            `SELECT
               COALESCE(SUM(CASE WHEN status != 'cancelled' THEN revenue ELSE 0 END), 0) as total_revenue,
               COALESCE(SUM(CASE WHEN status != 'cancelled' AND payment_status = 'paid' THEN revenue ELSE 0 END), 0) as collected_revenue,
               COALESCE(SUM(CASE WHEN status != 'cancelled' AND payment_status = 'unpaid' THEN revenue ELSE 0 END), 0) as unpaid_revenue,
               COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_trips,
               COUNT(CASE WHEN status = 'in_transit' THEN 1 END) as in_transit_trips,
               COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_trips,
               COUNT(CASE WHEN status != 'cancelled' THEN 1 END) as active_trips
             FROM trips WHERE trip_date BETWEEN ? AND ?`,
            [from, to]
          ),
          d1First(db, "SELECT COUNT(*) as c FROM trips WHERE status = 'pending'"),
          d1First(
            db,
            'SELECT COALESCE(SUM(amount), 0) as total_expense FROM expenses WHERE expense_date BETWEEN ? AND ?',
            [from, to]
          ),
          d1All(
            db,
            `SELECT category, COALESCE(SUM(amount), 0) as total, COUNT(*) as count
             FROM expenses WHERE expense_date BETWEEN ? AND ?
             GROUP BY category ORDER BY total DESC`,
            [from, to]
          ),
          d1All(
            db,
            `SELECT trip_date as date, COALESCE(SUM(revenue), 0) as revenue
             FROM trips WHERE status != 'cancelled' AND trip_date BETWEEN ? AND ?
             GROUP BY trip_date`,
            [from, to]
          ),
          d1All(
            db,
            `SELECT expense_date as date, COALESCE(SUM(amount), 0) as expense
             FROM expenses WHERE expense_date BETWEEN ? AND ?
             GROUP BY expense_date`,
            [from, to]
          ),
          d1All(
            db,
            `SELECT t.*, v.plate_number, v.name as vehicle_name
             FROM trips t LEFT JOIN vehicles v ON t.vehicle_id = v.id
             ORDER BY
               CASE t.status WHEN 'pending' THEN 0 WHEN 'in_transit' THEN 1 ELSE 2 END,
               t.trip_date DESC, t.id DESC
             LIMIT 8`
          ),
          computeVehicleAlerts(db),
        ]);

      const expenseByCategory = expCats.map((row) => ({
        ...row,
        label: EXPENSE_CATEGORY_MAP[row.category]?.label || row.category,
        color: EXPENSE_CATEGORY_MAP[row.category]?.color || '#64748b',
      }));

      const dayMap = new Map();
      for (const r of revByDay) dayMap.set(r.date, { date: r.date, revenue: r.revenue, expense: 0 });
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

      const totalRevenue = tripAgg?.total_revenue || 0;
      const totalExpense = expenseAgg?.total_expense || 0;

      return jsonResponse({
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
          allPendingCount: pendingRow?.c || 0,
          activeTrips: tripAgg?.active_trips || 0,
        },
        chartSeries,
        expenseByCategory,
        alerts,
        recentTrips,
      });
    }

    // Vehicles
    if (path === '/api/admin/vehicles' && method === 'GET') {
      const vehicles = await d1All(db, 'SELECT * FROM vehicles ORDER BY id ASC');
      return jsonResponse({ vehicles });
    }
    if (path === '/api/admin/vehicles' && method === 'POST') {
      const b = await readJson(request);
      const checked = validateVehicle(b);
      if (checked.error) return jsonResponse({ error: checked.error }, 400);
      const v = checked.values;
      const canonicalPlate = v.plate_number.toUpperCase().replace(/[\s.-]/g, '');
      const duplicate = await d1First(db, `SELECT id FROM vehicles
        WHERE replace(replace(replace(UPPER(plate_number), '-', ''), '.', ''), ' ', '') = ?`, [canonicalPlate]);
      if (duplicate) return jsonResponse({ error: 'Biển số xe này đã tồn tại trong hệ thống.' }, 409);
      try {
        const res = await d1Run(
          db,
          `INSERT INTO vehicles (
            plate_number, name, vehicle_type, capacity_label,
            driver_name, driver_phone, current_odo, next_maintenance_odo,
            registration_expiry, insurance_expiry, status, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [v.plate_number, v.name, v.vehicle_type, v.capacity_label, v.driver_name, v.driver_phone,
            v.current_odo, v.next_maintenance_odo, v.registration_expiry, v.insurance_expiry, v.status, v.notes]
        );
        const vehicle = await d1First(db, 'SELECT * FROM vehicles WHERE id = ?', [res.meta?.last_row_id]);
        return jsonResponse({ vehicle }, 201);
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) {
          return jsonResponse({ error: 'Biển số xe này đã tồn tại trong hệ thống.' }, 409);
        }
        throw err;
      }
    }
    const vehMatch = path.match(/^\/api\/admin\/vehicles\/(\d+)$/);
    if (vehMatch) {
      const id = Number(vehMatch[1]);
      if (!Number.isSafeInteger(id) || id <= 0) return jsonResponse({ error: 'Mã xe không hợp lệ.' }, 400);
      if (method === 'PUT') {
        const existing = await d1First(db, 'SELECT * FROM vehicles WHERE id = ?', [id]);
        if (!existing) return jsonResponse({ error: 'Không tìm thấy xe.' }, 404);
        const b = await readJson(request);
        const checked = validateVehicle(b, existing);
        if (checked.error) return jsonResponse({ error: checked.error }, 400);
        const v = checked.values;
        const canonicalPlate = v.plate_number.toUpperCase().replace(/[\s.-]/g, '');
        const duplicate = await d1First(db, `SELECT id FROM vehicles
          WHERE id != ? AND replace(replace(replace(UPPER(plate_number), '-', ''), '.', ''), ' ', '') = ?`, [id, canonicalPlate]);
        if (duplicate) return jsonResponse({ error: 'Biển số xe này đã tồn tại trong hệ thống.' }, 409);
        await d1Run(
          db,
          `UPDATE vehicles SET
            plate_number = ?, name = ?, vehicle_type = ?, capacity_label = ?,
            driver_name = ?, driver_phone = ?, current_odo = ?, next_maintenance_odo = ?,
            registration_expiry = ?, insurance_expiry = ?, status = ?, notes = ?
           WHERE id = ?`,
          [v.plate_number, v.name, v.vehicle_type, v.capacity_label, v.driver_name, v.driver_phone,
            v.current_odo, v.next_maintenance_odo, v.registration_expiry, v.insurance_expiry, v.status, v.notes, id]
        );
        const updated = await d1First(db, 'SELECT * FROM vehicles WHERE id = ?', [id]);
        return jsonResponse({ vehicle: updated });
      }
      if (method === 'DELETE') {
        await d1Run(db, 'DELETE FROM vehicles WHERE id = ?', [id]);
        return jsonResponse({ ok: true });
      }
    }

    // Customers
    if (path === '/api/admin/customers' && method === 'GET') {
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const tag = String(url.searchParams.get('tag') || '').trim().toLowerCase();
      let customers = await d1All(
        db,
        `SELECT c.*,
                COUNT(CASE WHEN t.status != 'cancelled' THEN 1 END) as trip_count,
                COALESCE(SUM(CASE WHEN t.status != 'cancelled' THEN t.revenue ELSE 0 END), 0) as total_revenue,
                COALESCE(SUM(CASE WHEN t.status != 'cancelled' AND t.payment_status = 'unpaid' THEN t.revenue ELSE 0 END), 0) as unpaid_amount,
                MAX(t.trip_date) as last_trip_date
         FROM customers c
         LEFT JOIN trips t ON t.customer_id = c.id
         GROUP BY c.id
         ORDER BY CASE WHEN unpaid_amount > 0 THEN 0 ELSE 1 END, total_revenue DESC, c.id DESC`
      );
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
      return jsonResponse({ customers });
    }
    if (path === '/api/admin/customers' && method === 'POST') {
      const b = await readJson(request);
      const checked = validateCustomer(b);
      if (checked.error) return jsonResponse({ error: checked.error }, 400);
      const v = checked.values;
      const duplicate = await d1First(db, `SELECT id FROM customers
        WHERE replace(replace(replace(replace(replace(phone, ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') = ?`, [v.phone]);
      if (duplicate) return jsonResponse({ error: 'Số điện thoại khách hàng này đã tồn tại.' }, 409);
      try {
        const res = await d1Run(
          db,
          'INSERT INTO customers (name, phone, company, address, tags, notes) VALUES (?, ?, ?, ?, ?, ?)',
          [v.name, v.phone, v.company, v.address, v.tags, v.notes]
        );
        const customer = await d1First(db, 'SELECT * FROM customers WHERE id = ?', [res.meta?.last_row_id]);
        return jsonResponse({ customer }, 201);
      } catch (err) {
        if (String(err.message).includes('UNIQUE')) {
          return jsonResponse({ error: 'Số điện thoại khách hàng này đã tồn tại.' }, 409);
        }
        throw err;
      }
    }
    const custMatch = path.match(/^\/api\/admin\/customers\/(\d+)$/);
    if (custMatch) {
      const id = Number(custMatch[1]);
      if (!Number.isSafeInteger(id) || id <= 0) return jsonResponse({ error: 'Mã khách hàng không hợp lệ.' }, 400);
      if (method === 'GET') {
        const customer = await d1First(db, 'SELECT * FROM customers WHERE id = ?', [id]);
        if (!customer) return jsonResponse({ error: 'Không tìm thấy khách hàng.' }, 404);
        const trips = await d1All(
          db,
          `SELECT t.*, v.plate_number, v.name as vehicle_name
           FROM trips t LEFT JOIN vehicles v ON t.vehicle_id = v.id
           WHERE t.customer_id = ? ORDER BY t.trip_date DESC, t.id DESC`,
          [id]
        );
        return jsonResponse({ customer, trips });
      }
      if (method === 'PUT') {
        const existing = await d1First(db, 'SELECT * FROM customers WHERE id = ?', [id]);
        if (!existing) return jsonResponse({ error: 'Không tìm thấy khách hàng.' }, 404);
        const b = await readJson(request);
        const checked = validateCustomer(b, existing);
        if (checked.error) return jsonResponse({ error: checked.error }, 400);
        const v = checked.values;
        const duplicate = await d1First(db, `SELECT id FROM customers
          WHERE id != ? AND replace(replace(replace(replace(replace(phone, ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') = ?`, [id, v.phone]);
        if (duplicate) return jsonResponse({ error: 'Số điện thoại bị trùng với khách hàng khác.' }, 409);
        try {
          await d1Run(
            db,
            `UPDATE customers
             SET name = ?, phone = ?, company = ?, address = ?, tags = ?, notes = ?,
                 updated_at = datetime('now', '+7 hours')
             WHERE id = ?`,
            [v.name, v.phone, v.company, v.address, v.tags, v.notes, id]
          );
          const updated = await d1First(db, 'SELECT * FROM customers WHERE id = ?', [id]);
          return jsonResponse({ customer: updated });
        } catch (err) {
          if (String(err.message).includes('UNIQUE')) {
            return jsonResponse({ error: 'Số điện thoại bị trùng với khách hàng khác.' }, 409);
          }
          throw err;
        }
      }
      if (method === 'DELETE') {
        await d1Run(db, 'DELETE FROM customers WHERE id = ?', [id]);
        return jsonResponse({ ok: true });
      }
    }

    // Trips
    if (path === '/api/admin/trips' && method === 'GET') {
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      const status = url.searchParams.get('status');
      const payment_status = url.searchParams.get('payment_status');
      const vehicle_id = url.searchParams.get('vehicle_id');
      const q = url.searchParams.get('q');
      const dateCheck = validateDateRange(from, to);
      if (dateCheck.error || Boolean(from) !== Boolean(to)) return jsonResponse({ error: dateCheck.error || 'Vui lòng chọn cả ngày bắt đầu và ngày kết thúc.' }, 400);
      if (status && status !== 'all' && !Object.hasOwn(TRIP_STATUSES, status)) return jsonResponse({ error: 'Trạng thái chuyến không hợp lệ.' }, 400);
      if (payment_status && payment_status !== 'all' && !Object.hasOwn(PAYMENT_STATUSES, payment_status)) return jsonResponse({ error: 'Trạng thái thanh toán không hợp lệ.' }, 400);
      const vehicleId = vehicle_id && vehicle_id !== 'all' ? Number(vehicle_id) : null;
      if (vehicle_id && vehicle_id !== 'all' && (!Number.isSafeInteger(vehicleId) || vehicleId <= 0)) return jsonResponse({ error: 'Mã xe không hợp lệ.' }, 400);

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
      let trips = await d1All(
        db,
        `SELECT t.*, v.plate_number, v.name as vehicle_name, c.company as customer_company
         FROM trips t
         LEFT JOIN vehicles v ON t.vehicle_id = v.id
         LEFT JOIN customers c ON t.customer_id = c.id
         ${whereClause}
         ORDER BY t.trip_date DESC, t.id DESC`,
        params
      );
      if (q && q.trim()) {
        const term = q.trim().toLowerCase();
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
      return jsonResponse({ trips });
    }
    if (path === '/api/admin/trips' && method === 'POST') {
      const b = await readJson(request);
      const checked = validateTrip(b, null, { today: todayISO() });
      if (checked.error) return jsonResponse({ error: checked.error }, 400);
      const v = checked.values;

      let resolvedCustomerId = v.customer_id;
      if (resolvedCustomerId) {
        const customer = await d1First(db, 'SELECT id, phone FROM customers WHERE id = ?', [resolvedCustomerId]);
        if (!customer) return jsonResponse({ error: 'Khách hàng đã chọn không tồn tại.' }, 400);
        if (normalizePhone(customer.phone) !== v.customer_phone) return jsonResponse({ error: 'Số điện thoại không khớp khách hàng đã chọn.' }, 400);
      } else {
        resolvedCustomerId = await upsertCustomerByPhone(db, { name: v.customer_name, phone: v.customer_phone, note: '' });
      }
      const resolvedVehicleId = v.vehicle_id;
      let resolvedDriver = v.driver_name;
      if (resolvedVehicleId) {
        const vehicle = await d1First(db, 'SELECT driver_name FROM vehicles WHERE id = ?', [resolvedVehicleId]);
        if (!vehicle) return jsonResponse({ error: 'Xe được chọn không tồn tại.' }, 400);
        if (!resolvedDriver) resolvedDriver = vehicle.driver_name || '';
      }

      const trackingCode = await generateTrackingCode(db);
      const res = await d1Run(db, `INSERT INTO trips (
        tracking_code, customer_id, customer_name, customer_phone, origin, destination,
        cargo_type, cargo_weight, desired_time, customer_note, vehicle_id, driver_name,
        trip_date, status, revenue, payment_status, owner_note, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin')`, [
        trackingCode, resolvedCustomerId, v.customer_name, v.customer_phone, v.origin, v.destination,
        v.cargo_type, v.cargo_weight, v.desired_time, v.customer_note, resolvedVehicleId,
        resolvedDriver, v.trip_date, v.status, v.revenue, v.payment_status, v.owner_note,
      ]);
      const created = await d1First(
        db,
        `SELECT t.*, v.plate_number, v.name as vehicle_name
         FROM trips t LEFT JOIN vehicles v ON t.vehicle_id = v.id WHERE t.id = ?`,
        [res.meta?.last_row_id]
      );
      return jsonResponse({ trip: created }, 201);
    }
    const tripMatch = path.match(/^\/api\/admin\/trips\/(\d+)$/);
    if (tripMatch) {
      const id = Number(tripMatch[1]);
      if (!Number.isSafeInteger(id) || id <= 0) return jsonResponse({ error: 'Mã chuyến xe không hợp lệ.' }, 400);
      if (method === 'PUT') {
        const existing = await d1First(db, 'SELECT * FROM trips WHERE id = ?', [id]);
        if (!existing) return jsonResponse({ error: 'Không tìm thấy chuyến xe.' }, 404);
        const b = await readJson(request);
        const checked = validateTrip({ ...b, customer_id: existing.customer_id }, existing, { today: todayISO() });
        if (checked.error) return jsonResponse({ error: checked.error }, 400);
        const v = checked.values;
        if (v.vehicle_id) {
          const vehicle = await d1First(db, 'SELECT driver_name FROM vehicles WHERE id = ?', [v.vehicle_id]);
          if (!vehicle) return jsonResponse({ error: 'Xe được chọn không tồn tại.' }, 400);
          if (b.driver_name === undefined && b.vehicle_id !== undefined) v.driver_name = vehicle.driver_name || '';
        }
        await d1Run(
          db,
          `UPDATE trips SET
            customer_name = ?, customer_phone = ?, origin = ?, destination = ?,
            cargo_type = ?, cargo_weight = ?, desired_time = ?, customer_note = ?,
            vehicle_id = ?, driver_name = ?, trip_date = ?, status = ?,
            revenue = ?, payment_status = ?, owner_note = ?,
            updated_at = datetime('now', '+7 hours')
           WHERE id = ?`,
          [v.customer_name, v.customer_phone, v.origin, v.destination, v.cargo_type, v.cargo_weight,
            v.desired_time, v.customer_note, v.vehicle_id, v.driver_name, v.trip_date, v.status,
            v.revenue, v.payment_status, v.owner_note, id]
        );
        const updated = await d1First(
          db,
          `SELECT t.*, v.plate_number, v.name as vehicle_name
           FROM trips t LEFT JOIN vehicles v ON t.vehicle_id = v.id WHERE t.id = ?`,
          [id]
        );
        return jsonResponse({ trip: updated });
      }
      if (method === 'DELETE') {
        await d1Run(db, 'DELETE FROM trips WHERE id = ?', [id]);
        return jsonResponse({ ok: true });
      }
    }

    // Expenses
    if (path === '/api/admin/expenses' && method === 'GET') {
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      const vehicle_id = url.searchParams.get('vehicle_id');
      const category = url.searchParams.get('category');
      const q = url.searchParams.get('q');
      const dateCheck = validateDateRange(from, to);
      if (dateCheck.error || Boolean(from) !== Boolean(to)) return jsonResponse({ error: dateCheck.error || 'Vui lòng chọn cả ngày bắt đầu và ngày kết thúc.' }, 400);
      const vehicleId = vehicle_id && vehicle_id !== 'all' ? Number(vehicle_id) : null;
      if (vehicle_id && vehicle_id !== 'all' && (!Number.isSafeInteger(vehicleId) || vehicleId <= 0)) return jsonResponse({ error: 'Mã xe không hợp lệ.' }, 400);
      if (category && category !== 'all' && !Object.hasOwn(EXPENSE_CATEGORY_MAP, category)) return jsonResponse({ error: 'Danh mục chi phí không hợp lệ.' }, 400);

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
      let expenses = await d1All(
        db,
        `SELECT e.*, v.plate_number, v.name as vehicle_name, t.tracking_code
         FROM expenses e
         LEFT JOIN vehicles v ON e.vehicle_id = v.id
         LEFT JOIN trips t ON e.trip_id = t.id
         ${whereClause}
         ORDER BY e.expense_date DESC, e.id DESC`,
        params
      );
      if (q && q.trim()) {
        const term = q.trim().toLowerCase();
        expenses = expenses.filter(
          (e) =>
            e.description.toLowerCase().includes(term) ||
            e.subcategory.toLowerCase().includes(term) ||
            e.vendor.toLowerCase().includes(term) ||
            (e.plate_number || '').toLowerCase().includes(term)
        );
      }
      return jsonResponse({ expenses });
    }
    if (path === '/api/admin/expenses' && method === 'POST') {
      const body = await readJson(request);
      const checked = validateExpense(body, null, { today: todayISO() });
      if (checked.error) return jsonResponse({ error: checked.error }, 400);
      const v = checked.values;
      if (v.vehicle_id && !(await d1First(db, 'SELECT id FROM vehicles WHERE id = ?', [v.vehicle_id]))) {
        return jsonResponse({ error: 'Xe được chọn không tồn tại.' }, 400);
      }
      if (v.trip_id && !(await d1First(db, 'SELECT id FROM trips WHERE id = ?', [v.trip_id]))) {
        return jsonResponse({ error: 'Chuyến xe được chọn không tồn tại.' }, 400);
      }
      const res = await d1Run(db, `INSERT INTO expenses (
        expense_date, vehicle_id, trip_id, category, subcategory,
        fuel_liters, fuel_unit_price, odo_km, amount, description, vendor
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        v.expense_date, v.vehicle_id, v.trip_id, v.category, v.subcategory,
        v.fuel_liters, v.fuel_unit_price, v.odo_km, v.amount, v.description, v.vendor,
      ]);
      if (v.vehicle_id && v.odo_km !== null) {
        const vehicle = await d1First(db, 'SELECT current_odo FROM vehicles WHERE id = ?', [v.vehicle_id]);
        if (vehicle && v.odo_km > vehicle.current_odo) {
          await d1Run(db, 'UPDATE vehicles SET current_odo = ? WHERE id = ?', [v.odo_km, v.vehicle_id]);
        }
      }
      const created = await d1First(db,
        `SELECT e.*, v.plate_number, v.name as vehicle_name
         FROM expenses e LEFT JOIN vehicles v ON e.vehicle_id = v.id WHERE e.id = ?`,
        [res.meta?.last_row_id]
      );
      return jsonResponse({ expense: created }, 201);
    }
    const expMatch = path.match(/^\/api\/admin\/expenses\/(\d+)$/);
    if (expMatch) {
      const id = Number(expMatch[1]);
      if (!Number.isSafeInteger(id) || id <= 0) return jsonResponse({ error: 'Mã chi phí không hợp lệ.' }, 400);
      if (method === 'PUT') {
        const existing = await d1First(db, 'SELECT * FROM expenses WHERE id = ?', [id]);
        if (!existing) return jsonResponse({ error: 'Không tìm thấy khoản chi phí.' }, 404);
        const body = await readJson(request);
        const checked = validateExpense(body, existing, { today: todayISO() });
        if (checked.error) return jsonResponse({ error: checked.error }, 400);
        const v = checked.values;
        if (v.vehicle_id && !(await d1First(db, 'SELECT id FROM vehicles WHERE id = ?', [v.vehicle_id]))) {
          return jsonResponse({ error: 'Xe được chọn không tồn tại.' }, 400);
        }
        if (v.trip_id && !(await d1First(db, 'SELECT id FROM trips WHERE id = ?', [v.trip_id]))) {
          return jsonResponse({ error: 'Chuyến xe được chọn không tồn tại.' }, 400);
        }
        await d1Run(db, `UPDATE expenses SET
          expense_date = ?, vehicle_id = ?, trip_id = ?, category = ?, subcategory = ?,
          fuel_liters = ?, fuel_unit_price = ?, odo_km = ?, amount = ?, description = ?, vendor = ?
          WHERE id = ?`, [
          v.expense_date, v.vehicle_id, v.trip_id, v.category, v.subcategory,
          v.fuel_liters, v.fuel_unit_price, v.odo_km, v.amount, v.description, v.vendor, id,
        ]);
        if (v.vehicle_id && v.odo_km !== null) {
          const vehicle = await d1First(db, 'SELECT current_odo FROM vehicles WHERE id = ?', [v.vehicle_id]);
          if (vehicle && v.odo_km > vehicle.current_odo) {
            await d1Run(db, 'UPDATE vehicles SET current_odo = ? WHERE id = ?', [v.odo_km, v.vehicle_id]);
          }
        }
        const updated = await d1First(db,
          `SELECT e.*, v.plate_number, v.name as vehicle_name
           FROM expenses e LEFT JOIN vehicles v ON e.vehicle_id = v.id WHERE e.id = ?`,
          [id]
        );
        return jsonResponse({ expense: updated });
      }
      if (method === 'DELETE') {
        await d1Run(db, 'DELETE FROM expenses WHERE id = ?', [id]);
        return jsonResponse({ ok: true });
      }
    }

    // Reports
    if (path === '/api/admin/reports' && method === 'GET') {
      const def = defaultRange();
      const from = url.searchParams.get('from') || def.from;
      const to = url.searchParams.get('to') || def.to;
      const dateCheck = validateDateRange(from, to);
      if (dateCheck.error) return jsonResponse({ error: dateCheck.error }, 400);
      const report = await buildReportData(db, from, to);
      return jsonResponse(report);
    }

    // Export CSV / XLSX
    if (path === '/api/admin/export' && method === 'GET') {
      const def = defaultRange();
      const from = url.searchParams.get('from') || def.from;
      const to = url.searchParams.get('to') || def.to;
      const dateCheck = validateDateRange(from, to);
      if (dateCheck.error) return jsonResponse({ error: dateCheck.error }, 400);
      const format = (url.searchParams.get('format') || 'xlsx').toLowerCase();
      if (!['xlsx', 'csv'].includes(format)) return jsonResponse({ error: 'Định dạng xuất báo cáo không hợp lệ.' }, 400);
      const report = await buildReportData(db, from, to);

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
        return new Response(csvContent, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="BaoCao_VanTai_${from}_${to}.csv"`,
            'Cache-Control': 'no-store',
          },
        });
      }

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

      const outArray = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
      return new Response(outArray, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="BaoCao_VanTai_${from}_${to}.xlsx"`,
          'Cache-Control': 'no-store',
        },
      });
    }
  }

  return jsonResponse({ error: 'Endpoint không tồn tại.' }, 404);
}

export default {
  async fetch(request, env, _ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env);
      } catch (err) {
        console.error(JSON.stringify({
          level: 'error',
          path: url.pathname,
          method: request.method,
          message: err?.message || String(err),
        }));
        if (Number.isInteger(err?.status) && err.status >= 400 && err.status < 500) {
          return jsonResponse({ error: err.message }, err.status);
        }
        return jsonResponse({ error: 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.' }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
