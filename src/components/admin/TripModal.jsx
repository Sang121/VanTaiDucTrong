import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { allowedTripStatuses } from '../../../shared/validation.js';

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function TripModal({ open, trip, vehicles = [], customers = [], onClose, onSaved }) {
  const [form, setForm] = useState({
    customer_id: '',
    customer_name: '',
    customer_phone: '',
    origin: '',
    destination: '',
    cargo_type: '',
    cargo_weight: '',
    desired_time: '',
    vehicle_id: '',
    driver_name: '',
    trip_date: todayISO(),
    status: 'completed',
    revenue: '',
    payment_status: 'paid',
    owner_note: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (trip) {
      setForm({
        customer_id: trip.customer_id || '',
        customer_name: trip.customer_name || '',
        customer_phone: trip.customer_phone || '',
        origin: trip.origin || '',
        destination: trip.destination || '',
        cargo_type: trip.cargo_type || '',
        cargo_weight: trip.cargo_weight || '',
        desired_time: trip.desired_time || '',
        vehicle_id: trip.vehicle_id ? String(trip.vehicle_id) : '',
        driver_name: trip.driver_name || '',
        trip_date: trip.trip_date || todayISO(),
        status: trip.status || 'pending',
        revenue: trip.revenue ? String(trip.revenue) : '',
        payment_status: trip.payment_status || 'unpaid',
        owner_note: trip.owner_note || '',
      });
    } else {
      const firstVeh = vehicles[0];
      setForm({
        customer_id: '',
        customer_name: '',
        customer_phone: '',
        origin: '',
        destination: '',
        cargo_type: '',
        cargo_weight: '',
        desired_time: '',
        vehicle_id: firstVeh ? String(firstVeh.id) : '',
        driver_name: firstVeh ? firstVeh.driver_name : '',
        trip_date: todayISO(),
        status: 'completed',
        revenue: '',
        payment_status: 'paid',
        owner_note: '',
      });
    }
  }, [open, trip, vehicles]);

  if (!open) return null;

  const statusOptions = allowedTripStatuses(trip?.id ? trip.status : null);
  const statusLabels = {
    pending: 'Chờ xác nhận',
    in_transit: 'Đang vận chuyển',
    completed: 'Hoàn thành',
    cancelled: 'Đã hủy',
  };

  function handleSelectCustomer(custId) {
    const c = customers.find((item) => String(item.id) === String(custId));
    if (c) {
      setForm((f) => ({
        ...f,
        customer_id: String(c.id),
        customer_name: c.name,
        customer_phone: c.phone,
      }));
    } else {
      setForm((f) => ({ ...f, customer_id: '' }));
    }
  }

  function handleSelectVehicle(vehId) {
    const v = vehicles.find((item) => String(item.id) === String(vehId));
    setForm((f) => ({
      ...f,
      vehicle_id: vehId,
      driver_name: v ? v.driver_name : f.driver_name,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...form,
        customer_id: form.customer_id ? Number(form.customer_id) : null,
        vehicle_id: form.vehicle_id ? Number(form.vehicle_id) : null,
        revenue: Number(form.revenue) || 0,
      };
      if (trip?.id) {
        await api.updateTrip(trip.id, payload);
      } else {
        await api.createTrip(payload);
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
      <div className="bg-white w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base sm:text-lg text-slate-900">
              {trip?.id ? `Cập nhật chuyến ${trip.tracking_code}` : 'Ghi nhận chuyến xe & doanh thu mới'}
            </h3>
            <p className="text-xs text-slate-500">
              Thao tác nhanh — tự động liên kết khách hàng và doanh thu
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

          {!trip?.id && customers.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Chọn nhanh khách quen (hoặc nhập mới bên dưới)
              </label>
              <select
                value={form.customer_id}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-slate-50"
              >
                <option value="">-- Nhập khách hàng mới --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone}) {c.company ? `- ${c.company}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tên khách hàng <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.customer_name}
                onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                placeholder="VD: Chị Lan Hương"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số điện thoại <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={form.customer_phone}
                onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                placeholder="0909..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Điểm đi <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.origin}
                onChange={(e) => setForm({ ...form, origin: e.target.value })}
                placeholder="KCN Tân Bình..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Điểm đến <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
                placeholder="TP. Cần Thơ..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Loại hàng</label>
              <input
                type="text"
                value={form.cargo_type}
                onChange={(e) => setForm({ ...form, cargo_type: e.target.value })}
                placeholder="Bao bì, gỗ..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Khối lượng</label>
              <input
                type="text"
                value={form.cargo_weight}
                onChange={(e) => setForm({ ...form, cargo_weight: e.target.value })}
                placeholder="2.5 tấn"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Thời gian mong muốn</label>
              <input
                type="text"
                maxLength={120}
                value={form.desired_time}
                onChange={(e) => setForm({ ...form, desired_time: e.target.value })}
                placeholder="VD: Sáng 8–10 giờ"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày chạy / thu</label>
              <input
                type="date"
                required
                value={form.trip_date}
                onChange={(e) => setForm({ ...form, trip_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Yêu cầu / ghi chú của khách</label>
            <textarea
              rows={2}
              maxLength={1000}
              value={form.customer_note}
              onChange={(e) => setForm({ ...form, customer_note: e.target.value })}
              placeholder="Ghi chú khách gửi kèm yêu cầu đặt xe..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Xe thực hiện</label>
              <select
                value={form.vehicle_id}
                onChange={(e) => handleSelectVehicle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">-- Chưa gán xe --</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.plate_number} — {v.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tài xế phụ trách</label>
              <input
                type="text"
                value={form.driver_name}
                onChange={(e) => setForm({ ...form, driver_name: e.target.value })}
                placeholder="Tên tài xế"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Doanh thu cước (VNĐ)
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.revenue}
                onChange={(e) => setForm({ ...form, revenue: e.target.value })}
                placeholder="VD: 2500000"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-emerald-700 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Trạng thái chuyến</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                disabled={statusOptions.length <= 1}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white disabled:bg-slate-100"
              >
                {statusOptions.map((status) => (
                  <option key={status} value={status}>{statusLabels[status]}</option>
                ))}
              </select>
              {statusOptions.length <= 1 && <p className="text-[11px] text-slate-500 mt-1">Trạng thái này không thể chuyển ngược.</p>}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Thanh toán</label>
              <select
                value={form.payment_status}
                onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="paid">Đã thu tiền</option>
                <option value="unpaid">Công nợ</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ghi chú nội bộ (tài xế, phụ phí, hẹn thanh toán...)
            </label>
            <input
              type="text"
              value={form.owner_note}
              onChange={(e) => setForm({ ...form, owner_note: e.target.value })}
              placeholder="Ghi chú riêng cho chủ xe..."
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
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Đang lưu...' : trip?.id ? 'Lưu thay đổi' : 'Lưu chuyến xe'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
