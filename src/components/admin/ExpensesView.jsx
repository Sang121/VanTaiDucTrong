import { useEffect, useState } from 'react';
import { Edit3, Fuel, Plus, Search, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { EXPENSE_CATEGORIES } from '../../../shared/companyConfig.js';
import { formatDateVN, formatVND } from '../../lib/format.js';
import { ExpenseCategoryBadge } from '../StatusBadge.jsx';

export default function ExpensesView({
  vehicles = [],
  onAddExpense,
  onEditExpense,
  refreshSignal,
  onMutated,
}) {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({
    category: 'all',
    vehicle_id: 'all',
    from: '',
    to: '',
    q: '',
  });

  async function loadExpenses() {
    setLoading(true);
    setError('');
    try {
      const res = await api.getExpenses(filters);
      setExpenses(res.expenses || []);
    } catch (err) {
      setExpenses([]);
      setError(err.message || 'Không tải được danh sách chi phí.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadExpenses();
  }, [filters.category, filters.vehicle_id, filters.from, filters.to, refreshSignal]);

  async function handleDelete(exp) {
    if (!window.confirm(`Xóa khoản chi "${exp.subcategory || exp.category}" (${formatVND(exp.amount)})?`)) return;
    setError('');
    try {
      await api.deleteExpense(exp.id);
      await loadExpenses();
      onMutated?.();
    } catch (err) {
      setError(err.message || 'Không xóa được khoản chi phí.');
    }
  }

  const totalAmount = expenses.reduce((s, e) => s + (e.amount || 0), 0);
  const totalFuelLiters = expenses
    .filter((e) => e.category === 'fuel' && e.fuel_liters)
    .reduce((s, e) => s + Number(e.fuel_liters || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Quản lý Chi phí vận hành</h2>
          <p className="text-xs text-slate-500">
            Theo dõi chi tiết xăng dầu, bảo dưỡng sửa chữa, cầu đường BOT, lương tài xế &amp; phí phát sinh
          </p>
        </div>
        <button
          onClick={onAddExpense}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm cursor-pointer shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Nhập nhanh chi phí
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl p-3.5 border border-slate-200">
          <div className="text-xs text-slate-500">Số phiếu chi (theo lọc)</div>
          <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
            {expenses.length} khoản
          </div>
        </div>
        <div className="bg-white rounded-xl p-3.5 border border-slate-200">
          <div className="text-xs text-slate-500">Tổng chi phí</div>
          <div className="text-lg sm:text-xl font-extrabold text-rose-600 tabular-nums mt-0.5">
            {formatVND(totalAmount)}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white rounded-xl p-3.5 border border-slate-200">
          <div className="text-xs text-slate-500">Tổng lượng nhiên liệu</div>
          <div className="text-lg sm:text-xl font-extrabold text-amber-600 tabular-nums mt-0.5 flex items-center gap-1.5">
            <Fuel className="w-4 h-4" />
            {totalFuelLiters.toLocaleString('vi-VN')} lít
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setFilters((f) => ({ ...f, category: 'all' }))}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              filters.category === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-slate-50 text-slate-600 border-slate-200'
            }`}
          >
            Tất cả nhóm
          </button>
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c.key}
              onClick={() => setFilters((f) => ({ ...f, category: c.key }))}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                filters.category === c.key
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadExpenses();
          }}
          className="grid sm:grid-cols-4 gap-2.5"
        >
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
              placeholder="Tìm mô tả, gara, trạm xăng..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <select
            value={filters.vehicle_id}
            onChange={(e) => setFilters((f) => ({ ...f, vehicle_id: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="all">Tất cả xe</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate_number} — {v.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={filters.from}
            onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            title="Từ ngày"
          />
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
            title="Đến ngày"
          />
        </form>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">
        <div className="flex flex-wrap items-center justify-between gap-2"><span>{error}</span>
          <button type="button" onClick={loadExpenses} className="min-h-10 rounded-lg border border-rose-300 px-3 font-semibold">Thử lại</button>
        </div>
      </div>}

      {/* Desktop Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-3 px-4 font-semibold">Ngày chi</th>
                <th className="py-3 px-4 font-semibold">Biển số xe</th>
                <th className="py-3 px-4 font-semibold">Danh mục &amp; Chi tiết</th>
                <th className="py-3 px-4 font-semibold">Thông số (Lít / ODO)</th>
                <th className="py-3 px-4 font-semibold">Nơi chi / Diễn giải</th>
                <th className="py-3 px-4 font-semibold text-right">Thành tiền</th>
                <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Đang tải dữ liệu chi phí...
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Chưa có khoản chi phí nào phù hợp.
                  </td>
                </tr>
              ) : (
                expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-4 align-top text-slate-700 whitespace-nowrap">
                      {formatDateVN(e.expense_date)}
                    </td>
                    <td className="py-3 px-4 align-top">
                      {e.plate_number ? (
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {e.plate_number}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Chi chung</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top space-y-1">
                      <ExpenseCategoryBadge category={e.category} />
                      {e.subcategory && (
                        <div className="text-xs font-semibold text-slate-800">{e.subcategory}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-xs text-slate-600 tabular-nums">
                      {e.fuel_liters ? (
                        <div>
                          <strong>{e.fuel_liters} lít</strong> × {formatVND(e.fuel_unit_price)}
                        </div>
                      ) : null}
                      {e.odo_km ? (
                        <div className="text-slate-500">ODO: {e.odo_km.toLocaleString('vi-VN')} km</div>
                      ) : null}
                      {!e.fuel_liters && !e.odo_km && <span className="text-slate-300">—</span>}
                    </td>
                    <td className="py-3 px-4 align-top max-w-[260px]">
                      {e.vendor && <div className="text-xs font-semibold text-slate-800">{e.vendor}</div>}
                      <div className="text-xs text-slate-500">{e.description}</div>
                    </td>
                    <td className="py-3 px-4 align-top text-right font-bold text-rose-700 tabular-nums whitespace-nowrap">
                      {formatVND(e.amount)}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <button
                        onClick={() => onEditExpense(e)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                        title="Sửa"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(e)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-600 cursor-pointer"
                        title="Xóa"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden">{loading ? <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-500" role="status">Đang tải chi phí...</div> : !error && expenses.length === 0 ? <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-500">Chưa có khoản chi phù hợp.</div> : null}</div>
      <div className="md:hidden space-y-3">
        {expenses.map((e) => (
          <div key={e.id} className="bg-white rounded-2xl p-4 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <ExpenseCategoryBadge category={e.category} />
              <span className="text-xs text-slate-500">{formatDateVN(e.expense_date)}</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <div className="font-bold text-slate-900">{e.subcategory || 'Chi phí'}</div>
              <div className="font-extrabold text-rose-600 tabular-nums">{formatVND(e.amount)}</div>
            </div>
            <div className="text-xs text-slate-600">
              {e.plate_number ? `Xe ${e.plate_number}` : 'Chi chung'}
              {e.fuel_liters ? ` • ${e.fuel_liters} lít` : ''}
              {e.odo_km ? ` • ODO ${e.odo_km.toLocaleString('vi-VN')} km` : ''}
            </div>
            {e.description && <div className="text-xs text-slate-500">{e.description}</div>}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => onEditExpense(e)}
                className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold"
              >
                Sửa
              </button>
              <button
                onClick={() => handleDelete(e)}
                className="px-3 py-1 rounded-lg bg-rose-50 text-rose-600 text-xs font-semibold"
              >
                Xóa
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
