import {
  ADMIN_NO_STORE_HEADERS,
  SLIDE_ORDER,
  getRedis,
  notFoundResponse,
  placeLabel,
  verifyAdminCookie,
} from './_utils.js';

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...ADMIN_NO_STORE_HEADERS,
    },
  });
}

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

async function batchGetSessions(redis, sids) {
  if (!sids.length) return [];
  const results = [];
  for (let i = 0; i < sids.length; i += 100) {
    const chunk = sids.slice(i, i + 100).map((id) => `sess:${id}`);
    const vals = await redis.mget(chunk);
    if (Array.isArray(vals)) {
      for (const v of vals) {
        const parsed = parseEntry(v);
        if (parsed && parsed.sid) results.push(parsed);
      }
    }
  }
  return results;
}

async function resolveWeatherMap(redis, sessions) {
  const coordMap = new Map();
  for (const s of sessions) {
    if (Number.isFinite(s.lat) && Number.isFinite(s.lon)) {
      const key = `${Number(s.lat).toFixed(2)},${Number(s.lon).toFixed(2)}`;
      if (!coordMap.has(key)) {
        coordMap.set(key, { lat: Number(s.lat).toFixed(2), lon: Number(s.lon).toFixed(2) });
      }
    }
  }

  const keys = [...coordMap.keys()];
  const out = {};
  if (!keys.length) return out;

  const redisKeys = keys.map((k) => `wx:${k}`);
  const cachedVals = await redis.mget(redisKeys);
  const missing = [];

  keys.forEach((coordKey, idx) => {
    const parsed = parseEntry(cachedVals?.[idx]);
    if (parsed && typeof parsed.temp === 'number') {
      out[coordKey] = parsed;
    } else {
      missing.push(coordKey);
    }
  });

  const toFetch = missing.slice(0, 6);
  await Promise.all(
    toFetch.map(async (coordKey) => {
      const { lat, lon } = coordMap.get(coordKey);
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2500);
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`,
          { signal: ctrl.signal }
        );
        clearTimeout(timer);
        if (!res.ok) return;
        const data = await res.json();
        const cw = data?.current_weather;
        if (cw && typeof cw.temperature === 'number') {
          const wx = {
            temp: Math.round(cw.temperature * 10) / 10,
            code: Number(cw.weathercode) || 0,
            isDay: cw.is_day === 1,
          };
          out[coordKey] = wx;
          await redis.set(`wx:${coordKey}`, JSON.stringify(wx), { ex: 1800 });
        }
      } catch {
        // Best-effort weather lookup
      }
    })
  );

  return out;
}

function getRangeCutoff(range) {
  const now = Date.now();
  if (range === '24h') return now - 24 * 3600 * 1000;
  if (range === '7d') return now - 7 * 24 * 3600 * 1000;
  if (range === '30d') return now - 30 * 24 * 3600 * 1000;
  return 0;
}

export async function GET(req) {
  try {
    if (!verifyAdminCookie(req)) {
      return notFoundResponse();
    }

    const url = new URL(req.url, 'https://localhost');
    const action = url.searchParams.get('action') || 'overview';
    const hideInternal = url.searchParams.get('hideInternal') !== '0';
    const hideBot = url.searchParams.get('hideBot') !== '0';

    const redis = getRedis();
    if (!redis) {
      return jsonResponse({
        configured: false,
        slidesOrder: SLIDE_ORDER,
        kpis: {
          totalOpens: 0,
          uniqueVisitors: 0,
          avgDepth: 0,
          avgEngagement: 0,
          topSection: { id: '-', views: 0, pct: 0 },
        },
        dwellBySlide: SLIDE_ORDER.map((id) => ({
          id,
          views: 0,
          totalDwellMs: 0,
          avgDwellSec: 0,
        })),
        mapPoints: [],
        heatmap: { clicks: [], scrollStops: [], awayTicks: [] },
        visits: [],
      });
    }

    if (action === 'replay') {
      const sid = String(url.searchParams.get('sid') || '');
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
        return notFoundResponse();
      }
      const sess = parseEntry(await redis.get(`sess:${sid}`));
      if (!sess) return notFoundResponse();
      if ((hideInternal && sess.isInternal) || (hideBot && sess.isBot)) {
        return notFoundResponse();
      }

      const rawChunks = await redis.lrange(`replay:${sid}`, 0, -1);
      const frames = [];
      if (Array.isArray(rawChunks)) {
        for (const chunk of rawChunks) {
          const arr = Array.isArray(chunk) ? chunk : parseEntry(chunk);
          if (Array.isArray(arr)) {
            for (const f of arr) {
              if (Array.isArray(f)) frames.push(f);
            }
          }
        }
      }

      const fallbackPlace = sess.place || {
        suburb: '',
        district: '',
        city: sess.city || '',
        region: sess.region || '',
        country: sess.country || '',
      };

      return jsonResponse({
        session: {
          sid: sess.sid,
          visitNum: sess.visitNum || 1,
          openedAt: sess.openedAt,
          lastSeenAt: sess.lastSeenAt,
          localTimeStr: sess.localTimeStr,
          city: sess.city,
          country: sess.country,
          place: fallbackPlace,
          placeLabel: sess.placeLabel || placeLabel(fallbackPlace),
          isp: sess.isp || '',
          geoSource: sess.geoSource || 'ip',
          deviceType: sess.deviceType,
          deviceModel: sess.deviceModel,
          screen: sess.screen,
          vw: sess.vw || 390,
          vh: sess.vh || 844,
          dpr: sess.dpr || 1,
          theme: sess.theme || 'dark',
          maxDepth: sess.maxDepth || 0,
          engagementScore: sess.engagementScore || 0,
          lastSection: sess.lastSection || 'scene-cover',
          dwell: sess.dwell || {},
          away: Boolean(sess.away),
          awayStart: Number(sess.awayStart) || 0,
          awayMs: Number(sess.awayMs) || 0,
          awayTicks: Array.isArray(sess.awayTicks) ? sess.awayTicks : [],
          awaySegments: Array.isArray(sess.awaySegments) ? sess.awaySegments : [],
          alive: Boolean(sess.alive),
          secret: sess.secret || null,
        },
        frames,
      });
    }

    const cutoff = getRangeCutoff(url.searchParams.get('range') || '7d');
    const rawVisitIds = await redis.lrange('visits', 0, 499);
    const uniqueSids = [
      ...new Set(
        (Array.isArray(rawVisitIds) ? rawVisitIds : [])
          .map((x) => String(x || ''))
          .filter((x) => /^[a-zA-Z0-9_-]{8,64}$/.test(x))
      ),
    ];

    const allSessions = await batchGetSessions(redis, uniqueSids);
    const filtered = allSessions
      .filter((s) => {
        if (cutoff > 0 && (Number(s.openedAt) || 0) < cutoff) return false;
        if (hideInternal && s.isInternal) return false;
        if (hideBot && s.isBot) return false;
        return true;
      })
      .sort((a, b) => (b.openedAt || 0) - (a.openedAt || 0));

    const totalOpens = filtered.length;
    const uniqueVisitors = new Set(filtered.map((s) => s.fp).filter(Boolean)).size;
    const avgDepth = totalOpens
      ? Math.round(filtered.reduce((acc, s) => acc + (Number(s.maxDepth) || 0), 0) / totalOpens)
      : 0;
    const avgEngagement = totalOpens
      ? Math.round(
          filtered.reduce((acc, s) => acc + (Number(s.engagementScore) || 0), 0) / totalOpens
        )
      : 0;

    const slideStatsMap = new Map(
      SLIDE_ORDER.map((id) => [id, { id, views: 0, dwellSessions: 0, totalDwellMs: 0 }])
    );

    const mapGroups = new Map();
    const clicks = [];
    const scrollStops = [];
    const awayTicks = [];

    for (const s of filtered) {
      const viewed = new Set(Array.isArray(s.viewedSections) ? s.viewedSections : []);
      for (const secId of Object.keys(s.dwell || {})) {
        if ((Number(s.dwell[secId]) || 0) > 0) viewed.add(secId);
      }

      for (const secId of viewed) {
        if (!slideStatsMap.has(secId)) {
          slideStatsMap.set(secId, { id: secId, views: 0, dwellSessions: 0, totalDwellMs: 0 });
        }
        slideStatsMap.get(secId).views += 1;
      }

      for (const [secId, msVal] of Object.entries(s.dwell || {})) {
        const ms = Number(msVal) || 0;
        if (ms <= 0) continue;
        if (!slideStatsMap.has(secId)) {
          slideStatsMap.set(secId, { id: secId, views: 0, dwellSessions: 0, totalDwellMs: 0 });
        }
        const st = slideStatsMap.get(secId);
        st.dwellSessions += 1;
        st.totalDwellMs += ms;
      }

      if (Number.isFinite(s.lat) && Number.isFinite(s.lon)) {
        const mKey = `${Number(s.lat).toFixed(2)},${Number(s.lon).toFixed(2)}`;
        const resolvedName =
          s.placeLabel ||
          placeLabel(s.place || { city: s.city, region: s.region, country: s.country });
        const cur = mapGroups.get(mKey) || {
          lat: Number(s.lat),
          lon: Number(s.lon),
          city: resolvedName,
          country: s.country || '',
          count: 0,
          lastSeenAt: 0,
        };
        cur.count += 1;
        if ((s.lastSeenAt || s.openedAt || 0) > cur.lastSeenAt) {
          cur.lastSeenAt = s.lastSeenAt || s.openedAt || 0;
        }
        mapGroups.set(mKey, cur);
      }

      if (Array.isArray(s.clicks)) {
        for (const c of s.clicks) {
          if (clicks.length >= 2500) break;
          clicks.push({
            xPct: c.xPct,
            yDocPct: c.yDocPct,
            sec: c.sec,
            secYPct: c.secYPct ?? c.yDocPct,
            nestedIdx: c.nestedIdx ?? -1,
            sel: c.sel || '',
            elRx: c.elRx,
            elRy: c.elRy,
            deviceType: s.deviceType || 'mobile',
          });
        }
      }

      if (Array.isArray(s.scrollStops)) {
        for (const st of s.scrollStops) {
          if (scrollStops.length >= 1500) break;
          scrollStops.push({
            xPct: st.xPct ?? 0.5,
            yDocPct: st.yDocPct,
            sec: st.sec,
            secYPct: st.secYPct ?? st.yDocPct,
            nestedIdx: st.nestedIdx ?? -1,
            durMs: st.durMs || 1000,
            depth: st.depth || 0,
            deviceType: s.deviceType || 'mobile',
          });
        }
      }

      if (Array.isArray(s.awayTicks)) {
        for (const at of s.awayTicks) {
          if (awayTicks.length >= 3000) break;
          if (!at || typeof at !== 'object') continue;
          awayTicks.push({
            x: Number(at.x) || 0.5,
            y: Number(at.y) || 0.5,
            sec: at.sec || s.lastSection || 'scene-cover',
            t: Number(at.t) || 0,
          });
        }
      }
    }

    const dwellBySlide = [...slideStatsMap.values()].map((st) => ({
      id: st.id,
      views: st.views,
      totalDwellMs: st.totalDwellMs,
      avgDwellSec: st.dwellSessions ? Number((st.totalDwellMs / st.dwellSessions / 1000).toFixed(1)) : 0,
    }));

    let topSlide = { id: '-', views: 0, totalDwellMs: 0 };
    for (const st of dwellBySlide) {
      if (
        st.views > topSlide.views ||
        (st.views === topSlide.views && st.totalDwellMs > topSlide.totalDwellMs)
      ) {
        topSlide = st;
      }
    }

    const recentSessions = filtered.slice(0, 80);
    const weatherMap = await resolveWeatherMap(redis, recentSessions);

    const visits = recentSessions.map((s) => {
      let weather = null;
      if (Number.isFinite(s.lat) && Number.isFinite(s.lon)) {
        const wKey = `${Number(s.lat).toFixed(2)},${Number(s.lon).toFixed(2)}`;
        weather = weatherMap[wKey] || null;
      }
      const totalDwellSec = Math.round(
        Object.values(s.dwell || {}).reduce((acc, v) => acc + (Number(v) || 0), 0) / 1000
      );
      const fallbackPlace = s.place || {
        suburb: '',
        district: '',
        city: s.city || '',
        region: s.region || '',
        country: s.country || '',
      };
      return {
        sid: s.sid,
        fpShort: String(s.fp || '').slice(0, 8),
        visitNum: s.visitNum || 1,
        isInternal: Boolean(s.isInternal),
        isBot: Boolean(s.isBot),
        openedAt: s.openedAt,
        lastSeenAt: s.lastSeenAt,
        localTimeStr: s.localTimeStr,
        tz: s.tz,
        city: s.city || '',
        region: s.region || '',
        country: s.country || '',
        lat: s.lat,
        lon: s.lon,
        place: fallbackPlace,
        placeLabel: s.placeLabel || placeLabel(fallbackPlace),
        isp: s.isp || '',
        geoSource: s.geoSource || 'ip',
        weather,
        deviceType: s.deviceType || 'mobile',
        deviceModel: s.deviceModel || 'Device',
        screen: s.screen || '',
        vw: s.vw || 0,
        vh: s.vh || 0,
        dpr: s.dpr || 1,
        theme: s.theme || 'dark',
        maxDepth: s.maxDepth || 0,
        lastSection: s.lastSection || 'scene-cover',
        viewedCount: Array.isArray(s.viewedSections) ? s.viewedSections.length : 0,
        totalDwellSec,
        engagementScore: s.engagementScore || 0,
        clicksCount: Array.isArray(s.clicks) ? s.clicks.length : 0,
        away: Boolean(s.away),
        awayStart: Number(s.awayStart) || 0,
        awayMs: Number(s.awayMs) || 0,
        awaySegments: Array.isArray(s.awaySegments) ? s.awaySegments : [],
        awayTicks: Array.isArray(s.awayTicks) ? s.awayTicks : [],
        alive: Boolean(s.alive),
        secret: s.secret || null,
      };
    });

    return jsonResponse({
      configured: true,
      slidesOrder: SLIDE_ORDER,
      kpis: {
        totalOpens,
        uniqueVisitors,
        avgDepth,
        avgEngagement,
        topSection: {
          id: topSlide.views > 0 ? topSlide.id : '-',
          views: topSlide.views,
          pct: totalOpens && topSlide.views > 0 ? Math.round((topSlide.views / totalOpens) * 100) : 0,
        },
      },
      dwellBySlide,
      mapPoints: [...mapGroups.values()],
      heatmap: { clicks, scrollStops, awayTicks },
      visits,
    });
  } catch {
    return notFoundResponse();
  }
}

async function deleteKeysChunked(redis, keys) {
  const unique = [...new Set(keys.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    if (chunk.length) {
      await redis.del(...chunk);
    }
  }
  return unique.length;
}

export async function DELETE(req) {
  try {
    if (!verifyAdminCookie(req)) {
      return notFoundResponse();
    }

    const redis = getRedis();
    if (!redis) {
      return jsonResponse({ ok: true, deleted: 0 });
    }

    const url = new URL(req.url, 'https://localhost');
    const mode = url.searchParams.get('mode') || 'session';

    if (mode === 'all') {
      const visitIds = await redis.lrange('visits', 0, -1);
      const liveIds = await redis.zrange('live:z', 0, -1);
      const allSids = [
        ...new Set(
          [...(Array.isArray(visitIds) ? visitIds : []), ...(Array.isArray(liveIds) ? liveIds : [])]
            .map((x) => String(x || ''))
            .filter((x) => /^[a-zA-Z0-9_-]{8,64}$/.test(x))
        ),
      ];

      const sessions = await batchGetSessions(redis, allSids);
      const keysToDelete = ['visits', 'live:z'];
      for (const sid of allSids) {
        keysToDelete.push(`sess:${sid}`, `replay:${sid}`);
      }
      for (const s of sessions) {
        if (s.fp) {
          keysToDelete.push(`fp:cnt:${s.fp}`, `rl:tg:${s.fp}`);
        }
      }

      await deleteKeysChunked(redis, keysToDelete);
      return jsonResponse({ ok: true, mode: 'all', deletedSessions: allSids.length });
    }

    const sid = String(url.searchParams.get('sid') || '');
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sid)) {
      return notFoundResponse();
    }

    await Promise.all([
      redis.lrem('visits', 0, sid),
      redis.zrem('live:z', sid),
      redis.del(`sess:${sid}`, `replay:${sid}`),
    ]);

    return jsonResponse({ ok: true, mode: 'session', sid });
  } catch {
    return notFoundResponse();
  }
}
