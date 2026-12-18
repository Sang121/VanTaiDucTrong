import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {
  isValidPhone,
  validateBooking,
  validateExpense,
  validateTrip,
  validateVehicle,
} from '../shared/validation.js';

const baseBooking = {
  customer_name: '  Nguyễn An  ',
  customer_phone: '0868 667 673',
  origin: 'Khương Trung, Hà Nội',
  destination: 'Hải Phòng',
  cargo_type: 'Chuyển nhà',
};

async function makeSessionToken(payload, secret) {
  const encoded = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + 60_000 })).toString('base64url');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded));
  return `${encoded}.${Buffer.from(signature).toString('base64url')}`;
}

test('phone normalization accepts Vietnamese local and +84 formats', () => {
  assert.equal(isValidPhone('0868 667 673'), true);
  assert.equal(isValidPhone('+84 868 667 673'), true);
  assert.equal(isValidPhone('123'), false);
});

test('booking requires valid contact and optional ISO trip date', () => {
  const result = validateBooking({ ...baseBooking, trip_date: '2026-12-25' });
  assert.equal(result.error, undefined);
  assert.equal(result.values.customer_name, 'Nguyễn An');
  assert.equal(result.values.customer_phone, '0868667673');
  assert.equal(validateBooking({ ...baseBooking, trip_date: '2026-02-30' }).error, 'Ngày dự kiến không hợp lệ.');
  assert.ok(validateBooking({ ...baseBooking, customer_phone: 'not-a-phone' }).error);
});

test('vehicle validation rejects malformed plates and contact numbers and accepts valid statuses', () => {
  const vehicle = { plate_number: '29E-54814', name: 'Xe 2 tấn', capacity_label: '2 tấn' };
  const valid = validateVehicle(vehicle);
  assert.equal(valid.error, undefined);
  for (const status of ['active', 'maintenance', 'inactive']) {
    assert.equal(validateVehicle({ ...vehicle, status }).values.status, status);
  }
  assert.ok(validateVehicle({ ...vehicle, status: 'unknown' }).error);
  assert.ok(validateVehicle({ plate_number: 'bad', name: 'Xe', capacity_label: '2 tấn' }).error);
  assert.ok(validateVehicle({ plate_number: '29E-54814', name: 'Xe', capacity_label: '2 tấn', driver_phone: '12' }).error);
});

test('trip validation bounds money, dates, statuses and identifiers', () => {
  const trip = validateTrip({
    customer_name: 'Khách', customer_phone: '0868667673', origin: 'Hà Nội', destination: 'Hải Phòng',
    trip_date: '2026-12-25', revenue: 1500000, status: 'pending', payment_status: 'unpaid', vehicle_id: 1,
  });
  assert.equal(trip.error, undefined);
  assert.equal(validateTrip({
    customer_name: 'Khách', customer_phone: '0868667673', origin: 'A', destination: 'B',
    trip_date: '2026-12-25', revenue: -1,
  }).error, 'Doanh thu phải là số nguyên từ 0 đến 1.000.000.000.000.');
});

test('expense validation rejects invalid categories and non-positive amounts', () => {
  assert.equal(validateExpense({ expense_date: '2026-12-25', category: 'fuel', amount: 10000 }).error, undefined);
  assert.ok(validateExpense({ expense_date: '2026-12-25', category: 'unknown', amount: 10000 }).error);
  assert.ok(validateExpense({ expense_date: '2026-12-25', category: 'fuel', amount: -2 }).error);
});

test('every Worker admin route rejects requests without an authenticated owner session', async () => {
  const response = await worker.fetch(
    new Request('https://example.test/api/admin/vehicles', { method: 'GET' }),
    { AUTH_SECRET: 'test-secret-which-is-long-enough-32', DB: undefined }
  );
  assert.equal(response.status, 401);
  const payload = await response.json();
  assert.match(payload.error, /đăng nhập lại/i);
});

test('Worker fails closed when the session signing secret is missing or too short', async () => {
  const response = await worker.fetch(
    new Request('https://example.test/api/admin/vehicles', { method: 'GET' }),
    { AUTH_SECRET: 'short', DB: undefined }
  );
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.match(payload.error, /AUTH_SECRET/);
});


test('Worker grants admin data only to an owner session cookie', async () => {
  const secret = 'unit-test-secret-that-is-at-least-32-bytes-long';
  const ownerToken = await makeSessionToken({ id: 1, username: 'owner', role: 'owner' }, secret);
  const staffToken = await makeSessionToken({ id: 2, username: 'staff', role: 'staff' }, secret);
  const fakeDb = {
    prepare() {
      return { bind() { return { all: async () => ({ results: [] }) }; } };
    },
  };
  const ownerResponse = await worker.fetch(
    new Request('https://example.test/api/admin/vehicles', {
      headers: { Cookie: `vantai_session=${ownerToken}` },
    }),
    { AUTH_SECRET: secret, DB: fakeDb }
  );
  assert.equal(ownerResponse.status, 200);
  assert.deepEqual((await ownerResponse.json()).vehicles, []);

  const staffResponse = await worker.fetch(
    new Request('https://example.test/api/admin/vehicles', {
      headers: { Cookie: `vantai_session=${staffToken}` },
    }),
    { AUTH_SECRET: secret, DB: fakeDb }
  );
  assert.equal(staffResponse.status, 401);
});
