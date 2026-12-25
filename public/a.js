(function () {
  'use strict';
  try {
    var w = window;
    var d = document;
    var nav = navigator;
    var loc = location;

    var qParam = ['ad', 'min'].join('');
    var sp = new URLSearchParams(loc.search || '');
    if (sp.get(qParam) === '1') {
      if (w.self !== w.top) {
        w.__skipTrack = true;
        return;
      }
      try {
        localStorage.setItem('internal', '1');
      } catch (_) {}
      try {
        d.cookie = 'internal=1; path=/; max-age=31536000; SameSite=Lax';
      } catch (_) {}
      w.__skipTrack = true;
      try {
        sp.delete(qParam);
        var qs = sp.toString();
        var cleanUrl = loc.pathname + (qs ? '?' + qs : '') + (loc.hash || '');
        history.replaceState(null, '', cleanUrl);
      } catch (_) {}
      return;
    }

    if (w.__skipTrack === true) return;
    try {
      if (localStorage.getItem('internal') === '1') {
        w.__skipTrack = true;
        return;
      }
    } catch (_) {}
    try {
      if (/(?:^|;\s*)internal=1(?:;|$)/.test(d.cookie || '')) {
        w.__skipTrack = true;
        return;
      }
    } catch (_) {}

    var host = (loc.hostname || '').toLowerCase();
    if (!w.__allowLocal) {
      if (!host || host === 'localhost' || host === '127.0.0.1' || loc.protocol === 'file:') {
        return;
      }
    }

    var ENDPOINT = '/api/ping';
    var IDLE_CAP_MS = 300000;
    var MAX_REPLAY_BUF = 680;
    var isBookPage = /halaman-terakhir/i.test(loc.pathname || '');
    var pageKey = isBookPage ? 'book' : 'main';

    function clamp01(v) {
      return v < 0 ? 0 : v > 1 ? 1 : v;
    }

    function toRelAsset(rawUrl) {
      if (!rawUrl || typeof rawUrl !== 'string') return '';
      try {
        var u = new URL(rawUrl, loc.href);
        if (u.origin === loc.origin) {
          return u.pathname.replace(/^\/+/, '');
        }
        return rawUrl.slice(0, 160);
      } catch (_) {
        return rawUrl.replace(/^\/+/, '').slice(0, 160);
      }
    }

    function genSid() {
      try {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
          return 's_' + crypto.randomUUID().replace(/-/g, '');
        }
      } catch (_) {}
      try {
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
          var arr = new Uint8Array(16);
          crypto.getRandomValues(arr);
          var out = 's_';
          for (var i = 0; i < arr.length; i++) {
            out += ('0' + arr[i].toString(16)).slice(-2);
          }
          return out;
        }
      } catch (_) {}
      var fb = 's_';
      for (var j = 0; j < 24; j++) {
        fb += Math.floor(Math.random() * 16).toString(16);
      }
      return fb;
    }

    function fnvHex(str) {
      var h1 = 0x811c9dc5;
      var h2 = 0x01000193;
      for (var i = 0; i < str.length; i++) {
        var c = str.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= c + (i & 255);
        h2 = Math.imul(h2, 0x85ebca6b);
      }
      return (
        'f_' +
        ('00000000' + (h1 >>> 0).toString(16)).slice(-8) +
        ('00000000' + (h2 >>> 0).toString(16)).slice(-8)
      );
    }

    function computeFp() {
      var tz = 'Asia/Jakarta';
      try {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
      } catch (_) {}
      var scr = (w.screen ? w.screen.width : 0) + 'x' + (w.screen ? w.screen.height : 0);
      var raw = (nav.userAgent || '') + '|' + tz + '|' + scr + '|' + (w.devicePixelRatio || 1);
      try {
        if (
          typeof crypto !== 'undefined' &&
          crypto.subtle &&
          typeof crypto.subtle.digest === 'function' &&
          typeof TextEncoder !== 'undefined'
        ) {
          return crypto.subtle
            .digest('SHA-256', new TextEncoder().encode(raw))
            .then(function (buf) {
              var bytes = new Uint8Array(buf);
              var hex = 'f_';
              for (var i = 0; i < 8; i++) {
                hex += ('0' + bytes[i].toString(16)).slice(-2);
              }
              return hex;
            })
            .catch(function () {
              return fnvHex(raw);
            });
        }
      } catch (_) {}
      return Promise.resolve(fnvHex(raw));
    }

    // Session continuity between index.html and halaman-terakhir.html
    var continuedSession = false;
    var sid = '';
    var startedEpoch = Date.now();
    try {
      var storedSid = sessionStorage.getItem('_rsid') || '';
      var storedTs = Number(sessionStorage.getItem('_rst')) || 0;
      if (storedSid && /^[a-zA-Z0-9_-]{8,64}$/.test(storedSid) && isBookPage) {
        sid = storedSid;
        startedEpoch = storedTs > 0 ? storedTs : startedEpoch;
        continuedSession = true;
      }
    } catch (_) {}
    if (!sid) {
      sid = genSid();
      try {
        sessionStorage.setItem('_rsid', sid);
        sessionStorage.setItem('_rst', String(startedEpoch));
      } catch (_) {}
    }

    var startedPerf = performance.now();
    var fpVal = '';
    var tzVal = 'Asia/Jakarta';
    try {
      tzVal = Intl.DateTimeFormat().resolvedOptions().timeZone || tzVal;
    } catch (_) {}

    var lastInputPerf = startedPerf;
    var maxDepth = 0;
    var lastMilestone = 0;
    var viewedOnce = {};
    var pendingViews = [];
    var pendingEvents = [];
    var pendingDwell = {};
    var pendingClicks = [];
    var pendingStops = [];
    var pendingReplay = [];
    var hasDirtyData = false;
    var lastSentPerf = 0;

    var activeSec = isBookPage ? 'book-cover' : 'scene-cover';
    var currentBookView = 'cover';
    var currentBookCh = -1;
    var dwellAnchor = d.visibilityState === 'visible' ? startedPerf : 0;
    var stopAnchor = null;

    var lastPos = { x: 0.5, y: 0.5, sec: activeSec };
    var away = false;
    var awayStart = 0;
    var awayTimer = null;
    var audioAlive = false;
    var isInternalNav = false;

    var lastReplayPerf = startedPerf;
    var lastStrokePerf = 0;
    var lastWelfordPerf = 0;
    var prevPxX = null;
    var prevPxY = null;
    var lastX10k = 5000;
    var lastY10k = 5000;
    var isDown = false;
    var activePtrId = null;
    var inPinch = false;
    var lastPinchPerf = 0;

    var wCount = 0;
    var wMean = 0;
    var wM2 = 0;

    var prevUiState = {};
    var activeVideoStr = '';
    var lastZoomS = 1000;
    var lastZoomOx = 0;
    var lastZoomOy = 0;
    var lastZoomPerf = 0;
    var lastScrollStatePerf = 0;
    var scrollIdleTimer = null;

    function getVv() {
      var vv = w.visualViewport;
      if (vv && vv.width > 0 && vv.height > 0) {
        return {
          scale: vv.scale || 1,
          ox: vv.offsetLeft || 0,
          oy: vv.offsetTop || 0,
          w: vv.width,
          h: vv.height,
        };
      }
      return {
        scale: 1,
        ox: 0,
        oy: 0,
        w: w.innerWidth || 1,
        h: w.innerHeight || 1,
      };
    }

    function toVis10k(clientX, clientY) {
      var vv = getVv();
      var rx = clamp01((clientX - vv.ox) / (vv.w || 1));
      var ry = clamp01((clientY - vv.oy) / (vv.h || 1));
      return [Math.round(rx * 10000), Math.round(ry * 10000), rx, ry];
    }

    function pushReplayTuple(tuple) {
      if (pendingReplay.length < MAX_REPLAY_BUF) {
        pendingReplay.push(tuple);
        hasDirtyData = true;
      }
      if (pendingReplay.length >= 480 && performance.now() - lastSentPerf >= 1400) {
        flushBatch(false);
      }
    }

    var lastAbsT = 0;

    function nextAbsT() {
      var t = Math.max(0, Math.round(Date.now() - startedEpoch));
      if (t < lastAbsT) t = lastAbsT;
      lastAbsT = t;
      return t;
    }

    function getScenes() {
      return Array.prototype.slice.call(d.querySelectorAll('.scene-track'));
    }

    function parseFilmstripCounter(sceneEl) {
      if (!sceneEl) return { idx: -1, total: 0 };
      var counter = sceneEl.querySelector('.memory-counter');
      if (!counter) return { idx: -1, total: 0 };
      var txt = (counter.textContent || '').trim();
      var m = txt.match(/(\d+)\s*\/\s*(\d+)/);
      if (!m) return { idx: -1, total: 0 };
      return {
        idx: Math.max(0, parseInt(m[1], 10) - 1),
        total: Math.max(0, parseInt(m[2], 10)),
      };
    }

    function getActiveSceneInfo() {
      if (isBookPage) {
        var sec =
          currentBookView === 'reader' && currentBookCh >= 0
            ? 'book-ch-' + currentBookCh
            : currentBookView === 'closing'
              ? 'book-closing'
              : 'book-cover';
        return {
          scenes: [],
          total: 10,
          idx: currentBookView === 'closing' ? 9 : currentBookView === 'reader' ? currentBookCh + 1 : 0,
          el: d.body,
          secId: sec,
          filmIdx: -1,
          filmTotal: 0,
        };
      }

      var scenes = getScenes();
      var total = scenes.length || 1;
      var probeY = (w.scrollY || 0) + (w.innerHeight || 0) * 0.35;
      var activeIdx = 0;
      for (var i = 0; i < scenes.length; i++) {
        var top = scenes[i].offsetTop;
        var bottom = top + scenes[i].offsetHeight;
        if (probeY >= top && probeY < bottom) {
          activeIdx = i;
          break;
        }
        if (probeY >= top) activeIdx = i;
      }
      var el = scenes[activeIdx] || null;
      var secId = (el && el.id) || 'scene-cover';
      var film = parseFilmstripCounter(el);
      return {
        scenes: scenes,
        total: total,
        idx: activeIdx,
        el: el,
        secId: secId,
        filmIdx: film.idx,
        filmTotal: film.total,
      };
    }

    function buildTargetAnchor(rawTarget, clientX, clientY) {
      try {
        if (!rawTarget || rawTarget.nodeType !== 1) return null;
        var anchor =
          (rawTarget.closest &&
            rawTarget.closest(
              'button, a, img, video, #start-btn, #wax-seal, #envelope-open-hit, #close-letter-btn, #close-letter-back-btn, #flip-letter-back-btn, #flip-letter-front-btn, #open-secret-book-btn, #replay-btn, #music-control, #closeFullBtn, .memory-card, .mood-card, .polaroid-card'
            )) ||
          rawTarget;
        if (!anchor || anchor === d.body || anchor === d.documentElement) return null;

        var rect = anchor.getBoundingClientRect();
        var vw = w.innerWidth || 1;
        var vh = w.innerHeight || 1;
        if (!rect || rect.width <= 0 || rect.height <= 0) return null;
        if (rect.width >= vw * 0.96 && rect.height >= vh * 0.96 && anchor.classList.contains('scene-track')) {
          return null;
        }

        var parts = [];
        var cur = anchor;
        var depth = 0;
        var foundId = false;
        while (cur && cur.nodeType === 1 && cur !== d.body && cur !== d.documentElement && depth < 9) {
          if (cur.id && /^[a-zA-Z0-9_-]+$/.test(cur.id)) {
            parts.unshift('#' + cur.id);
            foundId = true;
            break;
          }
          var parent = cur.parentElement;
          if (!parent) break;
          var idx = 1;
          var sib = cur.previousElementSibling;
          while (sib) {
            idx++;
            sib = sib.previousElementSibling;
          }
          parts.unshift(cur.tagName.toLowerCase() + ':nth-child(' + idx + ')');
          cur = parent;
          depth++;
        }
        if (!foundId && cur === d.body) {
          parts.unshift('body');
        }
        var sel = parts.join('>');
        if (!sel || sel.length > 160) return null;

        var elRx = clamp01((clientX - rect.left) / rect.width);
        var elRy = clamp01((clientY - rect.top) / rect.height);
        return {
          sel: sel,
          elRx: Number(elRx.toFixed(4)),
          elRy: Number(elRy.toFixed(4)),
          elRx10k: Math.round(elRx * 10000),
          elRy10k: Math.round(elRy * 10000),
        };
      } catch (_) {
        return null;
      }
    }

    function getDocScroll10k() {
      var docEl = d.documentElement;
      var maxScroll = Math.max(1, (docEl ? docEl.scrollHeight : 0) - (w.innerHeight || 0));
      return Math.round(clamp01((w.scrollY || 0) / maxScroll) * 10000);
    }

    function readFullUiState() {
      var info = getActiveSceneInfo();
      var sy = getDocScroll10k();

      if (isBookPage) {
        var coverEl = d.getElementById('cover-view') || d.getElementById('view-cover');
        var readerEl = d.getElementById('reader-view') || d.getElementById('view-reader');
        var closingEl = d.getElementById('closing-view') || d.getElementById('view-closing');
        var bk = 'cover';
        if (closingEl && !closingEl.classList.contains('hidden')) {
          bk = 'closing';
          currentBookView = 'closing';
        } else if (readerEl && !readerEl.classList.contains('hidden')) {
          bk = 'ch' + (currentBookCh >= 0 ? currentBookCh : 0);
          currentBookView = 'reader';
        } else if (coverEl && !coverEl.classList.contains('hidden')) {
          bk = 'cover';
          currentBookView = 'cover';
        }

        var pm = d.getElementById('photo-modal');
        var pmImg = d.getElementById('photo-modal-img');
        var bFv = '';
        var bIz = '';
        if (pm && !pm.classList.contains('hidden') && pmImg) {
          var pSrc = pmImg.getAttribute('src') || pmImg.src || '';
          if (pSrc) bFv = toRelAsset(pSrc);
          if (pmImg.dataset && pmImg.dataset.zs) {
            bIz = pmImg.dataset.zs + ',' + (pmImg.dataset.zx || '0') + ',' + (pmImg.dataset.zy || '0');
          }
        }

        var bBtn = d.getElementById('book-music-btn');
        var bMc = bBtn ? (bBtn.classList.contains('is-paused') ? 2 : 1) : 0;
        var bMt = bBtn && bBtn.dataset ? String(bBtn.dataset.trackIdx || '') : '';

        return {
          pg: 'book',
          sy: sy,
          sec: info.secId,
          bk: bk,
          bt: d.documentElement && d.documentElement.classList.contains('dark') ? 1 : 0,
          mc: bMc,
          mt: bMt,
          fv: bFv,
          iz: bIz,
          vw: w.innerWidth || 0,
          vh: w.innerHeight || 0,
        };
      }

      var ovEl = d.getElementById('intro-overlay');
      var ov = 2;
      if (ovEl) {
        if (ovEl.classList.contains('is-hidden') || ovEl.style.display === 'none') ov = 2;
        else if (ovEl.classList.contains('is-opening')) ov = 1;
        else ov = 0;
      }

      var mcEl = d.getElementById('music-control');
      var mpEl = d.getElementById('music-popup');
      var mpgEl = d.getElementById('music-pill-group');
      var mc = 0;
      if (mcEl && (mcEl.classList.contains('visible') || (mpgEl && mpgEl.classList.contains('visible')))) {
        mc = mcEl.classList.contains('is-paused') ? 2 : 1;
      }
      var pl = mpEl && mpEl.classList.contains('open') ? 1 : 0;
      var mt = mcEl && mcEl.dataset ? String(mcEl.dataset.trackIdx || '') : '';

      var paperEl = d.getElementById('full-letter-paper');
      var flipperEl = d.getElementById('letter-flipper');
      var lt = 0;
      var ls = 0;
      if (paperEl && (paperEl.classList.contains('is-readable') || paperEl.classList.contains('is-blooming'))) {
        lt = flipperEl && flipperEl.classList.contains('is-flipped') ? 2 : 1;
        if (paperEl.scrollHeight > paperEl.clientHeight) {
          ls = Math.round(
            clamp01(paperEl.scrollTop / (paperEl.scrollHeight - paperEl.clientHeight)) * 10000
          );
        }
      }

      var fvEl = d.getElementById('fullView');
      var imgFull = d.getElementById('imgFull');
      var fv = '';
      var iz = '';
      if (fvEl && fvEl.classList.contains('open') && imgFull) {
        var rawSrc = imgFull.getAttribute('src') || imgFull.src || '';
        if (rawSrc) fv = toRelAsset(rawSrc);
        if (imgFull.dataset && imgFull.dataset.zs) {
          iz = imgFull.dataset.zs + ',' + (imgFull.dataset.zx || '0') + ',' + (imgFull.dataset.zy || '0');
        }
      }

      return {
        pg: 'main',
        sy: sy,
        sec: info.secId,
        fi: info.filmIdx,
        ov: ov,
        mc: mc,
        pl: pl,
        mt: mt,
        lt: lt,
        ls: ls,
        fv: fv,
        iz: iz,
        vd: activeVideoStr,
        vw: w.innerWidth || 0,
        vh: w.innerHeight || 0,
      };
    }

    function pushReplayState(forceFull) {
      try {
        var cur = readFullUiState();
        var delta = {};
        var changed = false;
        var keys = Object.keys(cur);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          if (forceFull || prevUiState[k] !== cur[k]) {
            delta[k] = cur[k];
            prevUiState[k] = cur[k];
            changed = true;
          }
        }
        if (!changed) return;
        pushReplayTuple([15, nextAbsT(), delta]);
      } catch (_) {}
    }

    function recordZoomIfChanged(force) {
      try {
        var nowP = performance.now();
        if (!force && nowP - lastZoomPerf < 24) return;
        var vv = getVv();
        var s1000 = Math.round((vv.scale || 1) * 1000);
        var ox10 = Math.round((vv.ox || 0) * 10);
        var oy10 = Math.round((vv.oy || 0) * 10);
        if (
          !force &&
          Math.abs(s1000 - lastZoomS) < 5 &&
          Math.abs(ox10 - lastZoomOx) < 5 &&
          Math.abs(oy10 - lastZoomOy) < 5
        ) {
          return;
        }
        lastZoomPerf = nowP;
        lastZoomS = s1000;
        lastZoomOx = ox10;
        lastZoomOy = oy10;
        pushReplayTuple([16, nextAbsT(), s1000, ox10, oy10]);
      } catch (_) {}
    }

    function markViewAndDepth(info) {
      activeSec = info.secId;
      lastPos.sec = info.secId;
      if (!viewedOnce[info.secId]) {
        viewedOnce[info.secId] = 1;
        pendingViews.push(info.secId);
        pendingEvents.push({
          event: 'view',
          section: info.secId,
          t: Date.now() - startedEpoch,
        });
        hasDirtyData = true;
      }

      if (!isBookPage) {
        var docEl = d.documentElement;
        var docH = docEl ? docEl.scrollHeight || w.innerHeight || 1 : 1;
        var pct = Math.round(clamp01(((w.scrollY || 0) + (w.innerHeight || 0)) / docH) * 100);
        if (pct > maxDepth) {
          maxDepth = pct;
          hasDirtyData = true;
        }
        var milestones = [25, 50, 75, 100];
        for (var i = 0; i < milestones.length; i++) {
          var m = milestones[i];
          if (m > lastMilestone && maxDepth >= m) {
            lastMilestone = m;
            pendingEvents.push({
              event: 'depth',
              depth: maxDepth,
              section: info.secId,
              t: Date.now() - startedEpoch,
            });
            hasDirtyData = true;
          }
        }
      }
    }

    function commitDwellSlice(nowP) {
      if (!dwellAnchor || !activeSec) return;
      var elapsed = nowP - dwellAnchor;
      if (elapsed > 0 && nowP - lastInputPerf <= IDLE_CAP_MS) {
        var capped = Math.min(IDLE_CAP_MS, Math.round(elapsed));
        if (capped >= 50) {
          pendingDwell[activeSec] = (pendingDwell[activeSec] || 0) + capped;
          hasDirtyData = true;
        }
      }
      dwellAnchor = d.visibilityState === 'visible' ? nowP : 0;
    }

    function computeStopGeometry(info) {
      var xPct = 0.5;
      var yRel = 0.5;
      if (info.filmTotal > 1 && info.filmIdx >= 0) {
        xPct = clamp01(info.filmIdx / (info.filmTotal - 1));
      }
      return {
        xPct: Number(xPct.toFixed(4)),
        yDocPct: Number(yRel.toFixed(4)),
      };
    }

    function finalizeStop(nowP) {
      if (!stopAnchor) return;
      var dur = Math.round(nowP - stopAnchor.at);
      if (dur > 1000 && dur <= IDLE_CAP_MS && pendingStops.length < 60) {
        pendingStops.push({
          sec: stopAnchor.sec,
          xPct: stopAnchor.xPct,
          yDocPct: stopAnchor.yDocPct,
          secYPct: stopAnchor.yDocPct,
          ni: stopAnchor.ni,
          depth: maxDepth,
          durMs: dur,
          t: Math.max(0, Date.now() - startedEpoch - dur),
        });
        hasDirtyData = true;
      }
      stopAnchor = null;
    }

    function beginStopForCurrent(nowP) {
      if (d.visibilityState !== 'visible') {
        stopAnchor = null;
        return;
      }
      var info = getActiveSceneInfo();
      var geom = computeStopGeometry(info);
      stopAnchor = {
        sec: info.secId,
        xPct: geom.xPct,
        yDocPct: geom.yDocPct,
        ni: info.filmIdx,
        at: nowP,
      };
    }

    function sendPayload(bodyObj, useBeacon) {
      if (!fpVal || w.__skipTrack === true) return;
      var str = JSON.stringify(bodyObj);
      lastSentPerf = performance.now();
      if (useBeacon && typeof nav.sendBeacon === 'function') {
        try {
          if (nav.sendBeacon(ENDPOINT, str)) return;
        } catch (_) {}
      }
      try {
        fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: str,
          keepalive: Boolean(useBeacon),
          credentials: 'same-origin',
        }).catch(function () {});
      } catch (_) {}
    }

    function flushBatch(isUnloading) {
      try {
        if (!fpVal || w.__skipTrack === true) return;
        var nowP = performance.now();
        commitDwellSlice(nowP);
        if (isUnloading) {
          finalizeStop(nowP);
        }

        var heartbeatDue =
          d.visibilityState === 'visible' &&
          nowP - lastSentPerf >= 32000 &&
          nowP - lastInputPerf <= 60000;

        if (!hasDirtyData && !heartbeatDue) return;

        var cursorVar = wCount > 1 ? Number((wM2 / (wCount - 1)).toFixed(5)) : 0;
        var payload = {
          sid: sid,
          fp: fpVal,
          h: host,
          section: activeSec,
          alive: audioAlive,
          vw: w.innerWidth || 0,
          vh: w.innerHeight || 0,
          docH: d.documentElement ? d.documentElement.scrollHeight || w.innerHeight || 0 : 0,
          events: pendingEvents.splice(0, 50),
          batch: {
            views: pendingViews.splice(0, 32),
            maxDepth: maxDepth,
            lastSection: activeSec,
            dwell: pendingDwell,
            clicks: pendingClicks.splice(0, 60),
            scrollStops: pendingStops.splice(0, 40),
            cursorVar: cursorVar,
            replay: pendingReplay.splice(0, 650),
          },
        };

        pendingDwell = {};
        hasDirtyData =
          pendingEvents.length > 0 ||
          pendingClicks.length > 0 ||
          pendingStops.length > 0 ||
          pendingReplay.length > 0;

        sendPayload(payload, Boolean(isUnloading));
      } catch (_) {}
    }

    function stopAwayTimer() {
      if (awayTimer) {
        clearInterval(awayTimer);
        awayTimer = null;
      }
    }

    function sendAwayTick() {
      try {
        if (!away || !fpVal || w.__skipTrack === true) return;
        var jx = Number(clamp01(lastPos.x + (Math.random() - 0.5) * 0.03).toFixed(4));
        var jy = Number(clamp01(lastPos.y + (Math.random() - 0.5) * 0.03).toFixed(4));
        var sec = lastPos.sec || activeSec;
        sendPayload(
          {
            sid: sid,
            fp: fpVal,
            h: host,
            alive: audioAlive,
            event: 'awayTick',
            x: jx,
            y: jy,
            section: sec,
            t: Date.now() - startedEpoch,
          },
          true
        );
      } catch (_) {}
    }

    function beginAway() {
      if (away) return;
      away = true;
      awayStart = Date.now();
      var sec = lastPos.sec || activeSec;
      sendPayload(
        {
          sid: sid,
          fp: fpVal,
          h: host,
          alive: audioAlive,
          event: 'awayStart',
          section: sec,
          t: Date.now() - startedEpoch,
        },
        true
      );
      stopAwayTimer();
      awayTimer = setInterval(sendAwayTick, 3000);
    }

    function finishAway(isUnloading) {
      if (!away) return;
      stopAwayTimer();
      var ms = awayStart > 0 ? Math.max(0, Date.now() - awayStart) : 0;
      away = false;
      awayStart = 0;
      var sec = lastPos.sec || activeSec;
      if (isUnloading) {
        pendingEvents.push({
          event: 'awayEnd',
          ms: ms,
          section: sec,
          t: Date.now() - startedEpoch,
        });
        hasDirtyData = true;
      } else {
        sendPayload(
          {
            sid: sid,
            fp: fpVal,
            h: host,
            alive: audioAlive,
            event: 'awayEnd',
            ms: ms,
            section: sec,
            t: Date.now() - startedEpoch,
          },
          false
        );
      }
    }

    function recordWelfordSpeed(clientX, clientY, nowP) {
      if (nowP - lastWelfordPerf < 80) return;
      var dtW = lastWelfordPerf > 0 ? nowP - lastWelfordPerf : 80;
      lastWelfordPerf = nowP;
      if (prevPxX !== null && dtW > 0 && dtW < 2500) {
        var dist = Math.hypot(clientX - prevPxX, clientY - prevPxY);
        var speed = dist / dtW;
        wCount += 1;
        var delta = speed - wMean;
        wMean += delta / wCount;
        wM2 += delta * (speed - wMean);
      }
      prevPxX = clientX;
      prevPxY = clientY;
    }

    function emitStrokePoint(phase, clientX, clientY, nowP, forceImmediate) {
      var v = toVis10k(clientX, clientY);
      var x10k = v[0];
      var y10k = v[1];
      lastPos.x = Number(v[2].toFixed(4));
      lastPos.y = Number(v[3].toFixed(4));
      lastPos.sec = activeSec;
      lastInputPerf = nowP;

      recordWelfordSpeed(clientX, clientY, nowP);

      if (!forceImmediate) {
        var minGapMs = 16;
        var minDist10k = 8;
        if (nowP - lastStrokePerf < minGapMs) return;
        if (
          Math.abs(x10k - lastX10k) < minDist10k &&
          Math.abs(y10k - lastY10k) < minDist10k
        ) {
          return;
        }
      }

      lastStrokePerf = nowP;
      lastX10k = x10k;
      lastY10k = y10k;
      pushReplayTuple([13, nextAbsT(), phase, x10k, y10k]);
    }

    function sendImmediateCustomEvent(evObj, useBeacon) {
      if (!fpVal || w.__skipTrack === true) return;
      pushReplayState(false);
      pendingEvents.push(evObj);
      hasDirtyData = true;
      flushBatch(Boolean(useBeacon));
    }

    function attachSecretEventHooks() {
      w.addEventListener('secret-letter-flipped', function () {
        try {
          sendImmediateCustomEvent(
            { event: 'secret-letter-flipped', section: 'scene-letter', t: Date.now() - startedEpoch },
            false
          );
        } catch (_) {}
      });

      w.addEventListener('secret-book-opened', function () {
        try {
          isInternalNav = true;
          sendImmediateCustomEvent(
            { event: 'secret-book-opened', section: 'scene-letter', t: Date.now() - startedEpoch },
            true
          );
        } catch (_) {}
      });
      if (isBookPage) {
        d.addEventListener('click', function (ev) {
          try {
            var a = ev.target && ev.target.closest ? ev.target.closest('a[href*="index.html"]') : null;
            if (a) isInternalNav = true;
          } catch (_) {}
        }, true);
      }

      w.addEventListener('book_opened', function () {
        try {
          currentBookView = 'cover';
          currentBookCh = -1;
          activeSec = 'book-cover';
          sendImmediateCustomEvent(
            { event: 'book_opened', section: 'book-cover', t: Date.now() - startedEpoch },
            false
          );
        } catch (_) {}
      });

      w.addEventListener('book_chapter_viewed', function (e) {
        try {
          var rawCh = e && e.detail && e.detail.chapter !== undefined ? Number(e.detail.chapter) : 0;
          var ch = Number.isFinite(rawCh) ? rawCh : 0;
          var nowP = performance.now();
          commitDwellSlice(nowP);
          finalizeStop(nowP);
          currentBookView = 'reader';
          currentBookCh = ch;
          activeSec = 'book-ch-' + ch;
          lastPos.sec = activeSec;
          beginStopForCurrent(nowP);
          sendImmediateCustomEvent(
            {
              event: 'book_chapter_viewed',
              chapter: ch,
              section: activeSec,
              t: Date.now() - startedEpoch,
            },
            false
          );
        } catch (_) {}
      });

      w.addEventListener('book_finished', function () {
        try {
          var nowP = performance.now();
          commitDwellSlice(nowP);
          finalizeStop(nowP);
          currentBookView = 'closing';
          activeSec = 'book-closing';
          lastPos.sec = activeSec;
          sendImmediateCustomEvent(
            { event: 'book_finished', section: 'book-closing', t: Date.now() - startedEpoch },
            false
          );
        } catch (_) {}
      });
    }

    function attachMediaAndDomObservers() {
      try {
        var audios = d.querySelectorAll('audio');
        for (var i = 0; i < audios.length; i++) {
          (function (a) {
            if (!a.paused && !a.ended) audioAlive = true;
            a.addEventListener('play', function () {
              audioAlive = true;
              pushReplayState(false);
            });
            a.addEventListener('pause', function () {
              audioAlive = false;
              pushReplayState(false);
            });
            a.addEventListener('ended', function () {
              audioAlive = false;
              pushReplayState(false);
            });
          })(audios[i]);
        }
      } catch (_) {}

      function bindVideos() {
        try {
          var videos = d.querySelectorAll('video');
          for (var vIdx = 0; vIdx < videos.length; vIdx++) {
            var vid = videos[vIdx];
            if (vid.__vh) continue;
            vid.__vh = 1;
            (function (vEl) {
              var syncVid = function () {
                try {
                  var src = toRelAsset(vEl.getAttribute('src') || vEl.currentSrc || '');
                  if (!src) return;
                  var isFs =
                    (vEl.dataset && vEl.dataset.fsActive === '1') ||
                    d.fullscreenElement === vEl ||
                    d.webkitFullscreenElement === vEl;
                  activeVideoStr =
                    src +
                    '|' +
                    (vEl.paused ? '0' : '1') +
                    '|' +
                    (vEl.currentTime || 0).toFixed(2) +
                    '|' +
                    (isFs ? '1' : '0');
                  pushReplayState(false);
                } catch (_) {}
              };
              vEl.addEventListener('play', syncVid);
              vEl.addEventListener('pause', syncVid);
              vEl.addEventListener('seeked', syncVid);
              vEl.addEventListener('ended', syncVid);
              vEl.addEventListener('webkitbeginfullscreen', syncVid);
              vEl.addEventListener('webkitendfullscreen', syncVid);
            })(vid);
          }
        } catch (_) {}
      }
      bindVideos();
      setTimeout(bindVideos, 800);
      d.addEventListener('fullscreenchange', function () {
        try {
          var vids = d.querySelectorAll('video');
          for (var fi = 0; fi < vids.length; fi++) {
            var vv = vids[fi];
            if (!vv.paused || (vv.dataset && vv.dataset.fsActive === '1')) {
              var s = toRelAsset(vv.getAttribute('src') || vv.currentSrc || '');
              if (s) {
                var fsNow = (vv.dataset && vv.dataset.fsActive === '1') || d.fullscreenElement === vv || d.webkitFullscreenElement === vv;
                activeVideoStr = s + '|' + (vv.paused ? '0' : '1') + '|' + (vv.currentTime || 0).toFixed(2) + '|' + (fsNow ? '1' : '0');
                pushReplayState(false);
              }
              break;
            }
          }
        } catch (_) {}
      });

      try {
        var paper = d.getElementById('full-letter-paper');
        if (paper) {
          var lastPaperPerf = 0;
          paper.addEventListener(
            'scroll',
            function () {
              var nowP = performance.now();
              if (nowP - lastPaperPerf < 45) return;
              lastPaperPerf = nowP;
              pushReplayState(false);
            },
            { passive: true }
          );
        }
      } catch (_) {}

      try {
        if (typeof MutationObserver === 'function') {
          var mo = new MutationObserver(function () {
            pushReplayState(false);
          });
          var watchIds = [
            'intro-overlay',
            'music-control',
            'music-pill-group',
            'music-popup',
            'book-music-btn',
            'fullView',
            'imgFull',
            'videoFullView',
            'full-letter-paper',
            'letter-flipper',
            'letter-flip-hint',
            'cover-view',
            'reader-view',
            'closing-view',
            'photo-modal',
            'photo-modal-img',
            'toc-modal',
          ];
          for (var k = 0; k < watchIds.length; k++) {
            var node = d.getElementById(watchIds[k]);
            if (node) {
              mo.observe(node, {
                attributes: true,
                attributeFilter: ['style', 'class', 'src', 'aria-hidden', 'data-zs', 'data-zx', 'data-zy', 'data-fs-active', 'data-track-idx'],
              });
            }
          }
          if (isBookPage && d.documentElement) {
            mo.observe(d.documentElement, {
              attributes: true,
              attributeFilter: ['class'],
            });
          }
        }
      } catch (_) {}

      try {
        if (w.visualViewport) {
          w.visualViewport.addEventListener(
            'resize',
            function () {
              recordZoomIfChanged(false);
            },
            { passive: true }
          );
          w.visualViewport.addEventListener(
            'scroll',
            function () {
              recordZoomIfChanged(false);
            },
            { passive: true }
          );
        }
        w.addEventListener(
          'resize',
          function () {
            pushReplayState(false);
            recordZoomIfChanged(false);
          },
          { passive: true }
        );
      } catch (_) {}
    }

    function attachScrollSceneObserver() {
      w.addEventListener(
        'scroll',
        function () {
          try {
            var nowP = performance.now();
            lastInputPerf = nowP;
            var info = getActiveSceneInfo();
            if (info.secId !== activeSec) {
              commitDwellSlice(nowP);
              finalizeStop(nowP);
              markViewAndDepth(info);
              beginStopForCurrent(nowP);
            } else {
              markViewAndDepth(info);
            }

            if (scrollIdleTimer) clearTimeout(scrollIdleTimer);
            scrollIdleTimer = setTimeout(function () {
              try {
                var tp = performance.now();
                finalizeStop(tp);
                beginStopForCurrent(tp);
              } catch (_) {}
            }, 350);

            if (nowP - lastScrollStatePerf >= 45) {
              lastScrollStatePerf = nowP;
              pushReplayState(false);
            }
          } catch (_) {}
        },
        { passive: true }
      );
    }

    function attachListeners() {
      attachMediaAndDomObservers();
      attachScrollSceneObserver();

      d.addEventListener(
        'click',
        function (e) {
          try {
            var nowP = performance.now();
            lastInputPerf = nowP;
            var info = getActiveSceneInfo();
            var rw = w.innerWidth || 1;
            var rh = w.innerHeight || 1;
            var xPct = Number(clamp01(e.clientX / rw).toFixed(4));
            var yRel = Number(clamp01(e.clientY / rh).toFixed(4));

            var anchorInfo = buildTargetAnchor(e.target, e.clientX, e.clientY);
            var v10k = toVis10k(e.clientX, e.clientY);
            lastPos.x = Number(v10k[2].toFixed(4));
            lastPos.y = Number(v10k[3].toFixed(4));
            lastPos.sec = info.secId;

            if (pendingClicks.length < 120) {
              var cObj = {
                xPct: xPct,
                yDocPct: yRel,
                sec: info.secId,
                secYPct: yRel,
                ni: info.filmIdx,
                t: Date.now() - startedEpoch,
              };
              if (anchorInfo) {
                cObj.sel = anchorInfo.sel;
                cObj.elRx = anchorInfo.elRx;
                cObj.elRy = anchorInfo.elRy;
              }
              pendingClicks.push(cObj);
            }

            lastX10k = v10k[0];
            lastY10k = v10k[1];
            pushReplayTuple([
              14,
              nextAbsT(),
              v10k[0],
              v10k[1],
              anchorInfo ? anchorInfo.sel : '',
              anchorInfo ? anchorInfo.elRx10k : 5000,
              anchorInfo ? anchorInfo.elRy10k : 5000,
              info.secId,
            ]);

            setTimeout(function () {
              try {
                pushReplayState(false);
              } catch (_) {}
            }, 60);
          } catch (_) {}
        },
        true
      );

      // Dedicated Touch capture (1-finger smooth curves immune to pointercancel + 2-finger pinch)
      var touchActive = false;
      d.addEventListener(
        'touchstart',
        function (e) {
          try {
            if (!e.touches || !e.touches.length) return;
            var nowP = performance.now();
            if (e.touches.length >= 2) {
              inPinch = true;
              touchActive = false;
              isDown = false;
              var p1 = toVis10k(e.touches[0].clientX, e.touches[0].clientY);
              var p2 = toVis10k(e.touches[1].clientX, e.touches[1].clientY);
              lastPinchPerf = nowP;
              pushReplayTuple([13, nextAbsT(), 4, p1[0], p1[1], p2[0], p2[1]]);
              recordZoomIfChanged(true);
            } else if (e.touches.length === 1) {
              inPinch = false;
              touchActive = true;
              isDown = true;
              emitStrokePoint(1, e.touches[0].clientX, e.touches[0].clientY, nowP, true);
            }
          } catch (_) {}
        },
        { passive: true }
      );

      d.addEventListener(
        'touchmove',
        function (e) {
          try {
            if (!e.touches || !e.touches.length) return;
            var nowP = performance.now();
            if (e.touches.length >= 2) {
              inPinch = true;
              touchActive = false;
              if (nowP - lastPinchPerf >= 20) {
                lastPinchPerf = nowP;
                var p1 = toVis10k(e.touches[0].clientX, e.touches[0].clientY);
                var p2 = toVis10k(e.touches[1].clientX, e.touches[1].clientY);
                pushReplayTuple([13, nextAbsT(), 4, p1[0], p1[1], p2[0], p2[1]]);
              }
              recordZoomIfChanged(false);
            } else if (e.touches.length === 1 && !inPinch) {
              if (!touchActive) {
                touchActive = true;
                isDown = true;
                emitStrokePoint(1, e.touches[0].clientX, e.touches[0].clientY, nowP, true);
              } else {
                emitStrokePoint(2, e.touches[0].clientX, e.touches[0].clientY, nowP, false);
              }
            }
          } catch (_) {}
        },
        { passive: true }
      );

      var onTouchFinish = function (e) {
        try {
          if (inPinch && (!e.touches || e.touches.length < 2)) {
            inPinch = false;
            recordZoomIfChanged(true);
          }
          if (touchActive && (!e.touches || e.touches.length === 0)) {
            touchActive = false;
            isDown = false;
            var ct = (e.changedTouches && e.changedTouches[0]) || null;
            if (ct) emitStrokePoint(3, ct.clientX, ct.clientY, performance.now(), true);
          }
        } catch (_) {}
      };
      d.addEventListener('touchend', onTouchFinish, { passive: true });
      d.addEventListener('touchcancel', onTouchFinish, { passive: true });

      // Mouse & Pen capture (skip touch pointerType to avoid duplicates with touch listeners)
      if (w.PointerEvent) {
        d.addEventListener(
          'pointerdown',
          function (e) {
            try {
              if (e.pointerType === 'touch' || inPinch) return;
              if (activePtrId !== null && activePtrId !== e.pointerId) return;
              activePtrId = e.pointerId;
              isDown = true;
              emitStrokePoint(1, e.clientX, e.clientY, performance.now(), true);
            } catch (_) {}
          },
          { passive: true }
        );

        d.addEventListener(
          'pointermove',
          function (e) {
            try {
              if (e.pointerType === 'touch' || inPinch) return;
              if (isDown && activePtrId !== null && e.pointerId !== activePtrId) return;
              var nowP = performance.now();
              emitStrokePoint(isDown ? 2 : 0, e.clientX, e.clientY, nowP, false);
            } catch (_) {}
          },
          { passive: true }
        );

        var onPtrEnd = function (e) {
          try {
            if (e.pointerType === 'touch') return;
            if (activePtrId !== null && e.pointerId !== activePtrId) return;
            if (isDown) {
              isDown = false;
              activePtrId = null;
              emitStrokePoint(3, e.clientX, e.clientY, performance.now(), true);
            } else {
              activePtrId = null;
            }
          } catch (_) {}
        };
        d.addEventListener('pointerup', onPtrEnd, { passive: true });
        d.addEventListener('pointercancel', onPtrEnd, { passive: true });
      } else {
        d.addEventListener(
          'mousemove',
          function (e) {
            try {
              if (touchActive) return;
              emitStrokePoint(e.buttons ? 2 : 0, e.clientX, e.clientY, performance.now(), false);
            } catch (_) {}
          },
          { passive: true }
        );
      }

      d.addEventListener('visibilitychange', function () {
        try {
          var nowP = performance.now();
          if (d.visibilityState === 'hidden') {
            isDown = false;
            activePtrId = null;
            inPinch = false;
            flushBatch(true);
            dwellAnchor = 0;
            beginAway();
          } else {
            finishAway(false);
            lastInputPerf = nowP;
            dwellAnchor = nowP;
            beginStopForCurrent(nowP);
            pushReplayState(false);
            recordZoomIfChanged(false);
          }
        } catch (_) {}
      });

      w.addEventListener('pagehide', function () {
        try {
          finishAway(true);
          flushBatch(true);
          if (!isInternalNav) {
            sendPayload(
              {
                sid: sid,
                fp: fpVal,
                h: host,
                event: 'leave',
                section: activeSec,
                t: Date.now() - startedEpoch,
              },
              true
            );
          }
        } catch (_) {}
      });
    }

    attachSecretEventHooks();

    function boot() {
      computeFp().then(function (resolvedFp) {
        try {
          fpVal = resolvedFp;
          var info = getActiveSceneInfo();
          markViewAndDepth(info);
          beginStopForCurrent(performance.now());
          pushReplayState(true);
          recordZoomIfChanged(true);

          var theme =
            w.matchMedia && w.matchMedia('(prefers-color-scheme: light)').matches
              ? 'light'
              : 'dark';
          var scr = (w.screen ? w.screen.width : 0) + 'x' + (w.screen ? w.screen.height : 0);

          if (continuedSession && isBookPage) {
            sendPayload(
              {
                sid: sid,
                fp: fpVal,
                h: host,
                alive: audioAlive,
                section: activeSec,
                vw: w.innerWidth || 0,
                vh: w.innerHeight || 0,
                events: [{ event: 'book_opened', section: 'book-cover', t: Date.now() - startedEpoch }],
                batch: {
                  views: pendingViews.splice(0, 32),
                  lastSection: activeSec,
                  replay: pendingReplay.splice(0, 64),
                },
              },
              false
            );
          } else {
            sendPayload(
              {
                sid: sid,
                fp: fpVal,
                h: host,
                alive: audioAlive,
                event: 'open',
                section: info.secId,
                depth: maxDepth,
                t: 0,
                ua: nav.userAgent || '',
                ref: d.referrer || '',
                screen: scr,
                vw: w.innerWidth || 0,
                vh: w.innerHeight || 0,
                docH: d.documentElement ? d.documentElement.scrollHeight || w.innerHeight || 0 : 0,
                dpr: w.devicePixelRatio || 1,
                tz: tzVal,
                theme: theme,
                wd: Boolean(nav.webdriver),
                events: [
                  { event: 'open', section: info.secId, depth: maxDepth, t: 0 },
                  { event: 'device', section: info.secId, t: 0 },
                  { event: 'view', section: info.secId, t: 0 },
                ],
                batch: {
                  views: pendingViews.splice(0, 32),
                  maxDepth: maxDepth,
                  lastSection: info.secId,
                  replay: pendingReplay.splice(0, 64),
                },
              },
              false
            );
          }

          pendingEvents = [];
          hasDirtyData = false;

          attachListeners();
          setInterval(function () {
            flushBatch(false);
          }, 3500);
        } catch (_) {}
      });
    }

    if (d.readyState === 'loading') {
      d.addEventListener('DOMContentLoaded', function () {
        setTimeout(boot, 80);
      });
    } else {
      setTimeout(boot, 80);
    }
  } catch (_) {}
})();
