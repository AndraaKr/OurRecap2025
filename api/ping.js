import {
  SLIDE_ORDER,
  checkAllowedHost,
  computeEngagementScore,
  detectBot,
  extractGeo,
  extractIp,
  formatLocalTime,
  getHeader,
  getRedis,
  hashIp,
  parseCookies,
  parseDevice,
  runWaitUntil,
  verifyAdminCookie,
} from './_utils.js';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const VALID_SLIDES = new Set(SLIDE_ORDER);

function empty204() {
  return new Response(null, { status: 204 });
}

function clamp(n, min, max) {
  const v = Number(n);
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

function cleanStr(val, maxLen = 120) {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen).trim();
}

function cleanSection(val) {
  const s = cleanStr(val, 40);
  if (VALID_SLIDES.has(s)) return s;
  return /^[a-zA-Z0-9_-]{1,40}$/.test(s) ? s : 'slide1';
}

async function sendTelegramOpen(sess, isPreview) {
  const token = process.env.TG_TOKEN;
  const chatId = process.env.TG_CHAT;
  if (!token || !chatId || sess.isInternal || sess.isBot) return;

  const redis = getRedis();
  if (redis) {
    const rl = await redis.set(`rl:tg:${sess.fp}`, '1', { ex: 60, nx: true });
    if (!rl) return;
  }

  const place = sess.city || sess.region || sess.country || 'Lokasi tidak diketahui';
  const localTime = formatLocalTime(sess.openedAt, sess.tz);
  const deviceLabel = sess.screen
    ? `${sess.deviceModel} (${sess.screen})`
    : sess.deviceModel || 'Device';
  const prefix = isPreview ? '[PREVIEW] ' : '';
  const text = `${prefix}${place}, ${localTime}, ${deviceLabel}, kunjungan ke-${sess.visitNum || 1}`;

  const bodyObj = {
    chat_id: chatId,
    text,
    disable_web_page_preview: true,
  };

  const adminPath = process.env.ADMIN_PATH;
  const adminKey = process.env.ADMIN_KEY;
  if (adminPath && adminKey) {
    const host = sess.hostname || process.env.PROD_HOST || 'ourrecap-2025.vercel.app';
    const panelUrl = `https://${host}/${encodeURIComponent(adminPath)}?key=${encodeURIComponent(adminKey)}`;
    bodyObj.reply_markup = {
      inline_keyboard: [[{ text: '📊 Buka Panel', url: panelUrl }]],
    };
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyObj),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
  } catch {
    // Silent failure so ingestion never breaks
  }
}

async function processTelemetry({ payload, reqUa, ipHash, geo, serverInternal, isPreview, hostname }) {
  const redis = getRedis();
  if (!redis) return;

  const now = Date.now();
  const epochMinute = Math.floor(now / 60000);
  const rlKey = `rl:ip:${ipHash}:${epochMinute}`;
  const reqCount = await redis.incr(rlKey);
  if (reqCount === 1) {
    await redis.expire(rlKey, 70);
  }
  if (reqCount > 60) return;

  const sid = String(payload.sid);
  const fp = String(payload.fp);
  const sessKey = `sess:${sid}`;

  const rawExisting = await redis.get(sessKey);
  const existing =
    typeof rawExisting === 'string'
      ? (() => {
          try {
            return JSON.parse(rawExisting);
          } catch {
            return null;
          }
        })()
      : rawExisting;

  const ua = cleanStr(payload.ua || existing?.ua || reqUa || '', 320);
  const isInternal = Boolean(existing?.isInternal || serverInternal || payload.internal === true);
  const isBot = Boolean(existing?.isBot || detectBot(ua, payload.wd === true));
  const { deviceType, deviceModel } = parseDevice(ua);

  const events = [];
  if (payload.event) {
    events.push(payload);
  }
  if (Array.isArray(payload.events)) {
    for (const ev of payload.events.slice(0, 60)) {
      if (ev && typeof ev === 'object') events.push(ev);
    }
  }

  const hasOpen = events.some((e) => e.event === 'open');
  const isNewSession = !existing;

  let visitNum = existing?.visitNum || 1;
  if (isNewSession) {
    if (!isInternal && !isBot) {
      visitNum = await redis.incr(`fp:cnt:${fp}`);
    } else {
      visitNum = (Number(await redis.get(`fp:cnt:${fp}`)) || 0) + 1;
    }
  }

  const tz = cleanStr(payload.tz || existing?.tz || 'Asia/Jakarta', 64) || 'Asia/Jakarta';
  const openedAt = existing?.openedAt || now;

  const sess = existing
    ? { ...existing }
    : {
        sid,
        fp,
        ipHash,
        visitNum,
        isInternal,
        isBot,
        openedAt,
        lastSeenAt: now,
        tz,
        localTimeStr: formatLocalTime(openedAt, tz),
        ref: cleanStr(payload.ref || '', 240),
        hostname,
        ua,
        deviceType,
        deviceModel,
        screen: cleanStr(payload.screen || '', 24),
        vw: clamp(payload.vw, 0, 10000),
        vh: clamp(payload.vh, 0, 10000),
        docH: clamp(payload.docH, 0, 100000),
        dpr: clamp(payload.dpr || 1, 0.5, 6),
        theme: payload.theme === 'light' ? 'light' : 'dark',
        city: geo.city,
        region: geo.region,
        country: geo.country,
        lat: geo.lat,
        lon: geo.lon,
        maxDepth: 0,
        lastSection: cleanSection(payload.section || 'slide1'),
        viewedSections: [],
        dwell: {},
        clicks: [],
        scrollStops: [],
        cursorVar: 0,
        engagementScore: 0,
      };

  sess.isInternal = isInternal;
  sess.isBot = isBot;
  sess.lastSeenAt = now;
  if (payload.vw) sess.vw = clamp(payload.vw, 0, 10000);
  if (payload.vh) sess.vh = clamp(payload.vh, 0, 10000);
  if (payload.docH) sess.docH = clamp(payload.docH, 0, 100000);
  if (payload.screen) sess.screen = cleanStr(payload.screen, 24);
  if (payload.dpr) sess.dpr = clamp(payload.dpr, 0.5, 6);
  if (payload.theme) sess.theme = payload.theme === 'light' ? 'light' : 'dark';
  if (payload.section) sess.lastSection = cleanSection(payload.section);
  if (!sess.city && geo.city) sess.city = geo.city;
  if (!sess.country && geo.country) sess.country = geo.country;
  if (sess.lat === null && geo.lat !== null) {
    sess.lat = geo.lat;
    sess.lon = geo.lon;
  }

  const viewedSet = new Set(Array.isArray(sess.viewedSections) ? sess.viewedSections : []);
  if (sess.lastSection) viewedSet.add(sess.lastSection);

  for (const ev of events) {
    if (ev.section) {
      const sec = cleanSection(ev.section);
      sess.lastSection = sec;
      if (ev.event === 'view' || ev.event === 'open') {
        viewedSet.add(sec);
      }
    }
    if (ev.depth !== undefined) {
      const d = Math.round(clamp(ev.depth, 0, 100));
      if (d > (sess.maxDepth || 0)) sess.maxDepth = d;
    }
    if (ev.event === 'click' && ev.x !== undefined && ev.y !== undefined && sess.clicks.length < 200) {
      const sec = cleanSection(ev.section || sess.lastSection);
      const yRel = Number(clamp(ev.y, 0, 1).toFixed(4));
      sess.clicks.push({
        xPct: Number(clamp(ev.x, 0, 1).toFixed(4)),
        yDocPct: yRel,
        sec,
        secYPct: yRel,
        nestedIdx: Number.isInteger(ev.ni) ? clamp(ev.ni, -1, 100) : -1,
        t: clamp(ev.t || now - sess.openedAt, 0, 86400000),
      });
    }
  }

  const batch = payload.batch && typeof payload.batch === 'object' ? payload.batch : null;
  if (batch) {
    if (Array.isArray(batch.views)) {
      for (const secId of batch.views.slice(0, 32)) {
        const cleaned = cleanSection(secId);
        viewedSet.add(cleaned);
        sess.lastSection = cleaned;
      }
    }
    if (batch.maxDepth !== undefined) {
      const d = Math.round(clamp(batch.maxDepth, 0, 100));
      if (d > (sess.maxDepth || 0)) sess.maxDepth = d;
    }
    if (batch.lastSection) {
      sess.lastSection = cleanSection(batch.lastSection);
    }
    if (batch.dwell && typeof batch.dwell === 'object') {
      sess.dwell = sess.dwell || {};
      for (const [secKey, addMs] of Object.entries(batch.dwell).slice(0, 32)) {
        const sec = cleanSection(secKey);
        const delta = Math.round(clamp(addMs, 0, 300000));
        if (delta > 0) {
          sess.dwell[sec] = Math.min(1800000, (Number(sess.dwell[sec]) || 0) + delta);
          viewedSet.add(sec);
        }
      }
    }
    if (Array.isArray(batch.clicks)) {
      sess.clicks = Array.isArray(sess.clicks) ? sess.clicks : [];
      for (const c of batch.clicks) {
        if (sess.clicks.length >= 200) break;
        if (!c || typeof c !== 'object') continue;
        const sec = cleanSection(c.sec || sess.lastSection);
        const yRel = Number(clamp(c.yDocPct ?? c.secYPct ?? c.y ?? 0.5, 0, 1).toFixed(4));
        sess.clicks.push({
          xPct: Number(clamp(c.xPct ?? c.x ?? 0.5, 0, 1).toFixed(4)),
          yDocPct: yRel,
          sec,
          secYPct: Number(clamp(c.secYPct ?? yRel, 0, 1).toFixed(4)),
          nestedIdx: Number.isInteger(c.ni) ? clamp(c.ni, -1, 100) : -1,
          t: Math.round(clamp(c.t ?? 0, 0, 86400000)),
        });
      }
    }
    if (Array.isArray(batch.scrollStops)) {
      sess.scrollStops = Array.isArray(sess.scrollStops) ? sess.scrollStops : [];
      for (const st of batch.scrollStops) {
        if (sess.scrollStops.length >= 100) break;
        if (!st || typeof st !== 'object') continue;
        const durMs = Math.round(clamp(st.durMs, 0, 300000));
        if (durMs < 1000) continue;
        const sec = cleanSection(st.sec || sess.lastSection);
        const yRel = Number(clamp(st.yDocPct ?? st.secYPct ?? 0.5, 0, 1).toFixed(4));
        sess.scrollStops.push({
          xPct: Number(clamp(st.xPct ?? 0.5, 0, 1).toFixed(4)),
          yDocPct: yRel,
          sec,
          secYPct: Number(clamp(st.secYPct ?? yRel, 0, 1).toFixed(4)),
          nestedIdx: Number.isInteger(st.ni) ? clamp(st.ni, -1, 100) : -1,
          depth: Math.round(clamp(st.depth ?? sess.maxDepth ?? 0, 0, 100)),
          durMs,
          t: Math.round(clamp(st.t ?? 0, 0, 86400000)),
        });
      }
    }
    if (batch.cursorVar !== undefined) {
      const cv = clamp(batch.cursorVar, 0, 1000);
      if (cv > 0) sess.cursorVar = Number(cv.toFixed(5));
    }
    if (Array.isArray(batch.replay) && batch.replay.length > 0) {
      const cleanFrames = [];
      for (const f of batch.replay.slice(0, 180)) {
        if (!Array.isArray(f) || f.length < 3) continue;
        const type = Number(f[0]);
        const dt = Math.round(clamp(f[1], 0, 600000));
        if (type === 0) {
          cleanFrames.push([0, dt, Math.round(clamp(f[2], -1000, 1000)), Math.round(clamp(f[3], -1000, 1000))]);
        } else if (type === 1) {
          cleanFrames.push([
            1,
            dt,
            Math.round(clamp(f[2], 0, 1000)),
            Math.round(clamp(f[3], 0, 1000)),
            cleanSection(String(f[4] || sess.lastSection)),
          ]);
        } else if (type === 2) {
          cleanFrames.push([
            2,
            dt,
            Math.round(clamp(f[2], 0, 32)),
            Math.round(clamp(f[3], -1, 100)),
            Math.round(clamp(f[4] ?? 0, 0, 15)),
          ]);
        }
      }
      if (cleanFrames.length > 0) {
        const rKey = `replay:${sid}`;
        await redis.rpush(rKey, JSON.stringify(cleanFrames));
        await redis.ltrim(rKey, -300, -1);
        await redis.expire(rKey, 1209600);
      }
    }
  }

  sess.viewedSections = [...viewedSet];
  sess.engagementScore = computeEngagementScore(sess);

  await redis.set(sessKey, JSON.stringify(sess), { ex: 2592000 });

  if (isNewSession) {
    await redis.lpush('visits', sid);
    await redis.ltrim('visits', 0, 9999);
  }

  await redis.zadd('live:z', { score: now, member: sid });
  await redis.zremrangebyscore('live:z', 0, now - 120000);

  if (isNewSession && hasOpen) {
    await sendTelegramOpen(sess, isPreview);
  }
}

export async function POST(req) {
  try {
    const rawBody = await req.text();
    if (!rawBody || rawBody.length > 131072) return empty204();

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return empty204();
    }
    if (!payload || typeof payload !== 'object') return empty204();

    const sid = String(payload.sid || '');
    const fp = String(payload.fp || '');
    if (!VALID_ID_RE.test(sid) || !VALID_ID_RE.test(fp)) return empty204();

    const hostCheck = checkAllowedHost(req, payload.h || '');
    if (!hostCheck.allowed) return empty204();

    const cookies = parseCookies(req);
    const serverInternal = cookies.internal === '1' || verifyAdminCookie(req);
    const reqUa = getHeader(req, 'user-agent');
    const ipHash = hashIp(extractIp(req));
    const geo = extractGeo(req);

    runWaitUntil(
      processTelemetry({
        payload,
        reqUa,
        ipHash,
        geo,
        serverInternal,
        isPreview: hostCheck.isPreview,
        hostname: hostCheck.hostname,
      })
    );

    return empty204();
  } catch {
    return empty204();
  }
}

export async function GET() {
  return empty204();
}

export async function OPTIONS() {
  return empty204();
}
