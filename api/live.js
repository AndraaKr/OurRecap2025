import {
  ADMIN_NO_STORE_HEADERS,
  getRedis,
  notFoundResponse,
  placeLabel,
  verifyAdminCookie,
} from './_utils.js';

const ACTIVE_WINDOW_MS = 60000;
const STALE_AWAY_MS = 25000;
const OFFLINE_AWAY_MS = 300000;
const RETENTION_LIVE_Z_MS = 600000;

function parseEntry(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return null;
}

async function fetchLiveBuckets(redis, hideInternal, hideBot) {
  if (!redis) return { online: [], offline: [] };
  const now = Date.now();
  await redis.zremrangebyscore('live:z', 0, now - RETENTION_LIVE_Z_MS);
  const rawSids = await redis.zrange('live:z', now - RETENTION_LIVE_Z_MS, now + 60000, {
    byScore: true,
  });
  const sids = (Array.isArray(rawSids) ? rawSids : [])
    .map((x) => String(x || ''))
    .filter((x) => /^[a-zA-Z0-9_-]{8,64}$/.test(x));

  if (!sids.length) return { online: [], offline: [] };

  const vals = await redis.mget(sids.map((id) => `sess:${id}`));
  const online = [];
  const offline = [];

  if (Array.isArray(vals)) {
    for (const v of vals) {
      const s = parseEntry(v);
      if (!s || !s.sid) continue;
      if (hideInternal && s.isInternal) continue;
      if (hideBot && s.isBot) continue;

      const lastSeenAt = Number(s.lastSeenAt) || 0;
      const ageMs = now - lastSeenAt;
      if (ageMs < 0) continue;

      const isAway = Boolean(s.away);
      const awayStart = Number(s.awayStart) || (isAway ? lastSeenAt : 0);

      const entry = {
        sid: s.sid,
        visitNum: s.visitNum || 1,
        section: s.lastSection || '',
        lastSection: s.lastSection || '',
        city:
          s.placeLabel ||
          placeLabel(s.place || { city: s.city, region: s.region, country: s.country }),
        isp: s.isp || '',
        deviceType: s.deviceType || 'mobile',
        deviceModel: s.deviceModel || 'Device',
        lastSeenAt,
        ageSec: Math.max(0, Math.round(ageMs / 1000)),
        engagementScore: s.engagementScore || 0,
        away: isAway,
        awayStart,
        stale: isAway && ageMs > STALE_AWAY_MS,
        alive: Boolean(s.alive),
        secret: s.secret || null,
      };

      if (isAway) {
        if (ageMs < OFFLINE_AWAY_MS) {
          online.push(entry);
        } else {
          offline.push({ ...entry, stale: true, offline: true });
        }
      } else if (ageMs < ACTIVE_WINDOW_MS) {
        online.push(entry);
      }
    }
  }

  online.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
  offline.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
  return { online, offline };
}

export async function GET(req) {
  if (!verifyAdminCookie(req)) {
    return notFoundResponse();
  }

  const url = new URL(req.url, 'https://localhost');
  const hideInternal = url.searchParams.get('hideInternal') !== '0';
  const hideBot = url.searchParams.get('hideBot') !== '0';
  const isQuickTest = url.searchParams.get('once') === '1';
  const redis = getRedis();
  const encoder = new TextEncoder();

  let intervalId = null;
  let closeTimerId = null;
  let closed = false;

  const cleanup = () => {
    closed = true;
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    if (closeTimerId) {
      clearTimeout(closeTimerId);
      closeTimerId = null;
    }
  };

  const stream = new ReadableStream({
    async start(controller) {
      const enqueueSafe = (chunkStr) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunkStr));
        } catch {
          cleanup();
        }
      };

      enqueueSafe('retry: 2000\n\n');

      const emit = async () => {
        if (closed) return;
        try {
          const { online, offline } = await fetchLiveBuckets(redis, hideInternal, hideBot);
          enqueueSafe(`data: ${JSON.stringify({ ts: Date.now(), online, offline })}\n\n`);
        } catch {
          enqueueSafe(`data: ${JSON.stringify({ ts: Date.now(), online: [], offline: [] })}\n\n`);
        }
      };

      await emit();

      if (isQuickTest) {
        cleanup();
        try {
          controller.close();
        } catch {}
        return;
      }

      intervalId = setInterval(emit, 3000);
      closeTimerId = setTimeout(() => {
        if (closed) return;
        cleanup();
        try {
          controller.close();
        } catch {}
      }, 48000);

      if (req.signal) {
        req.signal.addEventListener(
          'abort',
          () => {
            if (closed) return;
            cleanup();
            try {
              controller.close();
            } catch {}
          },
          { once: true }
        );
      }
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...ADMIN_NO_STORE_HEADERS,
    },
  });
}
