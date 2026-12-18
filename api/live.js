import {
  ADMIN_NO_STORE_HEADERS,
  getRedis,
  notFoundResponse,
  placeLabel,
  verifyAdminCookie,
} from './_utils.js';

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

async function fetchActiveVisitors(redis, hideInternal, hideBot) {
  if (!redis) return [];
  const now = Date.now();
  await redis.zremrangebyscore('live:z', 0, now - 120000);
  const rawSids = await redis.zrange('live:z', now - 60000, now + 60000, { byScore: true });
  const sids = (Array.isArray(rawSids) ? rawSids : [])
    .map((x) => String(x || ''))
    .filter((x) => /^[a-zA-Z0-9_-]{8,64}$/.test(x));

  if (!sids.length) return [];

  const vals = await redis.mget(sids.map((id) => `sess:${id}`));
  const online = [];

  if (Array.isArray(vals)) {
    for (const v of vals) {
      const s = parseEntry(v);
      if (!s || !s.sid) continue;
      const ageMs = now - (Number(s.lastSeenAt) || 0);
      if (ageMs < 0 || ageMs >= 60000) continue;
      if (hideInternal && s.isInternal) continue;
      if (hideBot && s.isBot) continue;
      online.push({
        sid: s.sid,
        visitNum: s.visitNum || 1,
        section: s.lastSection || 'slide1',
        city:
          s.placeLabel ||
          placeLabel(s.place || { city: s.city, region: s.region, country: s.country }),
        isp: s.isp || '',
        deviceType: s.deviceType || 'mobile',
        deviceModel: s.deviceModel || 'Device',
        ageSec: Math.max(0, Math.round(ageMs / 1000)),
        engagementScore: s.engagementScore || 0,
        away: Boolean(s.away),
        alive: Boolean(s.alive),
      });
    }
  }

  online.sort((a, b) => a.ageSec - b.ageSec);
  return online;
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
          const online = await fetchActiveVisitors(redis, hideInternal, hideBot);
          enqueueSafe(`data: ${JSON.stringify({ ts: Date.now(), online })}\n\n`);
        } catch {
          enqueueSafe(`data: ${JSON.stringify({ ts: Date.now(), online: [] })}\n\n`);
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
