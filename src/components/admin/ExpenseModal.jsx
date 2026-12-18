import { useEffect, useState } from 'react';
import { Fuel, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_MAP } from '../../../shared/companyConfig.js';
import { formatVND } from '../../lib/format.js';

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function estimateFuelAmount(liters, unitPrice) {
  const parsedLiters = Number(liters);
  const parsedPrice = Number(unitPrice);
  return parsedLiters > 0 && parsedPrice > 0 ? Math.round(parsedLiters * parsedPrice) : null;
}

export default function ExpenseModal({ open, expense, vehicles = [], onClose, onSaved }) {
  const [form, setForm] = useState({
    expense_date: todayISO(),
    vehicle_id: '',
    trip_id: '',
    category: 'fuel',
    subcategory: 'Dầu Diesel 0.05S',
    fuel_liters: '',
    fuel_unit_price: '19900',
    odo_km: '',
    amount: '',
    vendor: '',
    description: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fuelAmountOverridden, setFuelAmountOverridden] = useState(false);
  const [tripChoices, setTripChoices] = useState([]);
  const [tripChoicesLoading, setTripChoicesLoading] = useState(false);
  const [tripChoicesError, setTripChoicesError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setTripChoicesLoading(true);
    setTripChoicesError('');
    api.getTrips()
      .then((data) => { if (active) setTripChoices(data.trips || []); })
      .catch((err) => { if (active) setTripChoicesError(err.message || 'Không tải được danh sách chuyến.'); })
      .finally(() => { if (active) setTripChoicesLoading(false); });
    return () => { active = false; };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (expense) {
      const estimate = estimateFuelAmount(expense.fuel_liters, expense.fuel_unit_price);
      setFuelAmountOverridden(
        expense.category === 'fuel' && Boolean(expense.amount) &&
        (estimate === null || Number(expense.amount) !== estimate)
      );
      setForm({
        expense_date: expense.expense_date || todayISO(),
        vehicle_id: expense.vehicle_id ? String(expense.vehicle_id) : '',
        trip_id: expense.trip_id ? String(expense.trip_id) : '',
        category: expense.category || 'fuel',
        subcategory: expense.subcategory || '',
        fuel_liters: expense.fuel_liters != null ? String(expense.fuel_liters) : '',
        fuel_unit_price: expense.fuel_unit_price != null ? String(expense.fuel_unit_price) : '',
        odo_km: expense.odo_km != null ? String(expense.odo_km) : '',
        amount: expense.amount ? String(expense.amount) : '',
        vendor: expense.vendor || '',
        description: expense.description || '',
      });
    } else {
      setFuelAmountOverridden(false);
      const firstVeh = vehicles[0];
      setForm({
        expense_date: todayISO(),
        vehicle_id: firstVeh ? String(firstVeh.id) : '',
        trip_id: '',
        category: 'fuel',
        subcategory: 'Dầu Diesel 0.05S',
        fuel_liters: '',
        fuel_unit_price: '19900',
        odo_km: '',
        amount: '',
        vendor: '',
        description: '',
      });
    }
  }, [open, expense, vehicles]);

  if (!open) return null;

  const activeCategoryCfg = EXPENSE_CATEGORY_MAP[form.category];
  const isFuel = form.category === 'fuel';
  const showOdo = form.category === 'fuel' || form.category === 'maintenance';
  const fuelEstimate = isFuel ? estimateFuelAmount(form.fuel_liters, form.fuel_unit_price) : null;

  function handleCategoryChange(catKey) {
    const cfg = EXPENSE_CATEGORY_MAP[catKey];
    setFuelAmountOverridden(false);
    setForm((f) => ({
      ...f,
      category: catKey,
      subcategory: cfg?.subcategories?.[0] || '',
    }));
  }

  function handleFuelChange(field, value) {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      const liters = field === 'fuel_liters' ? value : next.fuel_liters;
      const price = field === 'fuel_unit_price' ? value : next.fuel_unit_price;
      if (!fuelAmountOverridden) {
        const estimate = estimateFuelAmount(liters, price);
        next.amount = estimate === null ? '' : String(estimate);
      }
      return next;
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        vehicle_id: form.vehicle_id ? Number(form.vehicle_id) : null,
        trip_id: form.trip_id ? Number(form.trip_id) : null,
        fuel_liters: isFuel && form.fuel_liters !== '' ? Number(form.fuel_liters) : null,
        fuel_unit_price: isFuel && form.fuel_unit_price !== '' ? Number(form.fuel_unit_price) : null,
        odo_km: showOdo && form.odo_km !== '' ? Number(form.odo_km) : null,
        amount: Number(form.amount) || 0,
      };
      if (expense?.id) {
        await api.updateExpense(expense.id, payload);
      } else {
        await api.createExpense(payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base sm:text-lg text-slate-900">
              {expense?.id ? 'Sửa khoản chi phí' : 'Nhập nhanh chi phí vận hành'}
            </h3>
            <p className="text-xs text-slate-500">
              Chọn nhóm chi phí, xe và số tiền — tính tự động tiền dầu theo lít
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          )}

          {/* Category quick pills */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              1. Nhóm chi phí
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => {
                const active = form.category === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => handleCategoryChange(cat.key)}
                    className={`px-2.5 py-2 rounded-xl text-xs font-semibold border text-left transition cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Subcategory quick chips */}
          {activeCategoryCfg && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Hạng mục chi tiết
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {activeCategoryCfg.subcategories.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setForm({ ...form, subcategory: sub })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer transition ${
                      form.subcategory === sub
                        ? 'bg-amber-100 border-amber-400 text-amber-900 font-semibold'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={form.subcategory}
                onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                placeholder="Hoặc nhập tên hạng mục cụ thể..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày chi</label>
              <input
                type="date"
                required
                value={form.expense_date}
                onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Áp dụng cho xe</label>
              <select
                value={form.vehicle_id}
                onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">-- Chi phí chung đội xe --</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate_number} ({v.name})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Liên kết với chuyến xe (không bắt buộc)</label>
            <select
              value={form.trip_id}
              onChange={(e) => setForm({ ...form, trip_id: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="">-- Không gắn với chuyến --</option>
              {form.trip_id && !tripChoices.some((trip) => String(trip.id) === form.trip_id) && (
                <option value={form.trip_id}>Chuyến #{form.trip_id} (không tải được thông tin)</option>
              )}
              {tripChoices.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.tracking_code} — {trip.customer_name}: {trip.origin} → {trip.destination}
                </option>
              ))}
            </select>
            {tripChoicesLoading && <p className="text-[11px] text-slate-500 mt-1">Đang tải danh sách chuyến…</p>}
            {tripChoicesError && <p className="text-[11px] text-amber-700 mt-1">{tripChoicesError} Có thể lưu chi phí mà không liên kết chuyến.</p>}
          </div>

          {/* Fuel special fields */}
          {isFuel && (
            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <Fuel className="w-4 h-4 text-amber-600" />
                Chi tiết đổ xăng / dầu
              </div>
              <p className="text-[11px] text-amber-900/80">
                Thành tiền được gợi ý theo số lít × đơn giá; có thể nhập số thực trả khác để ghi nhận hóa đơn.
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số lít</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={form.fuel_liters}
                    onChange={(e) => handleFuelChange('fuel_liters', e.target.value)}
                    placeholder="VD: 50"
                    className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Đơn giá (đ/lít)
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={form.fuel_unit_price}
                    onChange={(e) => handleFuelChange('fuel_unit_price', e.target.value)}
                    placeholder="19900"
                    className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Số km ODO
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.odo_km}
                    onChange={(e) => setForm({ ...form, odo_km: e.target.value })}
                    placeholder="84500"
                    className="w-full px-2.5 py-2 rounded-lg border border-amber-300 bg-white text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ODO for maintenance */}
          {!isFuel && showOdo && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số km ODO lúc bảo dưỡng (tự cập nhật ODO xe nếu lớn hơn)
              </label>
              <input
                type="number"
                min="0"
                value={form.odo_km}
                onChange={(e) => setForm({ ...form, odo_km: e.target.value })}
                placeholder="VD: 132500"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isFuel ? 'Số tiền thực trả (VNĐ)' : 'Thành tiền (VNĐ)'} <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min="1"
                step="1"
                value={form.amount}
                onChange={(e) => {
                  if (isFuel) setFuelAmountOverridden(true);
                  setForm({ ...form, amount: e.target.value });
                }}
                placeholder="VD: 950000"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-rose-700 tabular-nums"
              />
              {Number(form.amount) > 0 && (
                <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  Hiển thị: {formatVND(form.amount)}
                </div>
              )}
              {isFuel && fuelEstimate !== null && (
                <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                  Ước tính theo lít × đơn giá: {formatVND(fuelEstimate)}
                  {Number(form.amount) !== fuelEstimate && Number(form.amount) > 0
                    ? ` • Lệch số thực trả: ${formatVND(Number(form.amount) - fuelEstimate)}`
                    : ''}
                  {Number(form.amount) !== fuelEstimate && (
                    <button
                      type="button"
                      onClick={() => {
                        setFuelAmountOverridden(false);
                        setForm((current) => ({ ...current, amount: String(fuelEstimate) }));
                      }}
                      className="ml-1 font-semibold text-amber-800 underline"
                    >Dùng số ước tính</button>
                  )}
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nơi chi / Gara / Trạm xăng
              </label>
              <input
                type="text"
                value={form.vendor}
                onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                placeholder="Petrolimex, Gara Minh Quân, VETC..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả / Ghi chú</label>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="VD: Đổ dầu đầy bình chạy tuyến Cần Thơ"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : expense?.id ? 'Cập nhật chi phí' : 'Lưu khoản chi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
