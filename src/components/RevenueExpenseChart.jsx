import { useState } from 'react';
import { formatShortVND, formatVND } from '../lib/format.js';

export default function RevenueExpenseChart({ data = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data.length) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-400 bg-slate-50/70 rounded-xl border border-dashed border-slate-200">
        Chưa có phát sinh doanh thu hoặc chi phí trong khoảng thời gian này.
      </div>
    );
  }

  const maxVal = Math.max(
    1_000_000,
    ...data.map((d) => Math.max(d.revenue || 0, d.expense || 0))
  );
  // Làm tròn mốc trục Y đẹp
  const stepCount = 4;
  const roughStep = maxVal / stepCount;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const niceStep = Math.ceil(roughStep / magnitude) * magnitude;
  const yMax = niceStep * stepCount;

  const activeItem = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
            Doanh thu
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-rose-500 inline-block" />
            Chi phí
          </span>
        </div>

        {activeItem ? (
          <div className="text-xs bg-slate-900 text-white px-3 py-1.5 rounded-lg flex items-center gap-3 shadow-sm tabular-nums">
            <span className="font-semibold text-amber-400">Ngày {activeItem.label}</span>
            <span>Thu: {formatVND(activeItem.revenue)}</span>
            <span>Chi: {formatVND(activeItem.expense)}</span>
            <span
              className={
                activeItem.profit >= 0 ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'
              }
            >
              Lãi: {formatVND(activeItem.profit)}
            </span>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Di chuột hoặc chạm vào cột để xem chi tiết</span>
        )}
      </div>

      <div className="relative h-64 flex">
        {/* Trục Y */}
        <div className="w-12 flex flex-col justify-between text-[11px] text-slate-400 pr-2 pb-6 text-right tabular-nums shrink-0">
          {[4, 3, 2, 1, 0].map((i) => (
            <span key={i}>{formatShortVND(i * niceStep)}</span>
          ))}
        </div>

        {/* Khu vực biểu đồ */}
        <div className="flex-1 relative border-l border-b border-slate-200 pb-6 flex items-end gap-1.5 sm:gap-2.5 px-2 overflow-x-auto">
          {/* Đường lưới ngang */}
          <div className="absolute inset-0 bottom-6 pointer-events-none flex flex-col justify-between">
            {[4, 3, 2, 1, 0].map((i) => (
              <div
                key={i}
                className={`w-full ${i === 0 ? '' : 'border-t border-dashed border-slate-100'}`}
              />
            ))}
          </div>

          {data.map((d, idx) => {
            const revHeight = Math.max(d.revenue > 0 ? 3 : 0, (d.revenue / yMax) * 100);
            const expHeight = Math.max(d.expense > 0 ? 3 : 0, (d.expense / yMax) * 100);
            const isHovered = hoveredIdx === idx;

            return (
              <div
                key={d.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx(isHovered ? null : idx)}
                className={`relative flex-1 min-w-[28px] h-full flex flex-col justify-end items-center group cursor-pointer rounded-t-md transition-colors ${
                  isHovered ? 'bg-slate-100/80' : ''
                }`}
              >
                <div className="w-full h-full flex items-end justify-center gap-1 px-0.5 pt-2">
                  <div
                    className="w-2.5 sm:w-3.5 bg-emerald-500 hover:bg-emerald-400 rounded-t transition-all duration-300"
                    style={{ height: `${revHeight}%` }}
                    title={`Doanh thu: ${formatVND(d.revenue)}`}
                  />
                  <div
                    className="w-2.5 sm:w-3.5 bg-rose-500 hover:bg-rose-400 rounded-t transition-all duration-300"
                    style={{ height: `${expHeight}%` }}
                    title={`Chi phí: ${formatVND(d.expense)}`}
                  />
                </div>
                <span className="absolute -bottom-6 text-[10px] sm:text-[11px] font-medium text-slate-500 whitespace-nowrap tabular-nums">
                  {d.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
