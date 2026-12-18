import { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Globe2, LoaderCircle, Phone, Save, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api.js';

const FIELDS = [
  { key: 'name', label: 'Tên doanh nghiệp hiển thị', required: true, placeholder: 'Vận Tải Đức Trọng' },
  { key: 'short_name', label: 'Tên ngắn', placeholder: 'Đức Trọng' },
  { key: 'slogan', label: 'Thông điệp giới thiệu', placeholder: 'Vận chuyển hàng hóa 24h, tận tâm - uy tín - chuyên nghiệp' },
  { key: 'service_area', label: 'Khu vực hoạt động hiển thị', placeholder: 'Nội thành Hà Nội và các tỉnh' },
  { key: 'hotline', label: 'Số điện thoại chính', required: true, placeholder: '0868667673', type: 'tel' },
  { key: 'phone_secondary', label: 'Số điện thoại phụ', placeholder: '0386785780', type: 'tel' },
  { key: 'zalo', label: 'Zalo (nếu dùng số riêng)', placeholder: '' },
  { key: 'email', label: 'Email liên hệ', placeholder: 'Để trống nếu chưa có', type: 'email' },
  { key: 'working_hours', label: 'Giờ làm việc', placeholder: 'Để trống để ẩn trên trang web' },
  { key: 'tax_code', label: 'Mã số thuế', placeholder: 'Để trống nếu không muốn hiển thị' },
];

const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.key, '']));

export default function SettingsView({ onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    setError('');
    api.getCompanySettings()
      .then((data) => { if (active) setForm({ ...EMPTY, ...(data.settings || {}) }); })
      .catch((err) => {
        if (!active) return;
        setLoadFailed(true);
        setError(err.message || 'Không tải được cài đặt doanh nghiệp.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [loadAttempt]);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const result = await api.updateCompanySettings(form);
      setForm({ ...EMPTY, ...(result.settings || {}) });
      setSaved(true);
      onSaved?.();
    } catch (err) {
      setError(err.message || 'Không thể lưu cài đặt.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Đang tải cài đặt doanh nghiệp…</div>;
  }

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900">Cài đặt thông tin doanh nghiệp</h2>
        <p className="text-sm text-slate-500 mt-1">
          Những thông tin này sẽ được dùng trên trang khách hàng, phần liên hệ và bảng giới thiệu dịch vụ.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 flex flex-wrap items-center justify-between gap-2" role="alert">
          <span>{error}</span>
          {loadFailed && (
            <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)} className="rounded-lg border border-rose-300 px-3 py-2 font-semibold">
              Tải lại cài đặt
            </button>
          )}
        </div>
      )}
      {saved && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> Đã lưu. Trang khách hàng sẽ hiển thị thông tin mới khi tải lại.
        </div>
      )}

      <form onSubmit={submit} className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 space-y-6">
        <fieldset disabled={loadFailed} className="contents">
        <section className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Building2 className="w-4 h-4 text-amber-600" /> Thông tin hiển thị
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {FIELDS.filter((f) => !['hotline', 'phone_secondary', 'zalo', 'email'].includes(f.key)).map((f) => (
              <label key={f.key} className={f.key === 'slogan' || f.key === 'address' ? 'sm:col-span-2' : ''}>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {f.label} {f.required && <span className="text-rose-500">*</span>}
                </span>
                <input
                  type={f.type || 'text'}
                  required={f.required}
                  maxLength={f.key === 'slogan' ? 180 : 200}
                  value={form[f.key] || ''}
                  placeholder={f.placeholder}
                  onChange={(e) => update(f.key, e.target.value)}
                  className="w-full min-h-12 rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </label>
            ))}
            <label className="sm:col-span-2">
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Địa chỉ doanh nghiệp <span className="text-rose-500">*</span></span>
              <input
                required
                maxLength={240}
                value={form.address || ''}
                placeholder="172 ngõ 211 Khương Trung, Thanh Xuân, Hà Nội"
                onChange={(e) => update('address', e.target.value)}
                className="w-full min-h-12 rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </label>
          </div>
        </section>

        <section className="space-y-4 border-t border-slate-100 pt-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Phone className="w-4 h-4 text-emerald-600" /> Liên hệ công khai
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {FIELDS.filter((f) => ['hotline', 'phone_secondary', 'zalo', 'email'].includes(f.key)).map((f) => (
              <label key={f.key}>
                <span className="block text-xs font-semibold text-slate-700 mb-1.5">{f.label}{f.required && <span className="text-rose-500"> *</span>}</span>
                <input
                  type={f.type || 'text'}
                  required={f.required}
                  maxLength={120}
                  value={form[f.key] || ''}
                  placeholder={f.placeholder}
                  onChange={(e) => update(f.key, e.target.value)}
                  className="w-full min-h-12 rounded-xl border border-slate-300 px-3.5 py-3 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500">Số điện thoại được công khai trên website và có thể được khách hàng gọi trực tiếp.</p>
        </section>

        <div className="border-t border-slate-100 pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500 flex items-start gap-2 max-w-lg">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Đổi biển số, tải trọng và tài xế trong mục <strong>Đội xe</strong>; bảng giá và nội dung dịch vụ có thể chỉnh trong cấu hình dự án.</span>
          </div>
          <button
            type="submit"
            disabled={saving || loadFailed}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 px-5 py-2.5 text-base font-bold text-slate-950"
          >
            {saving ? <LoaderCircle className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Đang lưu…' : 'Lưu thông tin'}
          </button>
        </div>
        </fieldset>
      </form>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 flex gap-2">
        <Globe2 className="w-4 h-4 shrink-0 mt-0.5" />
        <span>Đổi biển số xe tại tab Đội xe. Chỉ xe đang hoạt động mới hiện trong danh sách đội xe trên website.</span>
      </div>
    </div>
  );
}
