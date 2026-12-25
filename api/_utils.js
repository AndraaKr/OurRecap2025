import crypto from 'node:crypto';
import { Redis } from '@upstash/redis';
import { geolocation, ipAddress, waitUntil as vercelWaitUntil } from '@vercel/functions';

export const SLIDE_ORDER = [
  'scene-cover',
  'scene-vellum',
  'scene-stats',
  'chapter-roblox',
  'chapter-billiard',
  'chapter-iceskate',
  'chapter-k3mart',
  'chapter-ejji',
  'chapter-karnaval',
  'chapter-nugaspace',
  'scene-reflection',
  'scene-letter',
  'scene-closing',
];

export const BOOK_SECTIONS = [
  'book-cover',
  'book-ch-0',
  'book-ch-1',
  'book-ch-2',
  'book-ch-3',
  'book-ch-4',
  'book-ch-5',
  'book-ch-6',
  'book-ch-7',
  'book-closing',
];

export const TOTAL_SLIDES = SLIDE_ORDER.length;

export const ADMIN_NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

class MemoryRedis {
  constructor() {
    this.kv = new Map();
    this.lists = new Map();
    this.zsets = new Map();
    this.expiries = new Map();
  }
  _alive(k) {
    const exp = this.expiries.get(k);
    if (exp && Date.now() > exp) {
      this.kv.delete(k);
      this.lists.delete(k);
      this.zsets.delete(k);
      this.expiries.delete(k);
      return false;
    }
    return true;
  }
  async get(k) {
    if (!this._alive(k)) return null;
    return this.kv.has(k) ? this.kv.get(k) : null;
  }
  async mget(keys) {
    const arr = Array.isArray(keys) ? keys : [keys];
    return Promise.all(arr.map((k) => this.get(k)));
  }
  async set(k, v, opts = {}) {
    this._alive(k);
    if (opts.nx && this.kv.has(k)) return null;
    const parsed = typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return v; } })() : v;
    this.kv.set(k, parsed);
    if (opts.ex) this.expiries.set(k, Date.now() + opts.ex * 1000);
    return 'OK';
  }
  async incr(k) {
    this._alive(k);
    const next = (Number(this.kv.get(k)) || 0) + 1;
    this.kv.set(k, next);
    return next;
  }
  async expire(k, sec) {
    this.expiries.set(k, Date.now() + sec * 1000);
    return 1;
  }
  async del(...keys) {
    let count = 0;
    for (const k of keys.flat()) {
      const existed = this.kv.delete(k) || this.lists.delete(k) || this.zsets.delete(k);
      this.expiries.delete(k);
      if (existed) count++;
    }
    return count;
  }
  async lrem(k, _count, val) {
    if (!this._alive(k)) return 0;
    const list = this.lists.get(k) || [];
    const next = list.filter((x) => x !== val);
    this.lists.set(k, next);
    return list.length - next.length;
  }
  async zrem(k, ...members) {
    if (!this._alive(k)) return 0;
    const z = this.zsets.get(k);
    if (!z) return 0;
    let removed = 0;
    for (const m of members.flat()) {
      if (z.delete(String(m))) removed++;
    }
    return removed;
  }
  async lpush(k, ...vals) {
    this._alive(k);
    const list = this.lists.get(k) || [];
    for (const v of vals) list.unshift(v);
    this.lists.set(k, list);
    return list.length;
  }
  async rpush(k, ...vals) {
    this._alive(k);
    const list = this.lists.get(k) || [];
    for (const v of vals) {
      const parsed = typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return v; } })() : v;
      list.push(parsed);
    }
    this.lists.set(k, list);
    return list.length;
  }
  async ltrim(k, start, stop) {
    if (!this._alive(k)) return 'OK';
    const list = this.lists.get(k) || [];
    const len = list.length;
    const s = start < 0 ? Math.max(0, len + start) : start;
    const e = stop < 0 ? len + stop : stop;
    this.lists.set(k, e < s ? [] : list.slice(s, e + 1));
    return 'OK';
  }
  async lrange(k, start, stop) {
    if (!this._alive(k)) return [];
    const list = this.lists.get(k) || [];
    const len = list.length;
    if (!len) return [];
    const s = start < 0 ? Math.max(0, len + start) : start;
    const e = stop < 0 ? len + stop : stop;
    return e < s ? [] : list.slice(s, e + 1);
  }
  async zadd(k, item) {
    this._alive(k);
    const z = this.zsets.get(k) || new Map();
    z.set(String(item.member), Number(item.score));
    this.zsets.set(k, z);
    return 1;
  }
  async zremrangebyscore(k, min, max) {
    if (!this._alive(k)) return 0;
    const z = this.zsets.get(k);
    if (!z) return 0;
    let removed = 0;
    for (const [m, sc] of z.entries()) {
      if (sc >= min && sc <= max) {
        z.delete(m);
        removed++;
      }
    }
    return removed;
  }
  async zrange(k, min, max, opts = {}) {
    if (!this._alive(k)) return [];
    const z = this.zsets.get(k);
    if (!z) return [];
    const entries = [...z.entries()].sort((a, b) => a[1] - b[1]);
    if (opts.byScore) {
      return entries.filter(([, sc]) => sc >= min && sc <= max).map(([m]) => m);
    }
    const len = entries.length;
    const s = min < 0 ? Math.max(0, len + min) : min;
    const e = max < 0 ? len + max : max;
    return entries.slice(s, e + 1).map(([m]) => m);
  }
}

let _redis = null;
let _memRedis = null;

export function getRedis() {
  if (_redis) return _redis;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    _redis = new Redis({ url, token });
    return _redis;
  }
  if (process.env.LOCAL_TEST_REDIS === '1') {
    if (!_memRedis) _memRedis = new MemoryRedis();
    return _memRedis;
  }
  return null;
}

export function runWaitUntil(promise) {
  try {
    if (typeof vercelWaitUntil === 'function') {
      vercelWaitUntil(promise);
      return;
    }
  } catch {
    // Fallback outside Vercel runtime
  }
  Promise.resolve(promise).catch(() => {});
}

export function safeDecode(val) {
  if (typeof val !== 'string' || !val) return '';
  try {
    return decodeURIComponent(val.replace(/\+/g, ' ')).trim();
  } catch {
    return val.trim();
  }
}

export function getHeader(req, name) {
  if (!req || !req.headers) return '';
  const lower = name.toLowerCase();
  if (typeof req.headers.get === 'function') {
    return req.headers.get(lower) || req.headers.get(name) || '';
  }
  const v = req.headers[lower] ?? req.headers[name];
  return Array.isArray(v) ? v[0] || '' : v || '';
}

export function extractIp(req) {
  try {
    if (typeof ipAddress === 'function' && typeof req?.headers?.get === 'function') {
      const ip = ipAddress(req);
      if (ip) return String(ip).trim();
    }
  } catch {
    // Fallback to headers
  }
  const realIp = getHeader(req, 'x-real-ip');
  if (realIp) return realIp.trim();
  const xff = getHeader(req, 'x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return '0.0.0.0';
}

export function hashIp(ip) {
  const salt = process.env.IP_SALT || '';
  return crypto
    .createHash('sha256')
    .update(`${String(ip || '0.0.0.0')}:${salt}`)
    .digest('hex');
}

export function extractGeo(req) {
  let raw = {};
  try {
    if (typeof geolocation === 'function' && typeof req?.headers?.get === 'function') {
      raw = geolocation(req) || {};
    }
  } catch {
    raw = {};
  }

  const city = safeDecode(raw.city || getHeader(req, 'x-vercel-ip-city'));
  const region = safeDecode(raw.countryRegion || getHeader(req, 'x-vercel-ip-country-region'));
  const country = safeDecode(raw.country || getHeader(req, 'x-vercel-ip-country'));

  const latNum = Number.parseFloat(raw.latitude ?? getHeader(req, 'x-vercel-ip-latitude'));
  const lonNum = Number.parseFloat(raw.longitude ?? getHeader(req, 'x-vercel-ip-longitude'));
  const validCoords =
    Number.isFinite(latNum) &&
    Number.isFinite(lonNum) &&
    Math.abs(latNum) <= 90 &&
    Math.abs(lonNum) <= 180;

  return {
    city: city || '',
    region: region || '',
    country: country || '',
    lat: validCoords ? Number(latNum.toFixed(4)) : null,
    lon: validCoords ? Number(lonNum.toFixed(4)) : null,
  };
}

export async function resolvePlace(r, lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return {};
  const key = `geo:${lat.toFixed(3)},${lon.toFixed(3)}`;
  try {
    const c = await r.get(key);
    if (c) return typeof c === 'string' ? JSON.parse(c) : c;
  } catch {}
  let place = {};
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&accept-language=id&lat=${lat}&lon=${lon}`,
      {
        headers: { 'user-agent': 'ourrecap2025/1.0 (personal recap page)' },
        signal: ctrl.signal,
      }
    );
    clearTimeout(timer);
    if (res.ok) {
      const a = (await res.json()).address || {};
      place = {
        suburb: a.village || a.suburb || a.neighbourhood || a.hamlet || '',
        district: a.city_district || a.district || a.county || '',
        city: a.city || a.town || a.municipality || '',
        region: a.state || '',
        country: a.country_code ? a.country_code.toUpperCase() : '',
      };
    }
  } catch {}
  try {
    await r.set(key, JSON.stringify(place), { ex: 2592000 });
  } catch {}
  return place;
}

export async function resolveIsp(r, ip) {
  if (!ip || ip === '0.0.0.0') return '';
  const key = `isp:${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16)}`;
  try {
    const c = await r.get(key);
    if (c) return String(c);
  } catch {}
  let isp = '';
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=isp,as,org`, {
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const j = await res.json();
      isp = j.isp || j.org || j.as || '';
    }
  } catch {}
  if (isp) {
    try {
      await r.set(key, isp, { ex: 2592000 });
    } catch {}
  }
  return isp;
}

export function placeLabel(p = {}) {
  const parts = [p.suburb, p.district, p.city, p.region, p.country].filter(Boolean);
  const out = [];
  for (const s of parts) if (!out.includes(s)) out.push(s);
  return out.join(', ') || 'Lokasi tidak diketahui';
}

export function parseCookies(req) {
  const raw = getHeader(req, 'cookie');
  const out = {};
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = safeDecode(v);
  }
  return out;
}

export function safeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isAdminConfigured() {
  const path = process.env.ADMIN_PATH || '';
  const key = process.env.ADMIN_KEY || '';
  return path.length > 0 && key.length >= 32;
}

export function computeAdminToken() {
  const key = process.env.ADMIN_KEY || '';
  if (key.length < 32) return '';
  return crypto.createHmac('sha256', key).update('admin-session-v1').digest('hex');
}

export function verifyAdminKey(candidate) {
  if (!isAdminConfigured()) return false;
  return safeEqualStr(String(candidate || ''), process.env.ADMIN_KEY);
}

export function verifyAdminCookie(req) {
  if (!isAdminConfigured()) return false;
  const cookies = parseCookies(req);
  const expected = computeAdminToken();
  if (!expected || !cookies.k) return false;
  return safeEqualStr(cookies.k, expected);
}

export function buildAdminSetCookie() {
  const token = computeAdminToken();
  return `k=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=2592000`;
}

export function notFoundResponse() {
  return new Response('Not Found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      ...ADMIN_NO_STORE_HEADERS,
    },
  });
}

const BOT_RE =
  /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegrambot|discordbot|preview|curl|wget|python|headlesschrome|lighthouse|vercel-screenshot|ahrefs|semrush|bingpreview|embedly|pinterest|slackbot|go-http-client|axios|node-fetch/i;

export function detectBot(ua, webdriverFlag) {
  if (webdriverFlag === true) return true;
  if (!ua || typeof ua !== 'string' || ua.trim().length < 10) return true;
  return BOT_RE.test(ua);
}

export function parseDevice(ua = '') {
  const s = String(ua || '');
  let deviceType = 'desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(s)) {
    deviceType = 'tablet';
  } else if (/mobi|iphone|ipod|android|blackberry|iemobile|opera mini/i.test(s)) {
    deviceType = 'mobile';
  }

  let os = 'OS';
  if (/iphone/i.test(s)) os = 'iPhone · iOS';
  else if (/ipad/i.test(s)) os = 'iPad · iPadOS';
  else if (/android/i.test(s)) os = 'Android';
  else if (/mac os x|macintosh/i.test(s)) os = 'macOS';
  else if (/windows/i.test(s)) os = 'Windows';
  else if (/linux/i.test(s)) os = 'Linux';

  let browser = 'Browser';
  if (/edg\//i.test(s)) browser = 'Edge';
  else if (/opr\/|opera/i.test(s)) browser = 'Opera';
  else if (/samsungbrowser/i.test(s)) browser = 'Samsung Internet';
  else if (/crios|chrome\//i.test(s)) browser = 'Chrome';
  else if (/fxios|firefox\//i.test(s)) browser = 'Firefox';
  else if (/safari\//i.test(s)) browser = 'Safari';

  const prefix =
    deviceType === 'desktop' && !/macOS|Windows|Linux/.test(os) ? 'Desktop' : os;
  return {
    deviceType,
    deviceModel: `${prefix} ${browser}`.trim(),
  };
}

export function checkAllowedHost(req, payloadHost = '') {
  const prodHost = (process.env.PROD_HOST || 'ourrecap-2025.vercel.app').trim().toLowerCase();
  const allowPreview = process.env.ALLOW_PREVIEW_TRACKING === '1';

  let candidate = String(payloadHost || '').trim().toLowerCase();
  if (!candidate) {
    const origin = getHeader(req, 'origin') || getHeader(req, 'referer');
    if (origin) {
      try {
        candidate = new URL(origin).hostname.toLowerCase();
      } catch {
        candidate = '';
      }
    }
  }
  if (!candidate) {
    const hostHdr = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
    candidate = hostHdr.split(':')[0].trim().toLowerCase();
  }

  if (!candidate) return { allowed: false, isPreview: false, hostname: '' };
  if (candidate === prodHost) {
    const isNonProdEnv = Boolean(process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production');
    return { allowed: true, isPreview: allowPreview && isNonProdEnv, hostname: candidate };
  }
  if (allowPreview && candidate.endsWith('.vercel.app')) {
    return { allowed: true, isPreview: true, hostname: candidate };
  }
  if (
    allowPreview &&
    process.env.LOCAL_TEST_REDIS === '1' &&
    (candidate === '127.0.0.1' || candidate === 'localhost')
  ) {
    return { allowed: true, isPreview: true, hostname: candidate };
  }
  return { allowed: false, isPreview: false, hostname: candidate };
}

export function computeEngagementScore(sess) {
  const dwellValues = Object.values(sess?.dwell || {});
  const totalDwellSec = dwellValues.reduce((acc, v) => acc + (Number(v) || 0), 0) / 1000;
  const dwellPts = Math.min(45, (totalDwellSec / 90) * 45);

  const uniqueViewed = Array.isArray(sess?.viewedSections) ? sess.viewedSections.length : 0;
  const sectionPts = Math.min(35, (uniqueViewed / TOTAL_SLIDES) * 35);

  const cursorVar = Math.max(0, Number(sess?.cursorVar) || 0);
  const cursorNorm = Math.min(1, Math.log1p(cursorVar * 8) / Math.log1p(16));
  const interactions =
    (Array.isArray(sess?.clicks) ? sess.clicks.length : 0) +
    (Array.isArray(sess?.scrollStops) ? sess.scrollStops.length : 0);
  const interNorm = Math.min(1, interactions / 8);

  const dynRaw =
    cursorVar > 0 ? cursorNorm * 0.55 + interNorm * 0.45 : Math.min(1, interNorm * 0.9);
  const dynPts = Math.min(20, dynRaw * 20);

  return Math.max(0, Math.min(100, Math.round(dwellPts + sectionPts + dynPts)));
}

export function formatLocalTime(epochMs, tz = 'Asia/Jakarta') {
  const safeTz = typeof tz === 'string' && tz.length <= 64 ? tz : 'Asia/Jakarta';
  try {
    const d = new Date(epochMs);
    const hm = new Intl.DateTimeFormat('id-ID', {
      timeZone: safeTz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(d)
      .replace('.', ':');
    let tzShort = safeTz;
    if (safeTz === 'Asia/Jakarta') tzShort = 'WIB';
    else if (safeTz === 'Asia/Makassar') tzShort = 'WITA';
    else if (safeTz === 'Asia/Jayapura') tzShort = 'WIT';
    else if (safeTz.includes('/')) tzShort = safeTz.split('/').pop().replace(/_/g, ' ');
    return `${hm} ${tzShort}`;
  } catch {
    const d = new Date(epochMs + 7 * 3600 * 1000);
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    return `${hh}:${mm} WIB`;
  }
}
