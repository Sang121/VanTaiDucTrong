import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Fuel,
  LayoutDashboard,
  LogOut,
  Plus,
  Receipt,
  Settings,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDateVN, formatVND, getPresetRange } from '../../lib/format.js';
import RevenueExpenseChart from '../RevenueExpenseChart.jsx';
import { PaymentStatusBadge, TripStatusBadge } from '../StatusBadge.jsx';
import TripModal from './TripModal.jsx';
import ExpenseModal from './ExpenseModal.jsx';
import TripsView from './TripsView.jsx';
import ExpensesView from './ExpensesView.jsx';
import CustomersView from './CustomersView.jsx';
import VehiclesView from './VehiclesView.jsx';
import ReportsView from './ReportsView.jsx';
import SettingsView from './SettingsView.jsx';

const NAV_ITEMS = [
  { key: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { key: 'trips', label: 'Chuyến & Thu', icon: ClipboardList },
  { key: 'expenses', label: 'Chi phí', icon: Receipt },
  { key: 'customers', label: 'Khách hàng', icon: Users },
  { key: 'vehicles', label: 'Đội xe', icon: Truck },
  { key: 'reports', label: 'Báo cáo', icon: BarChart3 },
  { key: 'settings', label: 'Cài đặt', icon: Settings },
];

export default function AdminLayout({ user, onLogout, onViewPublic }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [rangePreset, setRangePreset] = useState('month');
  const [range, setRange] = useState(() => getPresetRange('month'));
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [vehicles, setVehicles] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Quick Modals
  const [tripModal, setTripModal] = useState({ open: false, trip: null });
  const [expenseModal, setExpenseModal] = useState({ open: false, expense: null });

  const bumpRefresh = () => setRefreshSignal((n) => n + 1);

  useEffect(() => {
    let active = true;
    setDashboardLoading(true);
    setDashboardError('');
    api.getDashboard(range.from, range.to)
      .then((data) => { if (active) setDashboard(data); })
      .catch((err) => { if (active) setDashboardError(err.message || 'Không tải được bảng tổng quan.'); })
      .finally(() => { if (active) setDashboardLoading(false); });
    setLookupError('');
    Promise.all([api.getVehicles(), api.getCustomers()])
      .then(([vehicleData, customerData]) => {
        if (!active) return;
        setVehicles(vehicleData.vehicles || []);
        setCustomers(customerData.customers || []);
      })
      .catch((err) => { if (active) setLookupError(err.message || 'Không tải được danh mục xe và khách hàng.'); });
    return () => { active = false; };
  }, [range.from, range.to, refreshSignal]);

  function applyPreset(p) {
    setRangePreset(p);
    if (p !== 'custom') setRange(getPresetRange(p));
  }

  const kpis = dashboard?.kpis || {
    totalRevenue: 0,
    collectedRevenue: 0,
    unpaidRevenue: 0,
    totalExpense: 0,
    unallocatedExpense: 0,
    netProfit: 0,
    completedTrips: 0,
    inTransitTrips: 0,
    pendingTrips: 0,
    allPendingCount: 0,
  };
  const alerts = dashboard?.alerts || [];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col lg:flex-row pb-20 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-950 text-white border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800">
          <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center">
            <Truck className="w-5 h-5 stroke-[2.3]" />
          </div>
          <div>
            <div className="font-bold text-sm leading-tight">Vận Tải Đức Trọng</div>
            <div className="text-[11px] text-amber-400">Quản trị Chủ xe</div>
          </div>
        </div>

        {/* Fast Action Buttons */}
        <div className="p-4 space-y-2 border-b border-slate-800">
          <button
            onClick={() => setTripModal({ open: true, trip: null })}
            className="w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <Plus className="w-4 h-4" /> Ghi nhận Chuyến / Thu
          </button>
          <button
            onClick={() => setExpenseModal({ open: true, expense: null })}
            className="w-full py-2.5 px-3 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <Fuel className="w-4 h-4" /> Nhập nhanh Chi phí
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const showBadge =
              (item.key === 'trips' && kpis.allPendingCount > 0) ||
              (item.key === 'vehicles' && alerts.length > 0);
            const badgeCount =
              item.key === 'trips' ? kpis.allPendingCount : item.key === 'vehicles' ? alerts.length : 0;

            return (
              <button
                key={item.key}
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-amber-400 font-semibold'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {showBadge && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500 text-white">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          <div className="text-xs text-slate-400">
            Đăng nhập: <strong className="text-white block truncate">{user?.full_name || user?.username}</strong>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onViewPublic}
              className="flex-1 py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Trang Khách
            </button>
            <button
              onClick={onLogout}
              className="py-2 px-2.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-xs font-medium text-rose-300 flex items-center justify-center gap-1 cursor-pointer"
              title="Đăng xuất"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Mobile + Quick Actions) */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center">
              <Truck className="w-4 h-4 stroke-[2.3]" />
            </div>
            <span className="font-bold text-sm text-slate-900">Đức Trọng Admin</span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500">
            <span>Xin chào,</span>
            <strong className="text-slate-800">{user?.full_name || 'Chủ doanh nghiệp'}</strong>
            {kpis.allPendingCount > 0 && (
              <button
                onClick={() => setActiveTab('trips')}
                className="ml-2 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold hover:bg-amber-200 cursor-pointer"
              >
                {kpis.allPendingCount} đơn mới chờ xác nhận →
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setExpenseModal({ open: true, expense: null })}
              className="lg:hidden min-h-11 px-2.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Chi phí
            </button>
            <button
              onClick={() => setTripModal({ open: true, trip: null })}
              className="lg:hidden min-h-11 px-2.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Chuyến
            </button>
            <button
              onClick={onViewPublic}
              className="lg:hidden min-h-11 min-w-11 p-2 rounded-lg bg-slate-100 text-slate-700"
              title="Xem Trang Khách hàng"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
            <button
              onClick={onLogout}
              className="lg:hidden min-h-11 min-w-11 p-2 rounded-lg bg-slate-100 text-rose-600"
              title="Đăng xuất"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <main className="p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === 'overview' && dashboardLoading && <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600" role="status">Đang tải dữ liệu tổng quan...</div>}
          {activeTab === 'overview' && dashboardError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            <div className="flex flex-wrap items-center justify-between gap-2"><span>{dashboardError}</span>
              <button type="button" onClick={bumpRefresh} className="min-h-10 rounded-lg border border-rose-300 px-3 font-semibold">Thử lại</button>
            </div>
          </div>}
          {lookupError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">{lookupError}</div>}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Filter Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                    Dashboard Tổng quan
                  </h1>
                  <p className="text-xs text-slate-500">
                    Theo dõi nhanh doanh thu, chi phí, lợi nhuận và cảnh báo vận hành
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: 'today', label: 'Hôm nay' },
                    { key: '7d', label: '7 ngày' },
                    { key: 'month', label: 'Tháng này' },
                    { key: 'prev_month', label: 'Tháng trước' },
                  ].map((p) => (
                    <button
                      key={p.key}
                      onClick={() => applyPreset(p.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        rangePreset === p.key
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                  <input
                    type="date"
                    value={range.from}
                    onChange={(e) => {
                      setRangePreset('custom');
                      setRange((r) => ({ ...r, from: e.target.value }));
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                  <input
                    type="date"
                    value={range.to}
                    onChange={(e) => {
                      setRangePreset('custom');
                      setRange((r) => ({ ...r, to: e.target.value }));
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                  />
                </div>
              </div>

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Doanh thu chuyến hoàn thành</span>
                    <Wallet className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
                    {formatVND(kpis.totalRevenue)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Chỉ tính chuyến hoàn thành • Đã thu: {formatVND(kpis.collectedRevenue)} • Nợ:{' '}
                    <span className="text-rose-600 font-semibold">{formatVND(kpis.unpaidRevenue)}</span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Tổng chi phí</span>
                    <Receipt className="w-4 h-4 text-rose-600" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-rose-600 tabular-nums">
                    {formatVND(kpis.totalExpense)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Chi phí chung chưa phân bổ: {formatVND(kpis.unallocatedExpense)}
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Lợi nhuận ròng</span>
                    <TrendingUp className="w-4 h-4 text-amber-600" />
                  </div>
                  <div
                    className={`text-xl sm:text-2xl font-extrabold tabular-nums ${
                      kpis.netProfit >= 0 ? 'text-slate-900' : 'text-rose-600'
                    }`}
                  >
                    {formatVND(kpis.netProfit)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Tỷ suất:{' '}
                    {kpis.totalRevenue > 0
                      ? ((kpis.netProfit / kpis.totalRevenue) * 100).toFixed(1)
                      : 0}
                    % doanh thu
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Chuyến hoàn thành</span>
                    <CheckCircle2 className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                    {kpis.completedTrips} chuyến
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Đang chạy: {kpis.inTransitTrips} • Chờ duyệt:{' '}
                    <span className="font-bold text-amber-700">{kpis.allPendingCount}</span>
                  </div>
                </div>
              </div>

              {/* Alerts Banner (Maintenance / Docs / Pending Bookings) */}
              {(alerts.length > 0 || kpis.allPendingCount > 0) && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      Nhắc việc &amp; Cảnh báo vận hành cần chú ý
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {kpis.allPendingCount > 0 && (
                      <button
                        onClick={() => setActiveTab('trips')}
                        className="text-left p-3 rounded-xl bg-white border border-amber-300 hover:border-amber-500 transition cursor-pointer"
                      >
                        <div className="text-xs font-bold text-amber-800">
                          {kpis.allPendingCount} yêu cầu đặt xe chờ xác nhận
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          Bấm để điều xe và báo giá cho khách →
                        </div>
                      </button>
                    )}
                    {alerts.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => setActiveTab('vehicles')}
                        className={`text-left p-3 rounded-xl bg-white border transition cursor-pointer ${
                          a.severity === 'high'
                            ? 'border-rose-300 hover:border-rose-500'
                            : 'border-amber-200 hover:border-amber-400'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {a.plate_number}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              a.severity === 'high'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {a.severity === 'high' ? 'Khẩn' : 'Lưu ý'}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-800 mt-1">{a.title}</div>
                        <div className="text-[11px] text-slate-500">{a.detail}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chart + Expense Breakdown */}
              <div className="grid lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 bg-white rounded-2xl p-5 border border-slate-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-base text-slate-900">
                      So sánh Doanh thu &amp; Chi phí theo ngày
                    </h2>
                    <span className="text-xs text-slate-400">Đơn vị: VNĐ</span>
                  </div>
                  <RevenueExpenseChart data={dashboard?.chartSeries || []} />
                </div>

                <div className="lg:col-span-4 bg-white rounded-2xl p-5 border border-slate-200 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-base text-slate-900">Cơ cấu chi phí</h2>
                    <button
                      onClick={() => setActiveTab('expenses')}
                      className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                    >
                      Chi tiết →
                    </button>
                  </div>

                  {(dashboard?.expenseByCategory || []).length === 0 ? (
                    <p className="text-xs text-slate-400 py-8 text-center">
                      Chưa có chi phí phát sinh trong kỳ.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {dashboard.expenseByCategory.map((cat) => {
                        const pct =
                          kpis.totalExpense > 0
                            ? Math.round((cat.total / kpis.totalExpense) * 100)
                            : 0;
                        return (
                          <div key={cat.category} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-semibold text-slate-700">{cat.label}</span>
                              <span className="tabular-nums font-bold text-slate-900">
                                {formatVND(cat.total)} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${pct}%`, backgroundColor: cat.color }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Recent Trips */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h2 className="font-bold text-base text-slate-900">
                    Chuyến xe &amp; Đơn hàng gần đây
                  </h2>
                  <button
                    onClick={() => setActiveTab('trips')}
                    className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                  >
                    Xem tất cả →
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {(dashboard?.recentTrips || []).map((t) => (
                    <div
                      key={t.id}
                      onClick={() => setTripModal({ open: true, trip: t })}
                      className="px-5 py-3.5 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {t.tracking_code}
                          </span>
                          <span className="text-xs text-slate-500">{formatDateVN(t.trip_date)}</span>
                          <TripStatusBadge status={t.status} />
                        </div>
                        <div className="text-sm font-semibold text-slate-800 truncate">
                          {t.customer_name} • {t.origin} → {t.destination}
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <PaymentStatusBadge status={t.payment_status} />
                        <span className="font-extrabold text-sm text-slate-900 tabular-nums">
                          {formatVND(t.revenue)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'trips' && (
            <TripsView
              vehicles={vehicles}
              onAddTrip={() => setTripModal({ open: true, trip: null })}
              onEditTrip={(t) => setTripModal({ open: true, trip: t })}
              refreshSignal={refreshSignal}
              onMutated={bumpRefresh}
            />
          )}

          {activeTab === 'expenses' && (
            <ExpensesView
              vehicles={vehicles}
              onAddExpense={() => setExpenseModal({ open: true, expense: null })}
              onEditExpense={(e) => setExpenseModal({ open: true, expense: e })}
              refreshSignal={refreshSignal}
              onMutated={bumpRefresh}
            />
          )}

          {activeTab === 'customers' && (
            <CustomersView refreshSignal={refreshSignal} onMutated={bumpRefresh} />
          )}

          {activeTab === 'vehicles' && (
            <VehiclesView vehicles={vehicles} alerts={alerts} onMutated={bumpRefresh} />
          )}

          {activeTab === 'reports' && <ReportsView refreshSignal={refreshSignal} />}
          {activeTab === 'settings' && <SettingsView onSaved={bumpRefresh} />}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950 text-slate-300 border-t border-slate-800 grid grid-cols-7 h-16">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setActiveTab(item.key)}
              className={`min-h-16 flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${
                active ? 'text-amber-400 font-bold' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <TripModal
        open={tripModal.open}
        trip={tripModal.trip}
        vehicles={vehicles}
        customers={customers}
        onClose={() => setTripModal({ open: false, trip: null })}
        onSaved={bumpRefresh}
      />
      <ExpenseModal
        open={expenseModal.open}
        expense={expenseModal.expense}
        vehicles={vehicles}
        onClose={() => setExpenseModal({ open: false, expense: null })}
        onSaved={bumpRefresh}
      />
    </div>
  );
}
