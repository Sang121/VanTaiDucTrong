import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDateVN, formatVND, getPresetRange } from '../../lib/format.js';

export default function ReportsView({ refreshSignal }) {
  const [range, setRange] = useState(() => getPresetRange('month'));
  const [preset, setPreset] = useState('month');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');

  async function loadReport() {
    setLoading(true);
    setError('');
    try {
      setReport(await api.getReports(range.from, range.to));
    } catch (err) {
      setReport(null);
      setError(err.message || 'Không tải được báo cáo.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadReport(); }, [range.from, range.to, refreshSignal]);

  function applyPreset(key) {
    setPreset(key);
    if (key !== 'custom') {
      setRange(getPresetRange(key));
    }
  }

  async function handleExport(format) {
    setExporting(format);
    try {
      await api.downloadExport(range.from, range.to, format);
    } catch (err) {
      setError(err.message || 'Không xuất được báo cáo.');
    } finally {
      setExporting('');
    }
  }

  const summary = report?.summary || {
    totalRevenue: 0,
    collectedRevenue: 0,
    unpaidRevenue: 0,
    totalExpense: 0,
    unallocatedExpense: 0,
    netProfit: 0,
    tripCount: 0,
    completedCount: 0,
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Báo cáo Tài chính &amp; Xuất dữ liệu</h2>
          <p className="text-xs text-slate-500">
            Doanh thu chỉ tính chuyến hoàn thành; tổng chi phí trừ cả khoản chi chung chưa phân bổ. Có thể xuất file CSV / Excel.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => handleExport('xlsx')}
            disabled={!!exporting}
            className="inline-flex min-h-11 items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer shadow-xs disabled:opacity-60"
          >
            <FileSpreadsheet className="w-4 h-4" />
            {exporting === 'xlsx' ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}
          </button>
          <button
            onClick={() => handleExport('csv')}
            disabled={!!exporting}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer disabled:opacity-60"
          >
            <FileText className="w-4 h-4" />
            {exporting === 'csv' ? 'Đang xuất...' : 'Xuất CSV (.csv)'}
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">
        <div className="flex flex-wrap items-center justify-between gap-2"><span>{error}</span>
          <button type="button" onClick={loadReport} className="min-h-10 rounded-lg border border-rose-300 px-3 font-semibold">Tải lại</button>
        </div>
      </div>}

      {/* Period Filter */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: 'today', label: 'Hôm nay' },
            { key: '7d', label: '7 ngày qua' },
            { key: 'week', label: 'Tuần này' },
            { key: 'month', label: 'Tháng này' },
            { key: 'prev_month', label: 'Tháng trước' },
          ].map((p) => (
            <button
              key={p.key}
              onClick={() => applyPreset(p.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                preset === p.key
                  ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-500 font-medium">Khoảng ngày:</span>
          <input
            type="date"
            value={range.from}
            onChange={(e) => {
              setPreset('custom');
              setRange((r) => ({ ...r, from: e.target.value }));
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
          <span>→</span>
          <input
            type="date"
            value={range.to}
            onChange={(e) => {
              setPreset('custom');
              setRange((r) => ({ ...r, to: e.target.value }));
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl p-12 text-center text-slate-400 border border-slate-200">
          Đang tổng hợp báo cáo...
        </div>
      ) : (
        <>
          {/* Summary KPI */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white rounded-2xl p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Doanh thu chuyến hoàn thành ({summary.completedCount} chuyến)</div>
              <div className="text-xl font-extrabold text-emerald-700 tabular-nums mt-1">
                {formatVND(summary.totalRevenue)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Đã thu: {formatVND(summary.collectedRevenue)} • Nợ: {formatVND(summary.unpaidRevenue)}
              </div>
            </div>
            <div className="bg-white rounded-2xl p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Tổng chi phí ({summary.expenseCount} khoản)</div>
              <div className="text-xl font-extrabold text-rose-600 tabular-nums mt-1">
                {formatVND(summary.totalExpense)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Kỳ: {formatDateVN(range.from)} – {formatDateVN(range.to)}
              </div>
              {summary.unallocatedExpense > 0 && (
                <div className="text-[11px] text-amber-700 mt-1">
                  Chi phí chung chưa phân bổ: {formatVND(summary.unallocatedExpense)}
                </div>
              )}
            </div>
            <div className="bg-white rounded-2xl p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Lợi nhuận ròng</div>
              <div
                className={`text-xl font-extrabold tabular-nums mt-1 ${
                  summary.netProfit >= 0 ? 'text-slate-900' : 'text-rose-600'
                }`}
              >
                {formatVND(summary.netProfit)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Biên lợi nhuận:{' '}
                {summary.totalRevenue > 0
                  ? ((summary.netProfit / summary.totalRevenue) * 100).toFixed(1)
                  : 0}
                %
              </div>
            </div>
            <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-col justify-between">
              <div className="text-xs text-slate-300">Lưu trữ &amp; Kế toán</div>
              <div className="text-xs text-amber-300 mt-1">
                File Excel gồm 4 sheet: Tổng hợp, Doanh thu, Chi phí &amp; Hiệu quả từng xe.
              </div>
              <button
                onClick={() => handleExport('xlsx')}
                className="mt-2 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Tải ngay
              </button>
            </div>
          </div>

          {/* Hiệu quả kinh doanh theo từng xe */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="font-bold text-base text-slate-900">
                Hiệu quả doanh thu – chi phí theo từng xe
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Chỉ tính chuyến hoàn thành; lợi nhuận từng xe chưa trừ {formatVND(summary.unallocatedExpense)} chi phí chung chưa phân bổ.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-3 px-4 font-semibold">Xe</th>
                    <th className="py-3 px-4 font-semibold text-center">Số chuyến</th>
                    <th className="py-3 px-4 font-semibold text-right">Doanh thu</th>
                    <th className="py-3 px-4 font-semibold text-right">Xăng dầu</th>
                    <th className="py-3 px-4 font-semibold text-right">Bảo dưỡng</th>
                    <th className="py-3 px-4 font-semibold text-right">Phí khác</th>
                    <th className="py-3 px-4 font-semibold text-right">Lợi nhuận xe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(report?.vehiclePerformance || []).map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-mono font-bold text-slate-900">{v.plate_number}</div>
                        <div className="text-xs text-slate-500">{v.name}</div>
                      </td>
                      <td className="py-3 px-4 text-center font-semibold">{v.trip_count}</td>
                      <td className="py-3 px-4 text-right font-semibold text-emerald-700">
                        {formatVND(v.revenue)}
                      </td>
                      <td className="py-3 px-4 text-right text-amber-700">
                        {formatVND(v.fuel_expense)}
                      </td>
                      <td className="py-3 px-4 text-right text-rose-600">
                        {formatVND(v.maintenance_expense)}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-600">
                        {formatVND(v.other_expense)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-extrabold ${
                          v.net_profit >= 0 ? 'text-slate-900' : 'text-rose-600'
                        }`}
                      >
                        {formatVND(v.net_profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Breakdown chi phí theo nhóm */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-bold text-base text-slate-900">Cơ cấu chi phí trong kỳ</h3>
            {(report?.categoryBreakdown || []).length === 0 ? (
              <p className="text-sm text-slate-400">Không có khoản chi nào trong khoảng thời gian này.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {report.categoryBreakdown.map((cat) => {
                  const pct =
                    summary.totalExpense > 0
                      ? Math.round((cat.total / summary.totalExpense) * 100)
                      : 0;
                  return (
                    <div key={cat.category} className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-slate-800">
                          {cat.label} ({cat.count} khoản)
                        </span>
                        <span className="tabular-nums text-slate-900">
                          {formatVND(cat.total)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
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
        </>
      )}
    </div>
  );
}
