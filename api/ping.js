import {
  BOOK_SECTIONS,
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
  placeLabel,
  resolveIsp,
  resolvePlace,
  runWaitUntil,
  verifyAdminCookie,
} from './_utils.js';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const VALID_SLIDES = new Set([...SLIDE_ORDER, ...BOOK_SECTIONS]);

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
  return /^[a-zA-Z0-9_-]{1,40}$/.test(s) ? s : 'scene-cover';
}

function cleanSelector(val) {
  if (typeof val !== 'string') return '';
  return val.replace(/[^a-zA-Z0-9_#.:>()\-\s]/g, '').slice(0, 160).trim();
}

function sanitizeUiState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  if (raw.pg !== undefined) out.pg = raw.pg === 'book' ? 'book' : 'main';
  if (raw.sy !== undefined) out.sy = Math.round(clamp(raw.sy, 0, 10000));
  if (raw.sec !== undefined) out.sec = cleanSection(String(raw.sec || ''));
  if (raw.fi !== undefined) out.fi = Math.round(clamp(raw.fi, -1, 100));
  if (raw.mi !== undefined) out.mi = Math.round(clamp(raw.mi, 0, 32));
  if (raw.mp !== undefined) out.mp = Number(clamp(raw.mp, 0, 1).toFixed(4));
  if (raw.ni !== undefined) out.ni = Math.round(clamp(raw.ni, -1, 100));
  if (raw.np !== undefined) out.np = Number(clamp(raw.np, 0, 1).toFixed(4));
  if (raw.ld !== undefined) out.ld = Math.round(clamp(raw.ld, 0, 1));
  if (raw.ov !== undefined) out.ov = Math.round(clamp(raw.ov, 0, 2));
  if (raw.mc !== undefined) out.mc = Math.round(clamp(raw.mc, 0, 2));
  if (raw.pl !== undefined) out.pl = Math.round(clamp(raw.pl, 0, 1));
  if (raw.mt !== undefined) out.mt = cleanStr(String(raw.mt || ''), 20);
  if (raw.md !== undefined) out.md = Math.round(clamp(raw.md, 0, 1));
  if (raw.ms !== undefined) out.ms = Math.round(clamp(raw.ms, 0, 10000));
  if (raw.lt !== undefined) out.lt = Math.round(clamp(raw.lt, 0, 2));
  if (raw.ls !== undefined) out.ls = Math.round(clamp(raw.ls, 0, 10000));
  if (raw.fv !== undefined) out.fv = cleanStr(String(raw.fv || ''), 160);
  if (raw.iz !== undefined) out.iz = cleanStr(String(raw.iz || ''), 48);
  if (raw.vd !== undefined) out.vd = cleanStr(String(raw.vd || ''), 180);
  if (raw.bk !== undefined) out.bk = cleanStr(String(raw.bk || ''), 24);
  if (raw.bt !== undefined) out.bt = Math.round(clamp(raw.bt, 0, 1));
  if (raw.vw !== undefined) out.vw = Math.round(clamp(raw.vw, 0, 10000));
  if (raw.vh !== undefined) out.vh = Math.round(clamp(raw.vh, 0, 10000));
  return Object.keys(out).length > 0 ? out : null;
}

function buildTelegram(sess) {
  const map =
    sess.lat != null && sess.lon != null
      ? `https://www.openstreetmap.org/?mlat=${sess.lat}&mlon=${sess.lon}#map=16/${sess.lat}/${sess.lon}`
      : null;
  void map;
  return [
    sess.visitNum > 1
      ? `🔁 Kembali lagi — kunjungan ke-${sess.visitNum}`
      : '🟢 Pertama kali masuk',
    '',
    `📍 ${sess.placeLabel || 'Lokasi tidak diketahui'}`,
    sess.isp ? `📡 ${sess.isp}` : null,
    `🕒 ${sess.localTimeStr} (${sess.tz})`,
    `📱 ${sess.deviceModel} · ${sess.screen || '-'} · DPR ${sess.dpr} · ${sess.theme}`,
    `↩️ ${sess.ref ? sess.ref.slice(0, 80) : 'langsung / tanpa referrer'}`,
    `🎬 Mulai di slide: ${sess.firstSection || '-'}`,
    '',
    `🆔 ${sess.sid.slice(0, 8)}`,
  ]
    .filter((line) => line !== null)
    .join('\n');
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

  const prefix = isPreview ? '[PREVIEW] ' : '';
  const text = `${prefix}${buildTelegram(sess)}`;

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
      inline_keyboard: [
        [
          { text: '📊 Panel', url: panelUrl },
          { text: '🟢 Live', url: `${panelUrl}#live` },
        ],
      ],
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

async function sendTelegramSecretEvent(sess, evName, isPreview) {
  const token = process.env.TG_TOKEN;
  const chatId = process.env.TG_CHAT;
  if (!token || !chatId || sess.isInternal || sess.isBot) return;

  const redis = getRedis();
  if (redis) {
    const dedup = await redis.set(`rl:tg:ev:${sess.sid}:${evName}`, '1', { ex: 3600, nx: true });
    if (!dedup) return;
  }

  let headline = '';
  if (evName === 'secret-letter-flipped') {
    headline = '💌 Pengunjung membalik surat ke sisi belakang!';
  } else if (evName === 'secret-book-opened') {
    headline = '📖 Pengunjung membuka BUKU RAHASIA!';
  } else if (evName === 'book_finished') {
    headline = '✨ Pengunjung selesai membaca seluruh 7 bab buku rahasia!';
  } else {
    return;
  }

  const prefix = isPreview ? '[PREVIEW] ' : '';
  const text = [
    `${prefix}${headline}`,
    '',
    `📍 ${sess.placeLabel || 'Lokasi tidak diketahui'}`,
    `📱 ${sess.deviceModel} · kunjungan ke-${sess.visitNum || 1}`,
    `🆔 ${sess.sid.slice(0, 8)}`,
  ].join('\n');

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
      inline_keyboard: [
        [
          { text: '📊 Panel', url: panelUrl },
          { text: '🟢 Live', url: `${panelUrl}#live` },
        ],
      ],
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
    // Silent failure
  }
}

async function processTelemetry({
  payload,
  reqUa,
  rawIp,
  ipHash,
  geo,
  serverInternal,
  isPreview,
  hostname,
}) {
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
  const batch = payload.batch && typeof payload.batch === 'object' ? payload.batch : null;
  const isAwayOnly =
    events.length > 0 &&
    events.every((e) => e.event === 'awayStart' || e.event === 'awayTick' || e.event === 'awayEnd') &&
    !batch;
  const isLeaveOnly =
    events.length > 0 &&
    events.every((e) => e.event === 'leave' || e.event === 'awayEnd') &&
    events.some((e) => e.event === 'leave') &&
    !batch;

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
  const firstSection = existing?.firstSection || cleanSection(payload.section || 'scene-cover');
  const fallbackLabel = placeLabel({
    city: geo.city,
    region: geo.region,
    country: geo.country,
  });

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
        place: {
          suburb: '',
          district: '',
          city: geo.city || '',
          region: geo.region || '',
          country: geo.country || '',
        },
        placeLabel: fallbackLabel,
        isp: '',
        geoSource: 'ip',
        firstSection,
        maxDepth: 0,
        lastSection: firstSection,
        viewedSections: [],
        dwell: {},
        clicks: [],
        scrollStops: [],
        cursorVar: 0,
        engagementScore: 0,
        away: false,
        awayStart: 0,
        awayTicks: [],
        awaySegments: [],
        awayMs: 0,
        alive: false,
        secret: {
          letterFlipped: false,
          letterFlippedAt: 0,
          bookOpened: false,
          bookOpenedAt: 0,
          bookPageOpened: false,
          bookPageOpenedAt: 0,
          bookChapters: [],
          bookFinished: false,
          bookFinishedAt: 0,
        },
      };

  sess.isInternal = isInternal;
  sess.isBot = isBot;
  sess.lastSeenAt = now;
  if (!sess.firstSection) sess.firstSection = firstSection;
  if (payload.alive !== undefined) sess.alive = Boolean(payload.alive);
  if (payload.vw) sess.vw = clamp(payload.vw, 0, 10000);
  if (payload.vh) sess.vh = clamp(payload.vh, 0, 10000);
  if (payload.docH) sess.docH = clamp(payload.docH, 0, 100000);
  if (payload.screen) sess.screen = cleanStr(payload.screen, 24);
  if (payload.dpr) sess.dpr = clamp(payload.dpr, 0.5, 6);
  if (payload.theme) sess.theme = payload.theme === 'light' ? 'light' : 'dark';
  if (payload.section && !isAwayOnly) sess.lastSection = cleanSection(payload.section);
  if (!sess.city && geo.city) sess.city = geo.city;
  if (!sess.region && geo.region) sess.region = geo.region;
  if (!sess.country && geo.country) sess.country = geo.country;
  if (sess.lat === null && geo.lat !== null) {
    sess.lat = geo.lat;
    sess.lon = geo.lon;
  }
  if (!Array.isArray(sess.awayTicks)) sess.awayTicks = [];
  if (!Array.isArray(sess.awaySegments)) sess.awaySegments = [];
  if (typeof sess.awayMs !== 'number') sess.awayMs = Number(sess.awayMs) || 0;
  if (typeof sess.away !== 'boolean') sess.away = Boolean(sess.away);
  if (!sess.secret || typeof sess.secret !== 'object') {
    sess.secret = {
      letterFlipped: false,
      letterFlippedAt: 0,
      bookOpened: false,
      bookOpenedAt: 0,
      bookPageOpened: false,
      bookPageOpenedAt: 0,
      bookChapters: [],
      bookFinished: false,
      bookFinishedAt: 0,
    };
  }
  if (!Array.isArray(sess.secret.bookChapters)) sess.secret.bookChapters = [];

  const secretAlertsToSend = [];
  const viewedSet = new Set(Array.isArray(sess.viewedSections) ? sess.viewedSections : []);
  if (!isAwayOnly && sess.lastSection) viewedSet.add(sess.lastSection);

  for (const ev of events) {
    if (ev.event === 'secret-letter-flipped') {
      if (!sess.secret.letterFlipped) secretAlertsToSend.push('secret-letter-flipped');
      sess.secret.letterFlipped = true;
      if (!sess.secret.letterFlippedAt) sess.secret.letterFlippedAt = now;
      sess.lastSection = 'scene-letter';
      continue;
    }

    if (ev.event === 'secret-book-opened') {
      if (!sess.secret.bookOpened) secretAlertsToSend.push('secret-book-opened');
      sess.secret.bookOpened = true;
      if (!sess.secret.bookOpenedAt) sess.secret.bookOpenedAt = now;
      continue;
    }

    if (ev.event === 'book_opened') {
      sess.secret.bookPageOpened = true;
      if (!sess.secret.bookPageOpenedAt) sess.secret.bookPageOpenedAt = now;
      sess.lastSection = 'book-cover';
      viewedSet.add('book-cover');
      continue;
    }

    if (ev.event === 'book_chapter_viewed') {
      const chNum = Math.round(clamp(ev.chapter ?? ev.ch ?? 1, 1, 7));
      sess.secret.bookPageOpened = true;
      if (!sess.secret.bookChapters.includes(chNum)) {
        sess.secret.bookChapters.push(chNum);
        sess.secret.bookChapters.sort((a, b) => a - b);
      }
      const bSec = `book-ch-${chNum}`;
      sess.lastSection = bSec;
      viewedSet.add(bSec);
      continue;
    }

    if (ev.event === 'book_finished') {
      if (!sess.secret.bookFinished) secretAlertsToSend.push('book_finished');
      sess.secret.bookFinished = true;
      if (!sess.secret.bookFinishedAt) sess.secret.bookFinishedAt = now;
      sess.lastSection = 'book-closing';
      viewedSet.add('book-closing');
      continue;
    }

    if (ev.event === 'leave') {
      sess.away = false;
      sess.awayStart = 0;
      sess.closed = true;
      sess.closedAt = now;
      continue;
    }

    if (ev.event === 'awayStart') {
      sess.closed = false;
      sess.away = true;
      sess.awayStart = now;
      if (ev.section) sess.lastSection = cleanSection(ev.section);
      continue;
    }

    if (ev.event === 'awayTick') {
      sess.closed = false;
      sess.away = true;
      if (sess.awayTicks.length < 600) {
        sess.awayTicks.push({
          x: Number(clamp(ev.x ?? 0.5, 0, 1).toFixed(4)),
          y: Number(clamp(ev.y ?? 0.5, 0, 1).toFixed(4)),
          sec: cleanSection(ev.section || sess.lastSection),
          t: Math.round(clamp(ev.t ?? now - sess.openedAt, 0, 86400000)),
        });
      }
      continue;
    }

    if (ev.event === 'awayEnd') {
      sess.away = false;
      const fallbackDur = sess.awayStart ? Math.max(0, now - sess.awayStart) : 0;
      const dur = Math.round(clamp(ev.ms ?? fallbackDur, 0, 1800000));
      sess.awayMs = (Number(sess.awayMs) || 0) + dur;
      if (dur > 0 && sess.awaySegments.length < 50) {
        sess.awaySegments.push({
          start: sess.awayStart || Math.max(sess.openedAt, now - dur),
          end: now,
          ms: dur,
        });
      }
      sess.awayStart = 0;
      continue;
    }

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
        const clickEntry = {
          xPct: Number(clamp(c.xPct ?? c.x ?? 0.5, 0, 1).toFixed(4)),
          yDocPct: yRel,
          sec,
          secYPct: Number(clamp(c.secYPct ?? yRel, 0, 1).toFixed(4)),
          nestedIdx: Number.isInteger(c.ni) ? clamp(c.ni, -1, 100) : -1,
          t: Math.round(clamp(c.t ?? 0, 0, 86400000)),
        };
        const sel = cleanSelector(c.sel);
        if (sel) {
          clickEntry.sel = sel;
          clickEntry.elRx = Number(clamp(c.elRx ?? 0.5, 0, 1).toFixed(4));
          clickEntry.elRy = Number(clamp(c.elRy ?? 0.5, 0, 1).toFixed(4));
        }
        sess.clicks.push(clickEntry);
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
      for (const f of batch.replay.slice(0, 700)) {
        if (!Array.isArray(f) || f.length < 3) continue;
        const type = Number(f[0]);
        const dt = Math.round(clamp(f[1], 0, 600000));
        if (type === 0) {
          cleanFrames.push([
            0,
            dt,
            Math.round(clamp(f[2], -1000, 1000)),
            Math.round(clamp(f[3], -1000, 1000)),
          ]);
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
        } else if (type === 3 && f.length >= 5) {
          const phase = Math.round(clamp(f[2], 0, 4));
          const x1 = Math.round(clamp(f[3], 0, 10000));
          const y1 = Math.round(clamp(f[4], 0, 10000));
          if (phase === 4 && f.length >= 7) {
            cleanFrames.push([
              3,
              dt,
              4,
              x1,
              y1,
              Math.round(clamp(f[5], 0, 10000)),
              Math.round(clamp(f[6], 0, 10000)),
            ]);
          } else {
            cleanFrames.push([3, dt, phase, x1, y1]);
          }
        } else if (type === 4 && f.length >= 5) {
          cleanFrames.push([
            4,
            dt,
            Math.round(clamp(f[2], 0, 10000)),
            Math.round(clamp(f[3], 0, 10000)),
            cleanSelector(f[4]),
            Math.round(clamp(f[5] ?? 5000, 0, 10000)),
            Math.round(clamp(f[6] ?? 5000, 0, 10000)),
            cleanSection(String(f[7] || sess.lastSection)),
          ]);
        } else if (type === 5) {
          const stObj = sanitizeUiState(f[2]);
          if (stObj) {
            cleanFrames.push([5, dt, stObj]);
          }
        } else if (type === 6 && f.length >= 5) {
          cleanFrames.push([
            6,
            dt,
            Math.round(clamp(f[2], 500, 10000)),
            Math.round(clamp(f[3], -50000, 100000)),
            Math.round(clamp(f[4], -50000, 100000)),
          ]);
        } else if (type === 13 && f.length >= 5) {
          const absT = Math.round(clamp(f[1], 0, 86400000));
          const phase = Math.round(clamp(f[2], 0, 4));
          const x1 = Math.round(clamp(f[3], 0, 10000));
          const y1 = Math.round(clamp(f[4], 0, 10000));
          if (phase === 4 && f.length >= 7) {
            cleanFrames.push([
              13,
              absT,
              4,
              x1,
              y1,
              Math.round(clamp(f[5], 0, 10000)),
              Math.round(clamp(f[6], 0, 10000)),
            ]);
          } else {
            cleanFrames.push([13, absT, phase, x1, y1]);
          }
        } else if (type === 14 && f.length >= 5) {
          const absT = Math.round(clamp(f[1], 0, 86400000));
          cleanFrames.push([
            14,
            absT,
            Math.round(clamp(f[2], 0, 10000)),
            Math.round(clamp(f[3], 0, 10000)),
            cleanSelector(f[4]),
            Math.round(clamp(f[5] ?? 5000, 0, 10000)),
            Math.round(clamp(f[6] ?? 5000, 0, 10000)),
            cleanSection(String(f[7] || sess.lastSection)),
          ]);
        } else if (type === 15) {
          const absT = Math.round(clamp(f[1], 0, 86400000));
          const stObj = sanitizeUiState(f[2]);
          if (stObj) {
            cleanFrames.push([15, absT, stObj]);
          }
        } else if (type === 16 && f.length >= 5) {
          const absT = Math.round(clamp(f[1], 0, 86400000));
          cleanFrames.push([
            16,
            absT,
            Math.round(clamp(f[2], 500, 10000)),
            Math.round(clamp(f[3], -50000, 100000)),
            Math.round(clamp(f[4], -50000, 100000)),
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

  // Enrich location + ISP ONLY on open, inside waitUntil
  if (isNewSession && hasOpen) {
    const [enrichedPlace, resolvedIsp] = await Promise.all([
      resolvePlace(redis, sess.lat, sess.lon),
      resolveIsp(redis, rawIp),
    ]);

    const hasResolvedPlace =
      enrichedPlace &&
      typeof enrichedPlace === 'object' &&
      Boolean(
        enrichedPlace.suburb ||
          enrichedPlace.district ||
          enrichedPlace.city ||
          enrichedPlace.region ||
          enrichedPlace.country
      );

    if (hasResolvedPlace) {
      sess.place = {
        suburb: enrichedPlace.suburb || '',
        district: enrichedPlace.district || '',
        city: enrichedPlace.city || sess.city || '',
        region: enrichedPlace.region || sess.region || '',
        country: enrichedPlace.country || sess.country || '',
      };
      sess.placeLabel = placeLabel(sess.place);
    } else {
      sess.place = {
        suburb: '',
        district: '',
        city: sess.city || '',
        region: sess.region || '',
        country: sess.country || '',
      };
      sess.placeLabel = placeLabel(sess.place);
    }

    sess.isp = resolvedIsp || '';
    sess.geoSource = 'ip';
  }

  if (!isLeaveOnly && (batch || events.some((e) => e.event !== 'leave' && e.event !== 'awayEnd'))) {
    sess.closed = false;
  }

  sess.viewedSections = [...viewedSet];
  sess.engagementScore = computeEngagementScore(sess);

  await redis.set(sessKey, JSON.stringify(sess), { ex: 2592000 });

  if (isNewSession && !isLeaveOnly) {
    await redis.lpush('visits', sid);
    await redis.ltrim('visits', 0, 9999);
  }

  if (isLeaveOnly) {
    await redis.zrem('live:z', sid);
  } else {
    await redis.zadd('live:z', { score: now, member: sid });
  }
  await redis.zremrangebyscore('live:z', 0, now - 600000);

  if (isNewSession && hasOpen) {
    await sendTelegramOpen(sess, isPreview);
  }
  for (const evName of secretAlertsToSend) {
    await sendTelegramSecretEvent(sess, evName, isPreview);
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
    const rawIp = extractIp(req);
    const ipHash = hashIp(rawIp);
    const geo = extractGeo(req);

    runWaitUntil(
      processTelemetry({
        payload,
        reqUa,
        rawIp,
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
