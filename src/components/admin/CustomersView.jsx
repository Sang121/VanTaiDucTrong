import { useEffect, useState } from 'react';
import {
  Building2,
  MapPin,
  Phone,
  Plus,
  Save,
  Search,
  StickyNote,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDateVN, formatVND } from '../../lib/format.js';
import { PaymentStatusBadge, TripStatusBadge } from '../StatusBadge.jsx';

const TAG_SUGGESTIONS = ['Khách quen', 'Công nợ tháng', 'Ưu tiên', 'Giao gấp', 'Hàng tươi sống', 'Hợp đồng'];

export default function CustomersView({ refreshSignal, onMutated }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [q, setQ] = useState('');
  const [tagFilter, setTagFilter] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [tagsDraft, setTagsDraft] = useState('');
  const [profileDraft, setProfileDraft] = useState({ name: '', phone: '', company: '', address: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [deletingCustomer, setDeletingCustomer] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [noteSavedMsg, setNoteSavedMsg] = useState('');

  // Add customer modal
  const [showAdd, setShowAdd] = useState(false);
  const [newCust, setNewCust] = useState({
    name: '',
    phone: '',
    company: '',
    address: '',
    tags: 'Khách quen',
    notes: '',
  });
  const [addError, setAddError] = useState('');

  async function loadCustomers() {
    setLoading(true);
    setListError('');
    try {
      const res = await api.getCustomers(q, tagFilter);
      const list = res.customers || [];
      setCustomers(list);
      if (list.length > 0 && !selectedId) setSelectedId(list[0].id);
    } catch (err) {
      setCustomers([]);
      setListError(err.message || 'Không tải được danh sách khách hàng.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCustomers();
  }, [tagFilter, refreshSignal]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailLoading(false);
      return undefined;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError('');
    api.getCustomerDetail(selectedId)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setNoteDraft(res.customer.notes || '');
        setTagsDraft(res.customer.tags || '');
        setProfileDraft({
          name: res.customer.name || '',
          phone: res.customer.phone || '',
          company: res.customer.company || '',
          address: res.customer.address || '',
        });
        setProfileError('');
        setProfileSavedMsg('');
        setNoteSavedMsg('');
      })
      .catch((err) => { if (active) { setDetail(null); setDetailError(err.message || 'Không tải được chi tiết khách hàng.'); } })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedId, refreshSignal]);

  async function handleSaveCustomerNote(e) {
    e.preventDefault();
    if (!detail?.customer) return;
    setSavingNote(true);
    setNoteSavedMsg('');
    try {
      await api.updateCustomer(detail.customer.id, { notes: noteDraft, tags: tagsDraft });
      setNoteSavedMsg('Đã lưu ghi chú!');
      await loadCustomers();
      onMutated?.();
    } catch (err) {
      setDetailError(err.message || 'Không lưu được ghi chú khách hàng.');
    } finally {
      setSavingNote(false);
    }
  }

  async function handleSaveCustomerProfile(e) {
    e.preventDefault();
    if (!detail?.customer) return;
    setSavingProfile(true);
    setProfileError('');
    setProfileSavedMsg('');
    try {
      const result = await api.updateCustomer(detail.customer.id, profileDraft);
      setDetail((current) => current ? { ...current, customer: result.customer } : current);
      setProfileDraft({
        name: result.customer.name || '',
        phone: result.customer.phone || '',
        company: result.customer.company || '',
        address: result.customer.address || '',
      });
      setProfileSavedMsg('Đã cập nhật hồ sơ khách hàng.');
      await loadCustomers();
      onMutated?.();
    } catch (err) {
      setProfileError(err.message || 'Không cập nhật được hồ sơ khách hàng.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleDeleteCustomer() {
    if (!detail?.customer) return;
    const customer = detail.customer;
    const confirmed = window.confirm(
      `Xóa hẳn khách hàng ${customer.name}? Các chuyến cũ vẫn được giữ với tên và số điện thoại đã lưu, nhưng sẽ mất liên kết khách hàng.`
    );
    if (!confirmed) return;
    setDeletingCustomer(true);
    setDeleteError('');
    try {
      await api.deleteCustomer(customer.id);
      setDetail(null);
      setSelectedId(null);
      await loadCustomers();
      onMutated?.();
    } catch (err) {
      setDeleteError(err.message || 'Không xóa được khách hàng.');
    } finally {
      setDeletingCustomer(false);
    }
  }

  function toggleTagInDraft(tag) {
    const arr = tagsDraft
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = arr.includes(tag);
    const next = exists ? arr.filter((t) => t !== tag) : [...arr, tag];
    setTagsDraft(next.join(','));
  }

  async function handleCreateCustomer(e) {
    e.preventDefault();
    setAddError('');
    setSavingCustomer(true);
    try {
      const res = await api.createCustomer(newCust);
      setShowAdd(false);
      setNewCust({ name: '', phone: '', company: '', address: '', tags: 'Khách quen', notes: '' });
      await loadCustomers();
      setSelectedId(res.customer.id);
      onMutated?.();
    } catch (err) {
      setAddError(err.message || 'Không lưu được khách hàng.');
    } finally {
      setSavingCustomer(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Khách hàng &amp; Ghi chú (CRM mini)</h2>
          <p className="text-xs text-slate-500">
            Doanh thu và công nợ chỉ tính chuyến hoàn thành; lịch sử gồm các chuyến chưa bị hủy.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          Thêm khách hàng
        </button>
      </div>

      {/* Search & Tag Filter */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadCustomers();
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm tên khách, số điện thoại, công ty hoặc nội dung ghi chú..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
          >
            Tìm
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {['', 'Khách quen', 'Công nợ', 'Ưu tiên', 'Khách mới'].map((tag) => (
            <button
              key={tag || 'all'}
              onClick={() => setTagFilter(tag)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                tagFilter === tag
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {tag || 'Tất cả khách'}
            </button>
          ))}
        </div>
      </div>

      {listError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">
        <div className="flex flex-wrap items-center justify-between gap-2"><span>{listError}</span>
          <button type="button" onClick={loadCustomers} className="min-h-10 rounded-lg border border-rose-300 px-3 font-semibold">Thử lại</button>
        </div>
      </div>}

      {/* Master - Detail CRM Layout */}
      <div className="grid lg:grid-cols-12 gap-4 items-start">
        {/* List */}
        <div className="lg:col-span-5 space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
          {loading ? (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-400 border border-slate-200">
              Đang tải danh sách khách hàng...
            </div>
          ) : customers.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-400 border border-slate-200">
              Không tìm thấy khách hàng nào.
            </div>
          ) : (
            customers.map((c) => {
              const active = selectedId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                    active
                      ? 'bg-amber-50/70 border-amber-500 shadow-xs'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{c.name}</div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">{c.phone}</div>
                      {c.company && <div className="text-xs text-slate-600 mt-0.5">{c.company}</div>}
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold text-slate-900 tabular-nums">
                        {formatVND(c.total_revenue)}
                      </div>
                      <div className="text-[11px] text-slate-500">{c.trip_count} chuyến</div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    {c.unpaid_amount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[11px] font-bold">
                        Nợ: {formatVND(c.unpaid_amount)}
                      </span>
                    )}
                    {c.tags
                      .split(',')
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium"
                        >
                          {tag}
                        </span>
                      ))}
                  </div>

                  {c.notes && (
                    <div className="mt-2 text-xs text-slate-600 line-clamp-2 bg-white/70 p-2 rounded-lg border border-slate-100">
                      <StickyNote className="w-3 h-3 inline mr-1 text-amber-600" />
                      {c.notes}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Detail + Editable Note */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
          {detailLoading ? (
            <div className="py-12 text-center text-sm text-slate-500" role="status">Đang tải chi tiết khách hàng...</div>
          ) : detailError ? (
            <div className="py-12 text-center text-sm text-rose-700" role="alert">{detailError}</div>
          ) : !detail ? (
            <div className="py-12 text-center text-sm text-slate-400">Chọn một khách hàng để xem chi tiết.</div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="space-y-1">
                  <h3 className="text-xl font-extrabold text-slate-900">{detail.customer.name}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1 font-mono font-semibold">
                      <Phone className="w-3.5 h-3.5 text-amber-600" /> {detail.customer.phone}
                    </span>
                    {detail.customer.company && (
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" /> {detail.customer.company}
                      </span>
                    )}
                  </div>
                  {detail.customer.address && (
                    <div className="text-xs text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" /> {detail.customer.address}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${detail.customer.phone.replace(/\s+/g, '')}`}
                    className="px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5" /> Gọi ngay
                  </a>
                  <button
                    type="button"
                    onClick={handleDeleteCustomer}
                    disabled={deletingCustomer}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> {deletingCustomer ? 'Đang xóa…' : 'Xóa hẳn'}
                  </button>
                </div>
              </div>

              {deleteError && <p className="text-sm text-rose-700" role="alert">{deleteError}</p>}
              {detailError && <p className="text-sm text-rose-700" role="alert">{detailError}</p>}
              <form onSubmit={handleSaveCustomerProfile} className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-sm text-slate-900">Chỉnh sửa hồ sơ khách hàng</h4>
                  {profileSavedMsg && <span className="text-xs font-semibold text-emerald-700">{profileSavedMsg}</span>}
                </div>
                {profileError && <p className="text-xs text-rose-700" role="alert">{profileError}</p>}
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="text-xs font-semibold text-slate-700">Tên khách hàng *
                    <input required maxLength={120} value={profileDraft.name} onChange={(e) => setProfileDraft({ ...profileDraft, name: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Số điện thoại *
                    <input required type="tel" maxLength={24} value={profileDraft.phone} onChange={(e) => setProfileDraft({ ...profileDraft, phone: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Công ty
                    <input maxLength={160} value={profileDraft.company} onChange={(e) => setProfileDraft({ ...profileDraft, company: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-normal" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Địa chỉ
                    <input maxLength={240} value={profileDraft.address} onChange={(e) => setProfileDraft({ ...profileDraft, address: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-normal" />
                  </label>
                </div>
                <div className="flex justify-end">
                  <button type="submit" disabled={savingProfile} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs disabled:opacity-60">
                    <Save className="w-3.5 h-3.5" /> {savingProfile ? 'Đang lưu…' : 'Lưu hồ sơ'}
                  </button>
                </div>
              </form>
              {/* Editable Owner Note & Tags */}
              <form onSubmit={handleSaveCustomerNote} className="space-y-3 bg-amber-50/50 p-4 rounded-xl border border-amber-200/80">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <StickyNote className="w-4 h-4 text-amber-600" />
                    Ghi chú riêng của chủ xe (lưu ý giao hàng, công nợ, sở thích...)
                  </label>
                  {noteSavedMsg && (
                    <span className="text-xs font-bold text-emerald-700">{noteSavedMsg}</span>
                  )}
                </div>

                <textarea
                  rows={3}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="VD: Giao cổng số 2, chốt công nợ ngày 30, thích xe thùng kín..."
                  className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />

                <div>
                  <div className="text-[11px] font-semibold text-slate-600 mb-1.5">Nhãn phân loại:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {TAG_SUGGESTIONS.map((tag) => {
                      const active = tagsDraft
                        .split(',')
                        .map((s) => s.trim())
                        .includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTagInDraft(tag)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingNote}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {savingNote ? 'Đang lưu...' : 'Lưu ghi chú khách hàng'}
                  </button>
                </div>
              </form>

              {/* Lịch sử chuyến đi */}
              <div className="space-y-2.5">
                <h4 className="font-bold text-sm text-slate-900">
                  Lịch sử chuyến đi / đơn hàng ({detail.trips.length})
                </h4>
                {detail.trips.length === 0 ? (
                  <p className="text-xs text-slate-400">Chưa có chuyến nào được ghi nhận.</p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {detail.trips.map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">{t.tracking_code}</span>
                            <span className="text-slate-500">{formatDateVN(t.trip_date)}</span>
                            <TripStatusBadge status={t.status} />
                          </div>
                          <div className="text-slate-700 font-medium">
                            {t.origin} → {t.destination}
                          </div>
                          {t.plate_number && (
                            <div className="text-slate-500">
                              Xe {t.plate_number} ({t.driver_name})
                            </div>
                          )}
                        </div>
                        <div className="text-right space-y-1">
                          <div className="font-bold text-sm text-slate-900 tabular-nums">
                            {formatVND(t.revenue)}
                          </div>
                          <PaymentStatusBadge status={t.payment_status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg">Thêm khách hàng mới</h3>
              <button onClick={() => setShowAdd(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {addError && (
              <div className="p-2.5 rounded-lg bg-rose-50 text-rose-700 text-sm" role="alert">{addError}</div>
            )}
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Tên khách hàng *"
                value={newCust.name}
                onChange={(e) => setNewCust({ ...newCust, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="tel"
                required
                placeholder="Số điện thoại *"
                value={newCust.phone}
                onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                placeholder="Tên xưởng / Công ty"
                value={newCust.company}
                onChange={(e) => setNewCust({ ...newCust, company: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                placeholder="Địa chỉ thường giao/nhận"
                value={newCust.address}
                onChange={(e) => setNewCust({ ...newCust, address: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <textarea
                rows={3}
                placeholder="Ghi chú riêng (công nợ, yêu cầu xe...)"
                value={newCust.notes}
                onChange={(e) => setNewCust({ ...newCust, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="min-h-11 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold cursor-pointer inline-flex items-center gap-1 disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" /> {savingCustomer ? 'Đang lưu...' : 'Lưu khách'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
