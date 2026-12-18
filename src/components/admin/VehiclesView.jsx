import { useState } from 'react';
import { AlertTriangle, Edit3, Plus, ShieldCheck, Trash2, Truck, Wrench, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDateVN } from '../../lib/format.js';

const VEHICLE_STATUS_META = {
  active: { label: 'Đang hoạt động', className: 'bg-emerald-50 text-emerald-700' },
  maintenance: { label: 'Đang bảo dưỡng', className: 'bg-amber-50 text-amber-700' },
  inactive: { label: 'Ngừng khai thác', className: 'bg-slate-100 text-slate-600' },
};

const VEHICLE_STATUS_OPTIONS = [
  { value: 'active', label: 'Đang hoạt động' },
  { value: 'maintenance', label: 'Đang bảo dưỡng' },
  { value: 'inactive', label: 'Ngừng khai thác' },
];

const VEHICLE_TYPE_OPTIONS = [
  { value: 'truck', label: 'Xe tải' },
  { value: 'van', label: 'Xe van' },
  { value: 'other', label: 'Khác' },
];

export default function VehiclesView({ vehicles = [], alerts = [], onMutated }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    plate_number: '',
    name: '',
    vehicle_type: 'truck',
    capacity_label: '',
    driver_name: '',
    driver_phone: '',
    current_odo: '',
    next_maintenance_odo: '',
    registration_expiry: '',
    insurance_expiry: '',
    status: 'active',
    notes: '',
  });
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  function openAdd() {
    setEditing(null);
    setError('');
    setForm({
      plate_number: '',
      name: '',
      vehicle_type: 'truck',
      capacity_label: '',
      driver_name: '',
      driver_phone: '',
      current_odo: '0',
      next_maintenance_odo: '10000',
      registration_expiry: '',
      insurance_expiry: '',
      status: 'active',
      notes: '',
    });
    setModalOpen(true);
  }

  function openEdit(v) {
    setEditing(v);
    setError('');
    setForm({
      plate_number: v.plate_number || '',
      name: v.name || '',
      vehicle_type: v.vehicle_type || 'truck',
      capacity_label: v.capacity_label || '',
      driver_name: v.driver_name || '',
      driver_phone: v.driver_phone || '',
      current_odo: String(v.current_odo ?? 0),
      next_maintenance_odo: String(v.next_maintenance_odo ?? 0),
      registration_expiry: v.registration_expiry || '',
      insurance_expiry: v.insurance_expiry || '',
      status: v.status || 'active',
      notes: v.notes || '',
    });
    setModalOpen(true);
  }

  async function handleDelete(v) {
    const confirmed = window.confirm(
      `Xóa hẳn xe ${v.plate_number}? Các chuyến và chi phí lịch sử vẫn được giữ lại nhưng sẽ không còn liên kết với xe này.`
    );
    if (!confirmed) return;
    setDeleteError('');
    setDeletingId(v.id);
    try {
      await api.deleteVehicle(v.id);
      onMutated?.();
    } catch (err) {
      setDeleteError(err.message || 'Không xóa được xe.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        current_odo: Number(form.current_odo) || 0,
        next_maintenance_odo: Number(form.next_maintenance_odo) || 0,
      };
      if (editing) {
        await api.updateVehicle(editing.id, payload);
      } else {
        await api.createVehicle(payload);
      }
      setModalOpen(false);
      onMutated?.();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Đội xe &amp; Cảnh báo bảo dưỡng</h2>
          <p className="text-xs text-slate-500">
            Theo dõi số km ODO, mốc thay dầu bảo dưỡng, hạn đăng kiểm và bảo hiểm từng xe
          </p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Thêm xe mới
        </button>
      </div>

      {deleteError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">{deleteError}</div>}

      {/* Vehicle cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {vehicles.map((v) => {
          const vAlerts = alerts.filter((a) => a.vehicle_id === v.id);
          const vehicleStatus = VEHICLE_STATUS_META[v.status] || VEHICLE_STATUS_META.inactive;
          const remainingKm = (v.next_maintenance_odo || 0) - (v.current_odo || 0);
          const progressPct =
            v.next_maintenance_odo > 0
              ? Math.min(100, Math.max(8, ((5000 - remainingKm) / 5000) * 100))
              : 0;

          return (
            <div
              key={v.id}
              className={`bg-white rounded-2xl p-5 border space-y-3.5 ${
                vAlerts.some((a) => a.severity === 'high')
                  ? 'border-rose-300 shadow-xs'
                  : vAlerts.length > 0
                  ? 'border-amber-300'
                  : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center">
                    <Truck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-base text-slate-900">
                        {v.plate_number}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          v.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700'
                            : vehicleStatus.className
                        }`}
                      >
                        {vehicleStatus.label}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-700">
                      {v.name} — {v.capacity_label}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEdit(v)}
                    className="p-2 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                    title="Cập nhật thông số xe"
                    aria-label={`Sửa xe ${v.plate_number}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(v)}
                    disabled={deletingId === v.id}
                    className="p-2 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer disabled:opacity-50"
                    title="Xóa hẳn xe"
                    aria-label={`Xóa xe ${v.plate_number}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                <div>
                  <span className="text-slate-500">Tài xế mặc định:</span>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {v.driver_name || 'Chưa gán'} {v.driver_phone ? `(${v.driver_phone})` : ''}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Số km ODO hiện tại:</span>
                  <div className="font-mono font-bold text-slate-900 mt-0.5">
                    {(v.current_odo || 0).toLocaleString('vi-VN')} km
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Hạn đăng kiểm:</span>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {v.registration_expiry ? formatDateVN(v.registration_expiry) : 'Chưa nhập'}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Hạn bảo hiểm:</span>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {v.insurance_expiry ? formatDateVN(v.insurance_expiry) : 'Chưa nhập'}
                  </div>
                </div>
              </div>

              {v.next_maintenance_odo > 0 && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600 flex items-center gap-1">
                      <Wrench className="w-3.5 h-3.5 text-slate-400" />
                      Mốc bảo dưỡng tiếp: {v.next_maintenance_odo.toLocaleString('vi-VN')} km
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        remainingKm <= 1000 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {remainingKm <= 0
                        ? `Quá ${Math.abs(remainingKm).toLocaleString('vi-VN')} km`
                        : `Còn ${remainingKm.toLocaleString('vi-VN')} km`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        remainingKm <= 1000 ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              )}

              {vAlerts.length > 0 ? (
                <div className="space-y-1.5">
                  {vAlerts.map((a) => (
                    <div
                      key={a.id}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                        a.severity === 'high'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{a.title}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-emerald-700 flex items-center gap-1.5 font-medium">
                  <ShieldCheck className="w-4 h-4" /> Giấy tờ &amp; bảo dưỡng đều đang ở trạng thái tốt
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add/Edit Vehicle Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg">{editing ? `Sửa thông tin xe ${editing.plate_number}` : 'Thêm xe mới'}</h3>
              <button onClick={() => setModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs">{error}</div>}
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Biển số xe *</label>
                  <input
                    required
                    value={form.plate_number}
                    onChange={(e) => setForm({ ...form, plate_number: e.target.value })}
                    placeholder="51D-123.45"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tên xe *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Hyundai Mighty"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Tải trọng / Loại thùng *</label>
                <input
                  required
                  value={form.capacity_label}
                  onChange={(e) => setForm({ ...form, capacity_label: e.target.value })}
                  placeholder="Xe tải 3.5 tấn (Mui bạt)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label htmlFor="vehicle-type" className="block text-xs font-semibold mb-1">Phân loại xe</label>
                <select
                  id="vehicle-type"
                  value={form.vehicle_type}
                  onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}
                  className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  {VEHICLE_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="vehicle-status" className="block text-xs font-semibold mb-1">Trạng thái xe</label>
                <select
                  id="vehicle-status"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full min-h-10 px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  {VEHICLE_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Chỉ xe đang hoạt động được tính trong số lượng hiển thị trên trang khách hàng.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Tài xế</label>
                  <input
                    value={form.driver_name}
                    onChange={(e) => setForm({ ...form, driver_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">SĐT tài xế</label>
                  <input
                    value={form.driver_phone}
                    onChange={(e) => setForm({ ...form, driver_phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">ODO hiện tại (km, không giảm)</label>
                  <input
                    type="number"
                    min={editing?.current_odo ?? 0}
                    value={form.current_odo}
                    onChange={(e) => setForm({ ...form, current_odo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Mốc bảo dưỡng kế tiếp (km)</label>
                  <input
                    type="number"
                    value={form.next_maintenance_odo}
                    onChange={(e) => setForm({ ...form, next_maintenance_odo: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Hạn đăng kiểm</label>
                  <input
                    type="date"
                    value={form.registration_expiry}
                    onChange={(e) => setForm({ ...form, registration_expiry: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Hạn bảo hiểm</label>
                  <input
                    type="date"
                    value={form.insurance_expiry}
                    onChange={(e) => setForm({ ...form, insurance_expiry: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="vehicle-notes" className="block text-xs font-semibold mb-1">Ghi chú nội bộ</label>
                <textarea
                  id="vehicle-notes"
                  rows={3}
                  maxLength={1000}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Ghi chú riêng về tình trạng hoặc yêu cầu vận hành của xe..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold cursor-pointer"
                >
                  Lưu thông tin xe
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
