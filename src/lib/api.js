function clearLegacyToken() {
  try {
    localStorage.removeItem('vantai_ductrong_token');
  } catch {
    // Storage may be unavailable in private browsing; cookie sessions still work.
  }
}

async function request(url, options = {}) {
  clearLegacyToken();
  const headers = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (res.status === 401 && (url.startsWith('/api/admin/') || url === '/api/auth/me')) {
    window.dispatchEvent(new CustomEvent('auth:expired'));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi kết nối (${res.status}). Vui lòng thử lại.`);
  return data;
}

export const api = {
  // Public
  getPublicInfo: () => request('/api/public/info'),
  getCompanySettings: () => request('/api/admin/settings'),
  updateCompanySettings: (payload) =>
    request('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  createBooking: (payload) =>
    request('/api/public/bookings', { method: 'POST', body: JSON.stringify(payload) }),
  trackOrder: (payload) =>
    request('/api/public/track', { method: 'POST', body: JSON.stringify(payload) }),

  // Auth: session token is HttpOnly and never exposed to JavaScript.
  login: (username, password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST', body: '{}' }),

  // Dashboard
  getDashboard: (from, to) =>
    request(`/api/admin/dashboard?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),

  // Vehicles
  getVehicles: () => request('/api/admin/vehicles'),
  createVehicle: (payload) =>
    request('/api/admin/vehicles', { method: 'POST', body: JSON.stringify(payload) }),
  updateVehicle: (id, payload) =>
    request(`/api/admin/vehicles/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteVehicle: (id) => request(`/api/admin/vehicles/${id}`, { method: 'DELETE' }),

  // Customers
  getCustomers: (q = '', tag = '') =>
    request(`/api/admin/customers?q=${encodeURIComponent(q)}&tag=${encodeURIComponent(tag)}`),
  getCustomerDetail: (id) => request(`/api/admin/customers/${id}`),
  createCustomer: (payload) =>
    request('/api/admin/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id, payload) =>
    request(`/api/admin/customers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCustomer: (id) => request(`/api/admin/customers/${id}`, { method: 'DELETE' }),

  // Trips
  getTrips: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== '')
    ).toString();
    return request(`/api/admin/trips${qs ? `?${qs}` : ''}`);
  },
  createTrip: (payload) =>
    request('/api/admin/trips', { method: 'POST', body: JSON.stringify(payload) }),
  updateTrip: (id, payload) =>
    request(`/api/admin/trips/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteTrip: (id) => request(`/api/admin/trips/${id}`, { method: 'DELETE' }),

  // Expenses
  getExpenses: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, value]) => value !== undefined && value !== '')
    ).toString();
    return request(`/api/admin/expenses${qs ? `?${qs}` : ''}`);
  },
  createExpense: (payload) =>
    request('/api/admin/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  updateExpense: (id, payload) =>
    request(`/api/admin/expenses/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteExpense: (id) => request(`/api/admin/expenses/${id}`, { method: 'DELETE' }),

  // Reports & Export
  getReports: (from, to) =>
    request(`/api/admin/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),

  async downloadExport(from, to, format) {
    const res = await fetch(
      `/api/admin/export?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&format=${encodeURIComponent(format)}`,
      { credentials: 'same-origin', cache: 'no-store' }
    );
    if (res.status === 401) window.dispatchEvent(new CustomEvent('auth:expired'));
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Không thể xuất báo cáo.');
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `BaoCao_VanTai_${from}_${to}.${format}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  },
};
