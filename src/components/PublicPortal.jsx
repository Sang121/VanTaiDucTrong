import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bus,
  CheckCircle2,
  Clock,
  FileCheck2,
  MapPin,
  Menu,
  Package,
  Phone,
  Search,
  ShieldCheck,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatDateVN } from '../lib/format.js';
import { COMPANY_INFO, PUBLIC_SERVICES, REFERENCE_PRICING } from '../../shared/companyConfig.js';
import { isValidPhone } from '../../shared/validation.js';
import { TripStatusBadge } from './StatusBadge.jsx';

export default function PublicPortal() {
  const [info, setInfo] = useState(null);
  const [infoLoading, setInfoLoading] = useState(true);
  const [infoError, setInfoError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Booking form state
  const [bookingForm, setBookingForm] = useState({
    customer_name: '',
    customer_phone: '',
    origin: '',
    destination: '',
    cargo_type: '',
    cargo_weight: '',
    desired_time: '',
    trip_date: '',
    customer_note: '',
  });
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingResult, setBookingResult] = useState(null);

  // Tracking state (requires both the booking code and booking phone)
  const [trackCode, setTrackCode] = useState('');
  const [trackPhone, setTrackPhone] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackError, setTrackError] = useState('');
  const [trackResults, setTrackResults] = useState(null);

  useEffect(() => {
    let active = true;
    api.getPublicInfo()
      .then((data) => { if (active) setInfo(data); })
      .catch(() => { if (active) setInfoError('Một số thông tin đang được hiển thị từ dữ liệu dự phòng. Vui lòng tải lại trang sau ít phút.'); })
      .finally(() => { if (active) setInfoLoading(false); });
    return () => { active = false; };
  }, []);

  const company = info?.company || {
    ...COMPANY_INFO,
    shortName: COMPANY_INFO.shortName,
    workingHours: COMPANY_INFO.working_hours,
    taxCode: COMPANY_INFO.tax_code,
  };
  const services = info?.services || PUBLIC_SERVICES;
  const pricing = info?.pricing || REFERENCE_PRICING;
  const vehiclesCount = Number(info?.stats?.vehiclesCount || 0);

  async function handleBookingSubmit(e) {
    e.preventDefault();
    setBookingError('');
    if (!isValidPhone(bookingForm.customer_phone)) {
      setBookingError('Vui lòng nhập số điện thoại Việt Nam hợp lệ (ví dụ: 0868 667 673).');
      return;
    }
    setBookingSubmitting(true);
    try {
      const res = await api.createBooking(bookingForm);
      setBookingResult({ ...res.booking, customer_phone: bookingForm.customer_phone });
      setBookingForm({
        customer_name: '', customer_phone: '', origin: '', destination: '', cargo_type: '',
        cargo_weight: '', desired_time: '', trip_date: '', customer_note: '',
      });
    } catch (err) {
      setBookingError(err.message || 'Chưa gửi được yêu cầu. Vui lòng thử lại.');
    } finally {
      setBookingSubmitting(false);
    }
  }

  async function runTrack(codeValue = trackCode, phoneValue = trackPhone) {
    const code = String(codeValue || '').trim().toUpperCase();
    const phone = String(phoneValue || '').trim();
    if (!code || !isValidPhone(phone)) {
      setTrackError('Vui lòng nhập mã chuyến và đúng số điện thoại đã dùng để đặt chuyến.');
      return;
    }
    setTrackCode(code);
    setTrackPhone(phone);
    setTrackError('');
    setTrackResults(null);
    setTrackLoading(true);
    try {
      const res = await api.trackOrder({ tracking_code: code, customer_phone: phone });
      setTrackResults(res.results || []);
    } catch (err) {
      setTrackError(err.message || 'Chưa tra cứu được. Vui lòng thử lại.');
    } finally {
      setTrackLoading(false);
    }
  }

  function handleTrackSubmit(e) {
    e.preventDefault();
    runTrack();
  }

  const scrollToSection = (id) => {
    setMobileMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* HEADER */}
      <header className="sticky top-0 z-40 bg-slate-950/95 backdrop-blur border-b border-slate-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-md shadow-amber-500/20">
              <Truck className="w-5 h-5 stroke-[2.4]" />
            </div>
            <div>
              <div className="font-bold text-base sm:text-lg tracking-tight leading-tight">
                {company.name}
              </div>
              <div className="text-[11px] text-amber-400 font-medium hidden sm:block">
                24h · Nội thành Hà Nội và đi tỉnh
              </div>
            </div>
          </div>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button onClick={() => scrollToSection('dich-vu')} className="hover:text-white cursor-pointer">
              Dịch vụ & Đội xe
            </button>
            <button onClick={() => scrollToSection('bang-gia')} className="hover:text-white cursor-pointer">
              Bảng giá
            </button>
            <button onClick={() => scrollToSection('dat-xe')} className="hover:text-white cursor-pointer">
              Đặt xe nhanh
            </button>
            <button onClick={() => scrollToSection('tra-cuu')} className="hover:text-white cursor-pointer">
              Tra cứu đơn
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href={`tel:${company.hotline.replace(/\s+/g, '')}`}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 border border-slate-700 transition"
            >
              <Phone className="w-3.5 h-3.5" />
              {company.hotline}
            </a>
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg bg-slate-800 text-slate-200"
              aria-label="Mở menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-slate-900 px-4 py-3 space-y-2 text-sm">
            <button
              onClick={() => scrollToSection('dich-vu')}
              className="block w-full min-h-11 text-left py-3 text-slate-200 hover:text-amber-400"
            >
              Dịch vụ & Đội xe
            </button>
            <button
              onClick={() => scrollToSection('bang-gia')}
              className="block w-full min-h-11 text-left py-3 text-slate-200 hover:text-amber-400"
            >
              Bảng giá tham khảo
            </button>
            <button
              onClick={() => scrollToSection('dat-xe')}
              className="block w-full min-h-11 text-left py-3 text-slate-200 hover:text-amber-400"
            >
              Đặt lịch vận chuyển
            </button>
            <button
              onClick={() => scrollToSection('tra-cuu')}
              className="block w-full min-h-11 text-left py-3 text-slate-200 hover:text-amber-400"
            >
              Tra cứu trạng thái chuyến
            </button>
            <a
              href={`tel:${company.hotline.replace(/\s+/g, '')}`}
              className="flex items-center gap-2 py-2 text-amber-400 font-semibold"
            >
              <Phone className="w-4 h-4" /> Hotline: {company.hotline}
            </a>
          </div>
        )}
      </header>
      {infoError && <div className="w-full bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs text-amber-900" role="status" aria-live="polite">{infoError}</div>}
      {infoLoading && <span className="sr-only" role="status">Đang tải thông tin doanh nghiệp...</span>}

      {/* HERO SECTION */}
      <section className="relative bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 text-white overflow-hidden">
        <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#f59e0b_1px,transparent_1px)] [background-size:24px_24px]" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20 relative grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              Chủ xe trực tiếp điều hành — Báo giá minh bạch, không qua trung gian
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
              Vận chuyển hàng hóa tại{' '}
              <span className="text-amber-400">{company.service_area || 'Hà Nội'}</span>
            </h1>
            <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
              {company.slogan} Nhận chuyển nhà, chuyển trọ và chuyển văn phòng trọn gói. Phương tiện được điều phối phù hợp với khối lượng hàng và lộ trình thực tế.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                onClick={() => scrollToSection('dat-xe')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm sm:text-base shadow-lg shadow-amber-500/20 transition cursor-pointer"
              >
                Đặt xe / Nhận báo giá ngay
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => scrollToSection('tra-cuu')}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm sm:text-base transition cursor-pointer"
              >
                <Search className="w-4 h-4 text-amber-400" />
                Tra cứu đơn hàng
              </button>
            </div>

            <div className="flex flex-wrap gap-3 pt-4 border-t border-white/10 text-sm text-slate-300">
              <span className="inline-flex items-center gap-2"><MapPin className="w-4 h-4 text-amber-400" />{company.address}</span>
            </div>
          </div>

          {/* Quick Track Card in Hero */}
          <div className="lg:col-span-5">
            <div className="bg-white text-slate-900 rounded-2xl p-6 shadow-2xl border border-slate-200/70 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Search className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-base">Tra cứu nhanh chuyến xe</h2>
                  <p className="text-xs text-slate-500">Cần mã chuyến và SĐT đã dùng để đặt</p>
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runTrack();
                  scrollToSection('tra-cuu');
                }}
                className="grid sm:grid-cols-[1fr_1fr_auto] gap-2"
              >
                <input
                  type="text"
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder="Mã chuyến"
                  aria-label="Mã chuyến cần tra cứu"
                  className="min-w-0 min-h-12 px-3 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <input
                  type="tel"
                  inputMode="tel"
                  value={trackPhone}
                  onChange={(e) => setTrackPhone(e.target.value)}
                  placeholder="Số điện thoại đặt chuyến"
                  aria-label="Số điện thoại dùng để đặt chuyến"
                  className="min-w-0 min-h-12 px-3 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button type="submit" disabled={trackLoading}
                  className="min-h-12 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold shrink-0 cursor-pointer">
                  {trackLoading ? 'Đang tìm...' : 'Kiểm tra'}
                </button>
              </form>
              {trackError && <p className="text-sm text-rose-700" role="alert">{trackError}</p>}


              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs text-slate-600">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>Trao đổi điều kiện vận chuyển trước khi xác nhận đơn</span>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>Báo giá sau khi xác nhận tuyến đường và loại hàng</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SERVICES & FLEET */}
      <section id="dich-vu" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 w-full space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
            Dịch vụ vận chuyển chủ lực
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
            Giải pháp vận tải phù hợp cho từng nhu cầu
          </h2>
          <p className="text-sm sm:text-base text-slate-600">
            Tận tâm · Uy tín · Chuyên nghiệp. Phạm vi vận chuyển: nội thành Hà Nội và đi tỉnh; liên hệ để xác nhận lộ trình và báo giá.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {services.map((svc) => (
            <div
              key={svc.id}
              className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    {svc.id === 'hop-dong-xe-khach' ? (
                      <Bus className="w-6 h-6" />
                    ) : (
                      <Truck className="w-6 h-6" />
                    )}
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                    {svc.badge}
                  </span>
                </div>
                <div>
                  <h3 className="font-bold text-lg text-slate-900">{svc.title}</h3>
                  <p className="text-xs font-semibold text-amber-700 mt-0.5">{svc.subtitle}</p>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{svc.description}</p>
                <ul className="space-y-1.5 pt-2">
                  {svc.highlights.map((h) => (
                    <li key={h} className="flex items-center gap-2 text-xs font-medium text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      {h}
                    </li>
                  ))}
                </ul>
              </div>

              <button
                onClick={() => {
                  setBookingForm((prev) => ({
                    ...prev,
                    cargo_type: prev.cargo_type,
                  }));
                  scrollToSection('dat-xe');
                }}
                className="mt-5 w-full py-2.5 rounded-xl border border-slate-200 hover:border-amber-500 hover:bg-amber-50 text-sm font-semibold text-slate-800 transition cursor-pointer"
              >
                Đặt loại dịch vụ này
              </button>
            </div>
          ))}
        </div>

        {/* Fleet summary */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Truck className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <h3 className="font-bold text-base sm:text-lg">Đội xe được điều phối linh hoạt</h3>
            <p className="text-sm text-slate-600">
              Phương tiện được lựa chọn phù hợp với loại hàng, khối lượng và lộ trình của từng chuyến.
            </p>
          </div>
          {info && (
            <div className="sm:text-right text-sm text-slate-700">
              <span className="font-bold text-slate-900">{vehiclesCount}</span> phương tiện đang hoạt động
            </div>
          )}
        </div>
      </section>

      {/* PRICING & POLICIES */}
      <section id="bang-gia" className="bg-white border-y border-slate-200 py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                Bảng giá tham khảo &amp; Chính sách
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                Cước phí minh bạch theo tuyến đường
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md">
              Giá được xác nhận theo điểm đi, điểm đến, khối lượng và yêu cầu dịch vụ. Vui lòng liên hệ Hotline/Zalo để nhận báo giá.
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-3.5 px-4 font-semibold">Tuyến đường / Khu vực</th>
                  <th className="py-3.5 px-4 font-semibold">Loại xe phù hợp</th>
                  <th className="py-3.5 px-4 font-semibold">Giá tham khảo</th>
                  <th className="py-3.5 px-4 font-semibold">Ghi chú &amp; Hỗ trợ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pricing.map((row, idx) => (
                  <tr key={idx} className="hover:bg-amber-50/40 transition">
                    <td className="py-3.5 px-4 font-semibold text-slate-900">{row.route}</td>
                    <td className="py-3.5 px-4 text-slate-700">{row.vehicle}</td>
                    <td className="py-3.5 px-4 font-bold text-amber-700 whitespace-nowrap tabular-nums">
                      {row.priceRange}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex gap-3">
              <FileCheck2 className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <div className="font-bold text-slate-900">Vận chuyển hàng hóa 24h</div>
                <p className="text-slate-600 mt-0.5">
                  Nhận yêu cầu vận chuyển nội thành Hà Nội và đi các tỉnh.
                </p>
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex gap-3">
              <Package className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <div className="font-bold text-slate-900">Chuyển nhà, chuyển trọ trọn gói</div>
                <p className="text-slate-600 mt-0.5">
                  Liên hệ để trao đổi khối lượng đồ, địa chỉ và phạm vi công việc.
                </p>
              </div>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex gap-3">
              <ShieldCheck className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <div className="font-bold text-slate-900">Chuyển văn phòng trọn gói</div>
                <p className="text-slate-600 mt-0.5">
                  Nhận thông tin lộ trình và lịch dự kiến để tư vấn, báo giá theo nhu cầu.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BOOKING FORM + TRACKING SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 w-full grid lg:grid-cols-12 gap-8 items-start">
        {/* Form Đặt lịch / Yêu cầu vận chuyển */}
        <div id="dat-xe" className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
          <div className="space-y-1.5 mb-6">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
              Đặt lịch vận chuyển &amp; Liên hệ
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900">
              Gửi yêu cầu đặt xe / báo giá chuyến
            </h2>
            <p className="text-sm text-slate-500">
              Thông tin sẽ chuyển vào hệ thống điều hành để doanh nghiệp kiểm tra và liên hệ xác nhận.
            </p>
          </div>

          {bookingResult ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="font-bold text-lg text-emerald-900">
                    Đã gửi yêu cầu vận chuyển thành công!
                  </h3>
                  <p className="text-sm text-emerald-800 mt-1">
                    Doanh nghiệp sẽ liên hệ theo số điện thoại bạn cung cấp để trao đổi yêu cầu và báo giá.
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl p-4 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">Mã tra cứu chuyến của bạn</div>
                  <div className="text-xl font-extrabold font-mono text-slate-900">
                    {bookingResult.tracking_code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTrackCode(bookingResult.tracking_code);
                    setTrackPhone(bookingResult.customer_phone);
                    runTrack(bookingResult.tracking_code, bookingResult.customer_phone);
                    scrollToSection('tra-cuu');
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Kiểm tra trạng thái ngay
                </button>
              </div>

              <button
                type="button"
                onClick={() => setBookingResult(null)}
                className="text-sm font-semibold text-emerald-800 underline cursor-pointer"
              >
                + Gửi thêm một yêu cầu khác
              </button>
            </div>
          ) : (
            <form onSubmit={handleBookingSubmit} className="space-y-4">
              {bookingError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700" role="alert" aria-live="assertive">
                  {bookingError}
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Họ tên / Tên người liên hệ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingForm.customer_name}
                    onChange={(e) => setBookingForm({ ...bookingForm, customer_name: e.target.value })}
                    placeholder="VD: Anh Minh / Công ty ABC"
                    className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Số điện thoại <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={20}
                    required
                    value={bookingForm.customer_phone}
                    onChange={(e) => setBookingForm({ ...bookingForm, customer_phone: e.target.value })}
                    placeholder="VD: 0909 123 456"
                    className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Điểm lấy hàng / Điểm đi <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingForm.origin}
                    onChange={(e) => setBookingForm({ ...bookingForm, origin: e.target.value })}
                    placeholder="VD: Khương Trung, Thanh Xuân, Hà Nội"
                    className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Điểm giao hàng / Điểm đến <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingForm.destination}
                    onChange={(e) => setBookingForm({ ...bookingForm, destination: e.target.value })}
                    placeholder="VD: TP. Cần Thơ hoặc Biên Hòa"
                    className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Loại hàng hóa / Dịch vụ
                  </label>
                  <input
                    type="text"
                    value={bookingForm.cargo_type}
                    onChange={(e) => setBookingForm({ ...bookingForm, cargo_type: e.target.value })}
                    placeholder="VD: Đồ gia dụng, vật liệu, hàng đóng kiện"
                    className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Khối lượng / Số lượng
                  </label>
                  <input
                    type="text"
                    value={bookingForm.cargo_weight}
                    onChange={(e) => setBookingForm({ ...bookingForm, cargo_weight: e.target.value })}
                    placeholder="VD: 2 tấn / 30 kiện"
                    className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Thời gian mong muốn
                  </label>
                  <input
                    type="text"
                    value={bookingForm.desired_time}
                    onChange={(e) => setBookingForm({ ...bookingForm, desired_time: e.target.value })}
                    placeholder="VD: 08:00 sáng mai"
                    className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Ngày dự kiến</label>
                  <input type="date" value={bookingForm.trip_date}
                    onChange={(e) => setBookingForm({ ...bookingForm, trip_date: e.target.value })}
                    className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ghi chú thêm (bốc xếp, chiều cao hầm, giờ cấm tải...)
                </label>
                <textarea
                  rows={3}
                  value={bookingForm.customer_note}
                  onChange={(e) => setBookingForm({ ...bookingForm, customer_note: e.target.value })}
                  placeholder="VD: Cần 2 người phụ bốc hàng lên tầng 1, yêu cầu xe thùng kín..."
                  className="w-full min-h-12 px-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={bookingSubmitting}
                className="w-full min-h-12 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-base shadow-sm transition cursor-pointer"
              >
                {bookingSubmitting ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu đặt xe ngay'}
              </button>
            </form>
          )}
        </div>

        {/* Tra cứu trạng thái chuyến / đơn vận */}
        <div id="tra-cuu" className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
              Tra cứu trực tuyến
            </span>
            <h2 className="text-2xl font-extrabold text-slate-900">
              Kiểm tra trạng thái đơn / chuyến xe
            </h2>
            <p className="text-sm text-slate-500">
              Để bảo vệ thông tin đơn hàng, vui lòng nhập cả mã chuyến và số điện thoại đã dùng khi đặt.
            </p>
          </div>

          <form onSubmit={handleTrackSubmit} className="grid sm:grid-cols-[1fr_1fr_auto] gap-2">
            <input type="text" value={trackCode} onChange={(e) => setTrackCode(e.target.value)}
              placeholder="Mã chuyến" aria-label="Mã chuyến cần tra cứu"
              className="min-w-0 min-h-12 px-3 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500" />
            <input type="tel" inputMode="tel" value={trackPhone} onChange={(e) => setTrackPhone(e.target.value)}
              placeholder="Số điện thoại đặt chuyến" aria-label="Số điện thoại dùng để đặt chuyến"
              className="min-w-0 min-h-12 px-3 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500" />
            <button type="submit" disabled={trackLoading}
              className="min-h-12 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold shrink-0 cursor-pointer">
              {trackLoading ? 'Đang tìm...' : 'Tra cứu'}
            </button>
          </form>

          {trackError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-700" role="alert" aria-live="assertive">
              {trackError}
            </div>
          )}

          {trackLoading && <div className="p-4 text-center text-sm text-slate-600" role="status">Đang tra cứu mã chuyến...</div>}

          {trackResults === null && !trackLoading && (
            <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
              <Search className="w-6 h-6 text-slate-400 mx-auto" />
              <div className="text-xs text-slate-500">
                Tra cứu riêng tư: cần nhập đủ mã chuyến và số điện thoại đã dùng để đặt.
              </div>

            </div>
          )}

          {trackResults !== null && trackResults.length === 0 && (
            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-center text-sm text-slate-600">
              Không tìm thấy chuyến hàng nào khớp với <span className="font-semibold">"{trackCode}"</span>.
              Vui lòng kiểm tra lại mã chuyến hoặc liên hệ hotline {company.hotline}.
            </div>
          )}

          {trackResults && trackResults.length > 0 && (
            <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
              {trackResults.map((item) => {
                const steps = [
                  { key: 'pending', label: 'Chờ xác nhận' },
                  { key: 'in_transit', label: 'Đang vận chuyển' },
                  { key: 'completed', label: 'Hoàn thành' },
                ];
                const activeIdx =
                  item.status === 'completed' ? 2 : item.status === 'in_transit' ? 1 : item.status === 'pending' ? 0 : -1;

                return (
                  <div
                    key={item.tracking_code}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-sm font-bold text-slate-900">
                          {item.tracking_code}
                        </span>
                        <span className="text-xs text-slate-500 ml-2">
                          Ngày: {formatDateVN(item.trip_date)}
                        </span>
                      </div>
                      <TripStatusBadge status={item.status} />
                    </div>

                    {/* Stepper tiến trình */}
                    {item.status !== 'cancelled' && (
                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        {steps.map((st, idx) => {
                          const reached = idx <= activeIdx;
                          return (
                            <div key={st.key} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  reached
                                    ? item.status === 'completed'
                                      ? 'bg-emerald-500'
                                      : 'bg-amber-500'
                                    : 'bg-slate-200'
                                }`}
                              />
                              <div
                                className={`text-[11px] font-medium ${
                                  reached ? 'text-slate-900 font-semibold' : 'text-slate-400'
                                }`}
                              >
                                {st.label}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="text-xs space-y-1.5 text-slate-700 bg-white p-3 rounded-lg border border-slate-200/70">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>
                          <strong>{item.origin}</strong> → <strong>{item.destination}</strong>
                        </span>
                      </div>
                      {(item.cargo_type || item.cargo_weight) && (
                        <div className="flex items-start gap-2">
                          <Package className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                          <span>
                            {item.cargo_type || 'Hàng hóa'}
                            {item.cargo_weight ? ` (${item.cargo_weight})` : ''}
                          </span>
                        </div>
                      )}
                      {item.plate_number && (
                        <div className="flex items-start gap-2">
                          <Truck className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                          <span>
                            Xe <strong className="font-mono">{item.plate_number}</strong>
                            {item.driver_name ? ` • Tài xế: ${item.driver_name}` : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="mt-auto bg-slate-950 text-slate-300 border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid sm:grid-cols-2 gap-8 text-sm">
          <div className="space-y-2">
            <div className="font-bold text-white text-base flex items-center gap-2">
              <Truck className="w-5 h-5 text-amber-400" />
              {company.name}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{company.address}</p>
            {company.taxCode && <p className="text-xs text-slate-400">MST: {company.taxCode}</p>}
          </div>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="font-semibold text-white">Liên hệ điều hành</div>
            <p>Điện thoại: <a className="text-amber-400" href={`tel:${company.hotline.replace(/\s+/g, '')}`}>{company.hotline}</a></p>
            {company.phone_secondary && <p>Điện thoại phụ: <a className="text-amber-400" href={`tel:${company.phone_secondary.replace(/\s+/g, '')}`}>{company.phone_secondary}</a></p>}
            {company.zalo && <p>Zalo: <a className="text-amber-400" href={`https://zalo.me/${company.zalo.replace(/\D/g, '')}`}>{company.zalo}</a></p>}
            {company.email && <p>Email: <a className="text-amber-400" href={`mailto:${company.email}`}>{company.email}</a></p>}
            {company.workingHours && <p className="text-slate-400">Giờ làm việc: {company.workingHours}</p>}
          </div>
        </div>
      </footer>
    </div>
  );
}
