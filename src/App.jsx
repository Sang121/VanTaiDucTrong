import { useEffect, useState } from 'react';
import { api } from './lib/api.js';
import PublicPortal from './components/PublicPortal.jsx';
import AdminLogin from './components/AdminLogin.jsx';
import AdminLayout from './components/admin/AdminLayout.jsx';

function viewFromHash() {
  return window.location.hash.startsWith('#/admin') ? 'admin' : 'public';
}

export default function App() {
  const [view, setView] = useState(viewFromHash);
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(false);

  useEffect(() => {
    const onHashChange = () => setView(viewFromHash());
    const onAuthExpired = () => {
      setUser(null);
      if (viewFromHash() !== 'admin') {
        window.location.hash = '/admin';
        setView('admin');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('auth:expired', onAuthExpired);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('auth:expired', onAuthExpired);
    };
  }, []);

  useEffect(() => {
    if (view !== 'admin') {
      setCheckingAuth(false);
      setUser(null);
      return undefined;
    }
    let active = true;
    setCheckingAuth(true);
    api.me()
      .then((response) => { if (active) setUser(response.user); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setCheckingAuth(false); });
    return () => { active = false; };
  }, [view]);

  function goPublic() {
    if (window.location.hash) window.location.hash = '';
    setView('public');
    setUser(null);
  }

  function handleLogout() {
    api.logout().catch(() => {});
    setUser(null);
    goPublic();
  }

  if (view === 'admin') {
    if (checkingAuth) {
      return (
        <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center p-4 text-sm" role="status" aria-live="polite">
          Đang kiểm tra phiên đăng nhập...
        </div>
      );
    }
    if (!user) return <AdminLogin onSuccess={setUser} onBackPublic={goPublic} />;
    return <AdminLayout user={user} onLogout={handleLogout} onViewPublic={goPublic} />;
  }

  return <PublicPortal />;
}
