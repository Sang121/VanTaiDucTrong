import { EXPENSE_CATEGORY_MAP, PAYMENT_STATUSES, TRIP_STATUSES } from '../../shared/companyConfig.js';

const COLOR_CLASSES = {
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function TripStatusBadge({ status }) {
  const cfg = TRIP_STATUSES[status] || { label: status, color: 'slate' };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        COLOR_CLASSES[cfg.color] || COLOR_CLASSES.slate
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          cfg.color === 'amber'
            ? 'bg-amber-500'
            : cfg.color === 'blue'
            ? 'bg-blue-500'
            : cfg.color === 'emerald'
            ? 'bg-emerald-500'
            : cfg.color === 'rose'
            ? 'bg-rose-500'
            : 'bg-slate-400'
        }`}
      />
      {cfg.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }) {
  const cfg = PAYMENT_STATUSES[status] || { label: status, color: 'slate' };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold border ${
        COLOR_CLASSES[cfg.color] || COLOR_CLASSES.slate
      }`}
    >
      {cfg.label}
    </span>
  );
}

export function ExpenseCategoryBadge({ category }) {
  const cfg = EXPENSE_CATEGORY_MAP[category];
  if (!cfg) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700">
        {category}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold border"
      style={{
        backgroundColor: `${cfg.color}14`,
        color: cfg.color,
        borderColor: `${cfg.color}40`,
      }}
    >
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cfg.color }} />
      {cfg.label}
    </span>
  );
}
