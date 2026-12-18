import { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDateVN, formatVND } from '../../lib/format.js';
import { PaymentStatusBadge, TripStatusBadge } from '../StatusBadge.jsx';

export default function TripsView({ vehicles = [], onAddTrip, onEditTrip, refreshSignal, onMutated }) {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    status: 'all',
    payment_status: 'all',
    vehicle_id: 'all',
    from: '',
    to: '',
    q: '',
  });
  const [dateDraft, setDateDraft] = useState({ from: '', to: '' });

  async function loadTrips(query = filters) {
    setLoading(true);
    setError('');
    try {
      const res = await api.getTrips(query);
      setTrips(res.trips || []);
    } catch (err) {
      setTrips([]);
      setError(err.message || 'Không tải được danh sách chuyến xe.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTrips();
  }, [filters.status, filters.payment_status, filters.vehicle_id, refreshSignal]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    if (Boolean(dateDraft.from) !== Boolean(dateDraft.to)) {
      setError('Vui lòng chọn cả ngày bắt đầu và ngày kết thúc.');
      return;
    }
    const nextFilters = { ...filters, from: dateDraft.from, to: dateDraft.to };
    setFilters(nextFilters);
    loadTrips(nextFilters);
  }

  async function quickUpdate(trip, patch) {
    setError('');
    try {
      await api.updateTrip(trip.id, patch);
      await loadTrips();
      onMutated?.();
    } catch (err) {
      setError(err.message || 'Không cập nhật được chuyến xe.');
    }
  }

  async function handleDelete(trip) {
    if (!window.confirm(`Xóa chuyến ${trip.tracking_code} (${trip.customer_name})?`)) return;
    setError('');
    try {
      await api.deleteTrip(trip.id);
      await loadTrips();
      onMutated?.();
    } catch (err) {
      setError(err.message || 'Không xóa được chuyến xe.');
    }
  }

  const completedTrips = trips.filter((t) => t.status === 'completed');
  const totalRevenue = completedTrips.reduce((s, t) => s + (t.revenue || 0), 0);
  const unpaidTotal = completedTrips
    .filter((t) => t.payment_status === 'unpaid')
    .reduce((s, t) => s + (t.revenue || 0), 0);

  return (
    <div className="space-y-4">
      {/* Header & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Quản lý Chuyến xe &amp; Doanh thu</h2>
          <p className="text-xs text-slate-500">
            Xử lý yêu cầu đặt xe từ khách, điều xe/tài xế và theo dõi thanh toán / công nợ
          </p>
        </div>
        <button
          onClick={onAddTrip}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Thêm chuyến / Doanh thu
        </button>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white rounded-xl p-3.5 border border-slate-200">
          <div className="text-xs text-slate-500">Số chuyến (theo lọc)</div>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
            {trips.length} chuyến
          </div>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-slate-200">
          <div className="text-xs text-slate-500">Doanh thu chuyến hoàn thành</div>
          <div className="text-lg sm:text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
            {formatVND(totalRevenue)}
          </div>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-slate-200">
          <div className="text-xs text-slate-500">Công nợ chuyến hoàn thành</div>
          <div className="text-lg sm:text-xl font-extrabold text-rose-600 tabular-nums mt-0.5">
            {formatVND(unpaidTotal)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-3">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all', label: 'Tất cả' },
            { key: 'pending', label: 'Chờ xác nhận' },
            { key: 'in_transit', label: 'Đang vận chuyển' },
            { key: 'completed', label: 'Hoàn thành' },
            { key: 'cancelled', label: 'Đã hủy' },
          ].map((st) => (
            <button
              key={st.key}
              onClick={() => setFilters((f) => ({ ...f, status: st.key }))}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                filters.status === st.key
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="grid sm:grid-cols-7 gap-2.5">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
              placeholder="Tìm mã chuyến, tên khách, SĐT, tuyến đường..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm sm:col-span-2"
            />
          </div>
          <select
            value={filters.payment_status}
            onChange={(e) => setFilters((f) => ({ ...f, payment_status: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">Tất cả thanh toán</option>
            <option value="paid">Đã thu tiền</option>
            <option value="unpaid">Đang công nợ</option>
          </select>
          <select
            value={filters.vehicle_id}
            onChange={(e) => setFilters((f) => ({ ...f, vehicle_id: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">Tất cả xe</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate_number}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateDraft.from}
            onChange={(e) => setDateDraft((range) => ({ ...range, from: e.target.value }))}
            aria-label="Từ ngày"
            title="Ngày bắt đầu"
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <input
            type="date"
            value={dateDraft.to}
            onChange={(e) => setDateDraft((range) => ({ ...range, to: e.target.value }))}
            aria-label="Đến ngày"
            title="Ngày kết thúc"
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <button type="submit" className="min-h-10 px-3 py-2 rounded-xl bg-amber-500 text-slate-950 text-sm font-bold">Lọc chuyến</button>
        </form>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">
        <div className="flex flex-wrap items-center justify-between gap-2"><span>{error}</span>
          <button type="button" onClick={loadTrips} className="min-h-10 rounded-lg border border-rose-300 px-3 font-semibold">Thử lại</button>
        </div>
      </div>}

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-3 px-4 font-semibold">Mã / Ngày</th>
                <th className="py-3 px-4 font-semibold">Khách hàng</th>
                <th className="py-3 px-4 font-semibold">Tuyến đường &amp; Hàng</th>
                <th className="py-3 px-4 font-semibold">Xe / Tài xế</th>
                <th className="py-3 px-4 font-semibold">Trạng thái</th>
                <th className="py-3 px-4 font-semibold text-right">Doanh thu</th>
                <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Đang tải danh sách chuyến xe...
                  </td>
                </tr>
              ) : trips.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Không có chuyến xe nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                trips.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 align-top">
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {t.tracking_code}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{formatDateVN(t.trip_date)}</div>
                      {t.source === 'web' && (
                        <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold">
                          Đặt qua Web
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-slate-900">{t.customer_name}</div>
                      <div className="text-xs text-slate-500 font-mono">{t.customer_phone}</div>
                    </td>
                    <td className="py-3 px-4 align-top max-w-[240px]">
                      <div className="font-medium text-slate-900">
                        {t.origin} → {t.destination}
                      </div>
                      {(t.cargo_type || t.cargo_weight) && (
                        <div className="text-xs text-slate-500 mt-0.5">
                          {t.cargo_type} {t.cargo_weight ? `(${t.cargo_weight})` : ''}
                        </div>
                      )}
                      {t.customer_note && (
                        <div className="text-[11px] text-amber-700 mt-0.5 italic">
                          Khách nhắn: {t.customer_note}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top">
                      {t.plate_number ? (
                        <div>
                          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                            {t.plate_number}
                          </span>
                          <div className="text-xs text-slate-500 mt-1">{t.driver_name}</div>
                        </div>
                      ) : (
                        <button
                          onClick={() => onEditTrip(t)}
                          className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                        >
                          + Gán xe ngay
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top space-y-1.5">
                      <div>
                        <TripStatusBadge status={t.status} />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <PaymentStatusBadge status={t.payment_status} />
                        {t.status !== 'cancelled' && t.payment_status === 'unpaid' && (
                          <button
                            onClick={() => quickUpdate(t, { payment_status: 'paid' })}
                            className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                            title="Đánh dấu đã thu tiền"
                          >
                            Thu tiền
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatVND(t.revenue)}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {t.status === 'pending' && (
                          <button
                            onClick={() => quickUpdate(t, { status: 'in_transit' })}
                            className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold cursor-pointer"
                            title="Xác nhận & Cho xe chạy"
                          >
                            Chạy xe
                          </button>
                        )}
                        {t.status === 'in_transit' && (
                          <button
                            onClick={() => quickUpdate(t, { status: 'completed' })}
                            className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold cursor-pointer"
                            title="Đánh dấu hoàn thành"
                          >
                            <Check className="w-3.5 h-3.5 inline mr-0.5" />
                            Xong
                          </button>
                        )}
                        <button
                          onClick={() => onEditTrip(t)}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="Sửa chi tiết"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(t)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                          title="Xóa"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card List */}
      <div className="md:hidden">{loading ? <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-500" role="status">Đang tải chuyến xe...</div> : !error && trips.length === 0 ? <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-500">Chưa có chuyến xe phù hợp.</div> : null}</div>
      <div className="md:hidden space-y-3">
        {trips.map((t) => (
          <div key={t.id} className="bg-white rounded-2xl p-4 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-slate-900">{t.tracking_code}</span>
                <span className="text-xs text-slate-500">{formatDateVN(t.trip_date)}</span>
              </div>
              <TripStatusBadge status={t.status} />
            </div>

            <div>
              <div className="font-bold text-slate-900">{t.customer_name} • {t.customer_phone}</div>
              <div className="text-sm text-slate-700 mt-0.5">
                {t.origin} → {t.destination}
              </div>
              {t.plate_number && (
                <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <Truck className="w-3.5 h-3.5" /> {t.plate_number} ({t.driver_name})
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-900 tabular-nums">{formatVND(t.revenue)}</span>
                <PaymentStatusBadge status={t.payment_status} />
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {t.status === 'pending' && (
                  <button onClick={() => quickUpdate(t, { status: 'in_transit' })} className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold">Chạy xe</button>
                )}
                {t.status === 'in_transit' && (
                  <button onClick={() => quickUpdate(t, { status: 'completed' })} className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold">Xong</button>
                )}
                {t.payment_status === 'unpaid' && t.status !== 'cancelled' && (
                  <button
                    onClick={() => quickUpdate(t, { payment_status: 'paid' })}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold"
                  >Đã thu</button>
                )}
                <button onClick={() => onEditTrip(t)} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">Sửa</button>
                <button onClick={() => handleDelete(t)} className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold">Xóa</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
