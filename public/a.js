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
    var startedEpoch = Date.now();
    var startedPerf = performance.now();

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

    var sid = genSid();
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

    var activeSec = 'slide1';
    var activeMainIdx = 0;
    var dwellAnchor = d.visibilityState === 'visible' ? startedPerf : 0;
    var stopAnchor = null;

    var lastPos = { x: 0.5, y: 0.5, sec: 'slide1' };
    var away = false;
    var awayStart = 0;
    var awayTimer = null;
    var audioAlive = false;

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
    var lastSwiperProgPerf = 0;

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

    function nextReplayDt(nowP) {
      var t = nowP !== undefined ? nowP : performance.now();
      var dt = Math.max(0, Math.round(t - lastReplayPerf));
      lastReplayPerf = t;
      return dt;
    }

    function getMainSlides() {
      return Array.prototype.slice.call(
        d.querySelectorAll('.mainSwiper > .swiper-wrapper > .swiper-slide')
      );
    }

    function getMainSwiper() {
      var el = d.querySelector('.mainSwiper');
      return el && el.swiper ? el.swiper : null;
    }

    function getActiveSlideInfo() {
      var slides = getMainSlides();
      var total = slides.length || 1;
      var sw = getMainSwiper();
      var idx = 0;
      if (sw && typeof sw.activeIndex === 'number') {
        idx = sw.activeIndex;
      } else {
        for (var i = 0; i < slides.length; i++) {
          if (slides[i].classList.contains('swiper-slide-active')) {
            idx = i;
            break;
          }
        }
      }
      if (idx < 0) idx = 0;
      if (idx >= total) idx = total - 1;
      var el = slides[idx] || null;
      var secId = (el && el.id) || 'slide1';
      var nestedEl = el ? el.querySelector('.nestedSwiper') : null;
      var nestedSw = nestedEl && nestedEl.swiper ? nestedEl.swiper : null;
      var nestedIdx =
        nestedSw && typeof nestedSw.activeIndex === 'number' ? nestedSw.activeIndex : -1;
      var nestedTotal = nestedSw && nestedSw.slides ? nestedSw.slides.length : 0;
      var mainProg = sw && typeof sw.progress === 'number' ? Number(clamp01(sw.progress).toFixed(4)) : 0;
      var nestedProg =
        nestedSw && typeof nestedSw.progress === 'number'
          ? Number(clamp01(nestedSw.progress).toFixed(4))
          : 0;
      return {
        slides: slides,
        total: total,
        idx: idx,
        mainProg: mainProg,
        el: el,
        secId: secId,
        nestedEl: nestedEl,
        nestedSw: nestedSw,
        nestedIdx: nestedIdx,
        nestedTotal: nestedTotal,
        nestedProg: nestedProg,
      };
    }

    function buildTargetAnchor(rawTarget, clientX, clientY) {
      try {
        if (!rawTarget || rawTarget.nodeType !== 1) return null;
        var anchor =
          (rawTarget.closest &&
            rawTarget.closest(
              'button, a, img, video, .play-overlay, .letter-teaser, .close-modal, .close-full, #music-control, .nested-nav, .swiper-pagination-bullet, .stat-card, .card'
            )) ||
          rawTarget;
        if (!anchor || anchor === d.body || anchor === d.documentElement) return null;

        var rect = anchor.getBoundingClientRect();
        var vw = w.innerWidth || 1;
        var vh = w.innerHeight || 1;
        if (!rect || rect.width <= 0 || rect.height <= 0) return null;
        if (rect.width >= vw * 0.96 && rect.height >= vh * 0.96 && anchor.classList.contains('swiper-slide')) {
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

    function readFullUiState() {
      var info = getActiveSlideInfo();
      var ldEl = d.getElementById('loader-wrapper');
      var ld =
        !ldEl || ldEl.classList.contains('loader-hidden') || ldEl.style.display === 'none' ? 1 : 0;

      var ovEl = d.getElementById('overlay');
      var ov = 0;
      if (!ovEl || ovEl.style.display === 'none') ov = 2;
      else if (ovEl.classList.contains('hide-overlay')) ov = 1;

      var mcEl = d.getElementById('music-control');
      var bgAudio = d.getElementById('bgMusic');
      var mc = 0;
      if (mcEl && mcEl.style.display === 'block') {
        mc = (bgAudio && bgAudio.paused) || (mcEl.textContent || '').indexOf('🔇') !== -1 ? 2 : 1;
      }

      var modEl = d.getElementById('m');
      var md =
        modEl && (modEl.classList.contains('open') || modEl.style.display === 'flex') ? 1 : 0;
      var ms = 0;
      if (md === 1 && modEl) {
        var paper = modEl.querySelector('.modal-paper');
        if (paper && paper.scrollHeight > paper.clientHeight) {
          ms = Math.round(
            clamp01(paper.scrollTop / (paper.scrollHeight - paper.clientHeight)) * 10000
          );
        }
      }

      var fvEl = d.getElementById('fullView');
      var imgFull = d.getElementById('imgFull');
      var fv = '';
      if (fvEl && fvEl.style.display === 'flex' && imgFull) {
        var rawSrc = imgFull.getAttribute('src') || imgFull.src || '';
        if (rawSrc) fv = toRelAsset(rawSrc);
      }

      return {
        mi: info.idx,
        mp: info.mainProg,
        ni: info.nestedIdx,
        np: info.nestedProg,
        ld: ld,
        ov: ov,
        mc: mc,
        md: md,
        ms: ms,
        fv: fv,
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
        var keys = ['mi', 'mp', 'ni', 'np', 'ld', 'ov', 'mc', 'md', 'ms', 'fv', 'vd', 'vw', 'vh'];
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          if (forceFull || prevUiState[k] !== cur[k]) {
            delta[k] = cur[k];
            prevUiState[k] = cur[k];
            changed = true;
          }
        }
        if (!changed) return;
        pushReplayTuple([5, nextReplayDt(), delta]);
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
        pushReplayTuple([6, nextReplayDt(nowP), s1000, ox10, oy10]);
      } catch (_) {}
    }

    function markViewAndDepth(info) {
      activeSec = info.secId;
      activeMainIdx = info.idx;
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

      var pct = info.total > 1 ? Math.round((info.idx / (info.total - 1)) * 100) : 100;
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
      if (info.nestedEl && info.el) {
        var sRect = info.el.getBoundingClientRect();
        var nRect = info.nestedEl.getBoundingClientRect();
        if (sRect.height > 0) {
          yRel = clamp01((nRect.top + nRect.height * 0.5 - sRect.top) / sRect.height);
        }
        if (info.nestedTotal > 1 && info.nestedIdx >= 0) {
          xPct = clamp01(info.nestedIdx / (info.nestedTotal - 1));
        }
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
      var info = getActiveSlideInfo();
      var geom = computeStopGeometry(info);
      stopAnchor = {
        sec: info.secId,
        xPct: geom.xPct,
        yDocPct: geom.yDocPct,
        ni: info.nestedIdx,
        at: nowP,
      };
    }

    function onMainSlideTransition() {
      try {
        var nowP = performance.now();
        lastInputPerf = nowP;
        commitDwellSlice(nowP);
        finalizeStop(nowP);
        activeVideoStr = '';
        var info = getActiveSlideInfo();
        markViewAndDepth(info);
        beginStopForCurrent(nowP);
        pushReplayState(false);
      } catch (_) {}
    }

    function onNestedSlideTransition() {
      try {
        var nowP = performance.now();
        lastInputPerf = nowP;
        finalizeStop(nowP);
        beginStopForCurrent(nowP);
        pushReplayState(false);
      } catch (_) {}
    }

    function onSwiperLiveProgress() {
      try {
        var nowP = performance.now();
        if (nowP - lastSwiperProgPerf < 55) return;
        lastSwiperProgPerf = nowP;
        pushReplayState(false);
      } catch (_) {}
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
        var minGapMs = phase === 2 ? 16 : 34;
        var minDist10k = phase === 2 ? 10 : 28;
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
      pushReplayTuple([3, nextReplayDt(nowP), phase, x10k, y10k]);
    }

    function attachDomAndMediaObservers() {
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

      try {
        var videos = d.querySelectorAll('video');
        for (var vIdx = 0; vIdx < videos.length; vIdx++) {
          (function (vid) {
            var syncVid = function () {
              try {
                var src = toRelAsset(vid.getAttribute('src') || vid.currentSrc || '');
                if (!src) return;
                activeVideoStr =
                  src + '|' + (vid.paused ? '0' : '1') + '|' + (vid.currentTime || 0).toFixed(2);
                pushReplayState(false);
              } catch (_) {}
            };
            vid.addEventListener('play', syncVid);
            vid.addEventListener('pause', syncVid);
            vid.addEventListener('seeked', syncVid);
            vid.addEventListener('ended', syncVid);
          })(videos[vIdx]);
        }
      } catch (_) {}

      try {
        var paper = d.querySelector('#m .modal-paper');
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
          var watchIds = ['loader-wrapper', 'overlay', 'music-control', 'fullView', 'imgFull', 'm'];
          for (var k = 0; k < watchIds.length; k++) {
            var node = d.getElementById(watchIds[k]);
            if (node) {
              mo.observe(node, {
                attributes: true,
                attributeFilter: ['style', 'class', 'src'],
                childList: watchIds[k] === 'music-control',
              });
            }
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

    function attachListeners() {
      attachDomAndMediaObservers();

      d.addEventListener(
        'click',
        function (e) {
          try {
            var nowP = performance.now();
            lastInputPerf = nowP;
            var info = getActiveSlideInfo();
            var rect = info.el
              ? info.el.getBoundingClientRect()
              : { left: 0, top: 0, width: w.innerWidth || 1, height: w.innerHeight || 1 };
            var rw = rect.width || w.innerWidth || 1;
            var rh = rect.height || w.innerHeight || 1;
            var xPct = Number(clamp01((e.clientX - rect.left) / rw).toFixed(4));
            var yRel = Number(clamp01((e.clientY - rect.top) / rh).toFixed(4));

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
                ni: info.nestedIdx,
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
              4,
              nextReplayDt(nowP),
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

      // Multi-touch pinch capture (2 fingers)
      d.addEventListener(
        'touchstart',
        function (e) {
          try {
            if (e.touches && e.touches.length >= 2) {
              inPinch = true;
              isDown = false;
              var nowP = performance.now();
              var p1 = toVis10k(e.touches[0].clientX, e.touches[0].clientY);
              var p2 = toVis10k(e.touches[1].clientX, e.touches[1].clientY);
              lastPinchPerf = nowP;
              pushReplayTuple([3, nextReplayDt(nowP), 4, p1[0], p1[1], p2[0], p2[1]]);
              recordZoomIfChanged(true);
            }
          } catch (_) {}
        },
        { passive: true }
      );

      d.addEventListener(
        'touchmove',
        function (e) {
          try {
            if (e.touches && e.touches.length >= 2) {
              inPinch = true;
              var nowP = performance.now();
              if (nowP - lastPinchPerf >= 24) {
                lastPinchPerf = nowP;
                var p1 = toVis10k(e.touches[0].clientX, e.touches[0].clientY);
                var p2 = toVis10k(e.touches[1].clientX, e.touches[1].clientY);
                pushReplayTuple([3, nextReplayDt(nowP), 4, p1[0], p1[1], p2[0], p2[1]]);
              }
              recordZoomIfChanged(false);
            }
          } catch (_) {}
        },
        { passive: true }
      );

      d.addEventListener(
        'touchend',
        function (e) {
          try {
            if (inPinch && (!e.touches || e.touches.length < 2)) {
              inPinch = false;
              recordZoomIfChanged(true);
            }
          } catch (_) {}
        },
        { passive: true }
      );

      if (w.PointerEvent) {
        d.addEventListener(
          'pointerdown',
          function (e) {
            try {
              if (inPinch) return;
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
              if (inPinch) return;
              if (isDown && activePtrId !== null && e.pointerId !== activePtrId) return;
              var list =
                isDown && typeof e.getCoalescedEvents === 'function'
                  ? e.getCoalescedEvents()
                  : null;
              if (list && list.length > 1) {
                for (var i = 0; i < list.length; i++) {
                  var ce = list[i];
                  var tp = ce.timeStamp && ce.timeStamp > 0 ? ce.timeStamp : performance.now();
                  emitStrokePoint(2, ce.clientX, ce.clientY, tp, false);
                }
              } else {
                emitStrokePoint(isDown ? 2 : 0, e.clientX, e.clientY, performance.now(), false);
              }
            } catch (_) {}
          },
          { passive: true }
        );

        var onPtrEnd = function (e) {
          try {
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
          'touchstart',
          function (e) {
            try {
              if (!inPinch && e.touches && e.touches.length === 1) {
                isDown = true;
                emitStrokePoint(1, e.touches[0].clientX, e.touches[0].clientY, performance.now(), true);
              }
            } catch (_) {}
          },
          { passive: true }
        );
        d.addEventListener(
          'touchmove',
          function (e) {
            try {
              if (!inPinch && e.touches && e.touches.length === 1) {
                emitStrokePoint(2, e.touches[0].clientX, e.touches[0].clientY, performance.now(), false);
              }
            } catch (_) {}
          },
          { passive: true }
        );
        d.addEventListener(
          'touchend',
          function (e) {
            try {
              if (isDown) {
                isDown = false;
                var t = (e.changedTouches && e.changedTouches[0]) || null;
                if (t) emitStrokePoint(3, t.clientX, t.clientY, performance.now(), true);
              }
            } catch (_) {}
          },
          { passive: true }
        );
        d.addEventListener(
          'mousemove',
          function (e) {
            try {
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
        } catch (_) {}
      });
    }

    function hookSwipers(attempt) {
      try {
        var mainSw = getMainSwiper();
        if (!mainSw) {
          if (attempt < 30) {
            setTimeout(function () {
              hookSwipers(attempt + 1);
            }, 200);
          }
          return;
        }
        if (!mainSw.__ob) {
          mainSw.__ob = 1;
          mainSw.on('slideChange', onMainSlideTransition);
          mainSw.on('slideChangeTransitionEnd', onMainSlideTransition);
          mainSw.on('progress', onSwiperLiveProgress);
        }
        var nestedNodes = d.querySelectorAll('.nestedSwiper');
        for (var i = 0; i < nestedNodes.length; i++) {
          var nsw = nestedNodes[i].swiper;
          if (nsw && !nsw.__ob) {
            nsw.__ob = 1;
            nsw.on('slideChange', onNestedSlideTransition);
            nsw.on('transitionEnd', onNestedSlideTransition);
            nsw.on('progress', onSwiperLiveProgress);
          }
        }
      } catch (_) {}
    }

    function attachIntersectionObserver() {
      try {
        if (typeof IntersectionObserver !== 'function') return;
        var rootEl = d.querySelector('.mainSwiper') || null;
        var io = new IntersectionObserver(
          function (entries) {
            for (var i = 0; i < entries.length; i++) {
              var en = entries[i];
              if (en.isIntersecting && en.intersectionRatio >= 0.5 && en.target && en.target.id) {
                var secId = en.target.id;
                lastPos.sec = secId;
                if (!viewedOnce[secId]) {
                  viewedOnce[secId] = 1;
                  pendingViews.push(secId);
                  pendingEvents.push({
                    event: 'view',
                    section: secId,
                    t: Date.now() - startedEpoch,
                  });
                  hasDirtyData = true;
                }
                io.unobserve(en.target);
              }
            }
          },
          { root: rootEl, threshold: 0.5 }
        );
        var slides = getMainSlides();
        for (var j = 0; j < slides.length; j++) {
          io.observe(slides[j]);
        }
      } catch (_) {}
    }

    function boot() {
      computeFp().then(function (resolvedFp) {
        try {
          fpVal = resolvedFp;
          var info = getActiveSlideInfo();
          markViewAndDepth(info);
          beginStopForCurrent(performance.now());
          pushReplayState(true);
          recordZoomIfChanged(true);

          var theme =
            w.matchMedia && w.matchMedia('(prefers-color-scheme: light)').matches
              ? 'light'
              : 'dark';
          var scr = (w.screen ? w.screen.width : 0) + 'x' + (w.screen ? w.screen.height : 0);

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

          pendingEvents = [];
          hasDirtyData = false;

          attachListeners();
          attachIntersectionObserver();
          hookSwipers(0);
          setInterval(function () {
            flushBatch(false);
          }, 3500);
        } catch (_) {}
      });
    }

    if (d.readyState === 'loading') {
      d.addEventListener('DOMContentLoaded', function () {
        setTimeout(boot, 60);
      });
    } else {
      setTimeout(boot, 60);
    }
  } catch (_) {}
})();
