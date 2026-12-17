import { useState } from 'react';
import { ArrowLeft, Lock, Truck, User } from 'lucide-react';
import { api } from '../lib/api.js';

export default function AdminLogin({ onSuccess, onBackPublic }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submitLogin(u, p) {
    setError('');
    setLoading(true);
    try {
      const res = await api.login(u, p);
      onSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    submitLogin(username, password);
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-4">
        <button
          onClick={onBackPublic}
          type="button"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-slate-300 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại Trang Khách hàng
        </button>

        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center">
              <Truck className="w-6 h-6 stroke-[2.3]" />
            </div>
            <div>
              <h1 className="font-extrabold text-xl text-slate-900">Quản Trị Chủ Xe</h1>
              <p className="text-xs text-slate-500">Vận Tải Đức Trọng — Hệ thống điều hành nội bộ</p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700" role="alert" aria-live="assertive">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tên đăng nhập
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Tên đăng nhập"
                  className="w-full min-h-12 pl-10 pr-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-12 pl-10 pr-3.5 py-3 rounded-xl border border-slate-300 text-base focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-12 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-bold text-base transition cursor-pointer"
            >
              {loading ? 'Đang xác thực...' : 'Đăng nhập quản trị'}
            </button>
          </form>

        </div>
      </div>
    </div>
  );
}
