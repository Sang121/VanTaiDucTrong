import crypto from 'node:crypto';

export const TOKEN_TTL_MS = 60 * 60 * 1000;
export const SESSION_COOKIE = 'vantai_session';

function getAuthSecret() {
  const secret = process.env.AUTH_SECRET;
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('AUTH_SECRET must be configured with at least 32 characters.');
  }
  return secret;
}

export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
    throw new Error('Mật khẩu phải có từ 8 đến 256 ký tự.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || password.length > 256 || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2 || !/^[0-9a-f]{32}$/i.test(parts[0]) || !/^[0-9a-f]{128}$/i.test(parts[1])) return false;
  try {
    const keyBuf = Buffer.from(parts[1], 'hex');
    const derivedBuf = crypto.scryptSync(password, parts[0], 64);
    return keyBuf.length === derivedBuf.length && crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function signToken(payload) {
  const body = { ...payload, exp: Date.now() + TOKEN_TTL_MS };
  const encoded = Buffer.from(JSON.stringify(body)).toString('base64url');
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  try {
    const expectedSig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8'));
    if (!Number.isFinite(payload.exp) || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function readSessionCookie(req) {
  const raw = req.headers.cookie || '';
  for (const pair of raw.split(';')) {
    const [name, ...value] = pair.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=');
  }
  return '';
}

export function sessionCookie(token) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; Max-Age=${Math.floor(TOKEN_TTL_MS / 1000)}; Path=/; HttpOnly; SameSite=Strict${secure}`;
}

export function clearSessionCookie() {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict${secure}`;
}

export function requireAuth(req, res, next) {
  if (typeof process.env.AUTH_SECRET !== 'string' || Buffer.byteLength(process.env.AUTH_SECRET, 'utf8') < 32) {
    return res.status(503).json({ error: 'Cấu hình AUTH_SECRET chưa hợp lệ (cần ít nhất 32 ký tự). Vui lòng cấu hình máy chủ.' });
  }
  const user = verifyToken(readSessionCookie(req));
  if (!user || !Number.isSafeInteger(user.id) || !user.username || user.role !== 'owner') {
    return res.status(401).json({ error: 'Phiên đăng nhập hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.' });
  }
  req.user = user;
  next();
}
