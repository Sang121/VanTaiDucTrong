import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFinancialAggregates, keepHighestOdo } from '../shared/financials.js';
import {
  allowedTripStatuses,
  validateCustomer,
  validateExpense,
  validateTrip,
  validateVehicle,
} from '../shared/validation.js';

const sampleTrips = [
  { status: 'completed', payment_status: 'paid', revenue: 500_000, vehicle_id: 1 },
  { status: 'completed', payment_status: 'unpaid', revenue: 200_000, vehicle_id: 1 },
  { status: 'in_transit', payment_status: 'unpaid', revenue: 900_000, vehicle_id: 1 },
  { status: 'pending', payment_status: 'paid', revenue: 300_000, vehicle_id: 2 },
  { status: 'cancelled', payment_status: 'paid', revenue: 2_000_000, vehicle_id: 2 },
];

const sampleExpenses = [
  { amount: 100_000, category: 'fuel', vehicle_id: 1 },
  { amount: 50_000, category: 'maintenance', vehicle_id: 1 },
  { amount: 25_000, category: 'toll', vehicle_id: null },
];

test('finance reports include revenue only from completed trips and disclose unallocated expenses', () => {
  const result = buildFinancialAggregates({
    trips: sampleTrips,
    expenses: sampleExpenses,
    vehicles: [
      { id: 1, plate_number: '29E-54814', name: 'Truck', capacity_label: '2 tấn' },
      { id: 2, plate_number: '51D-48219', name: 'Van', capacity_label: '1.5 tấn' },
    ],
  });

  assert.deepEqual(result.summary, {
    totalRevenue: 700_000,
    collectedRevenue: 500_000,
    unpaidRevenue: 200_000,
    totalExpense: 175_000,
    unallocatedExpense: 25_000,
    netProfit: 525_000,
    tripCount: 4,
    completedCount: 2,
    expenseCount: 3,
  });
  assert.deepEqual(result.vehiclePerformance.map(({ trip_count, revenue, total_expense, net_profit }) => ({
    trip_count, revenue, total_expense, net_profit,
  })), [
    { trip_count: 2, revenue: 700_000, total_expense: 150_000, net_profit: 550_000 },
    { trip_count: 0, revenue: 0, total_expense: 0, net_profit: 0 },
  ]);
  assert.equal(result.summary.totalExpense - result.summary.unallocatedExpense, 150_000);
});

test('fuel amount defaults to liters times unit price but allows actual paid amount override', () => {
  const calculated = validateExpense({
    expense_date: '2026-12-17', category: 'fuel', fuel_liters: 50, fuel_unit_price: 19_900, amount: 0,
  });
  assert.equal(calculated.error, undefined);
  assert.equal(calculated.values.amount, 995_000);

  const actualPaid = validateExpense({
    expense_date: '2026-12-17', category: 'fuel', fuel_liters: 50, fuel_unit_price: 19_900, amount: 1_000_000,
  });
  assert.equal(actualPaid.error, undefined);
  assert.equal(actualPaid.values.amount, 1_000_000);
});

test('trip editor only exposes legal status transitions for an existing trip', () => {
  assert.deepEqual(allowedTripStatuses('pending'), ['pending', 'in_transit', 'completed', 'cancelled']);
  assert.deepEqual(allowedTripStatuses('in_transit'), ['in_transit', 'completed', 'cancelled']);
  assert.deepEqual(allowedTripStatuses('completed'), ['completed']);
  assert.deepEqual(allowedTripStatuses('cancelled'), ['cancelled']);
  assert.deepEqual(allowedTripStatuses(), ['pending', 'in_transit', 'completed', 'cancelled']);
});

test('admin-supported trip, expense, customer, and vehicle fields validate and persist', () => {
  const trip = validateTrip({
    customer_name: 'Khách', customer_phone: '0868667673', origin: 'A', destination: 'B',
    trip_date: '2026-12-17', status: 'pending', desired_time: 'Buổi sáng', customer_note: 'Gọi trước khi đến',
  });
  assert.equal(trip.error, undefined);
  assert.equal(trip.values.desired_time, 'Buổi sáng');
  assert.equal(trip.values.customer_note, 'Gọi trước khi đến');

  const expense = validateExpense({ expense_date: '2026-12-17', category: 'fuel', amount: 1000, trip_id: 42 });
  assert.equal(expense.values.trip_id, 42);

  const customer = validateCustomer({ name: 'Nguyễn An', phone: '0868667673', company: 'Công ty A', address: 'Hà Nội' });
  assert.equal(customer.values.company, 'Công ty A');
  assert.equal(customer.values.address, 'Hà Nội');

  const vehicle = validateVehicle({
    plate_number: '29E-54814', name: 'Xe tải', capacity_label: '2 tấn', vehicle_type: 'van', notes: 'Ghi chú xe',
  });
  assert.equal(vehicle.values.vehicle_type, 'van');
  assert.equal(vehicle.values.notes, 'Ghi chú xe');
});

test('ODO is a high-water reading and cannot be lowered', () => {
  assert.equal(keepHighestOdo(84_650, 80_000), 84_650);
  assert.equal(keepHighestOdo(84_650, 90_000), 90_000);
  assert.equal(keepHighestOdo(null, 100), 100);
});
