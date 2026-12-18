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
    var startedEpoch = Date.now();
    var startedPerf = performance.now();

    function clamp01(v) {
      return v < 0 ? 0 : v > 1 ? 1 : v;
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
    var lastMovePerf = 0;
    var prevPxX = null;
    var prevPxY = null;
    var prevNormX = 500;
    var prevNormY = 500;
    var wCount = 0;
    var wMean = 0;
    var wM2 = 0;
    var lastUiSnap = '';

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
      var nestedIdx = nestedSw && typeof nestedSw.activeIndex === 'number' ? nestedSw.activeIndex : -1;
      var nestedTotal = nestedSw && nestedSw.slides ? nestedSw.slides.length : 0;
      return {
        slides: slides,
        total: total,
        idx: idx,
        el: el,
        secId: secId,
        nestedEl: nestedEl,
        nestedSw: nestedSw,
        nestedIdx: nestedIdx,
        nestedTotal: nestedTotal,
      };
    }

    function getUiFlags() {
      var flags = 0;
      var ov = d.getElementById('overlay');
      if (!ov || ov.classList.contains('hide-overlay') || ov.style.display === 'none') {
        flags |= 1;
      }
      var mod = d.getElementById('m');
      if (mod && (mod.classList.contains('open') || mod.style.display === 'flex')) {
        flags |= 2;
      }
      var fv = d.getElementById('fullView');
      if (fv && fv.style.display === 'flex') {
        flags |= 4;
      }
      return flags;
    }

    function pushReplayState(force) {
      var info = getActiveSlideInfo();
      var flags = getUiFlags();
      var snap = info.idx + ':' + info.nestedIdx + ':' + flags;
      if (!force && snap === lastUiSnap) return;
      lastUiSnap = snap;
      var nowP = performance.now();
      var dt = Math.max(0, Math.round(nowP - lastReplayPerf));
      lastReplayPerf = nowP;
      if (pendingReplay.length < 180) {
        pendingReplay.push([2, dt, info.idx, info.nestedIdx, flags]);
        hasDirtyData = true;
      }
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
            replay: pendingReplay.splice(0, 160),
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

    function attachAudioHeartbeat() {
      try {
        var audios = d.querySelectorAll('audio');
        for (var i = 0; i < audios.length; i++) {
          (function (a) {
            if (!a.paused && !a.ended) audioAlive = true;
            a.addEventListener('play', function () {
              audioAlive = true;
            });
            a.addEventListener('pause', function () {
              audioAlive = false;
            });
            a.addEventListener('ended', function () {
              audioAlive = false;
            });
          })(audios[i]);
        }
      } catch (_) {}
    }

    function attachListeners() {
      attachAudioHeartbeat();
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
            lastPos.x = xPct;
            lastPos.y = yRel;
            lastPos.sec = info.secId;

            if (pendingClicks.length < 120) {
              pendingClicks.push({
                xPct: xPct,
                yDocPct: yRel,
                sec: info.secId,
                secYPct: yRel,
                ni: info.nestedIdx,
                t: Date.now() - startedEpoch,
              });
            }

            var dt = Math.max(0, Math.round(nowP - lastReplayPerf));
            lastReplayPerf = nowP;
            var xNorm = Math.round(clamp01(e.clientX / (w.innerWidth || 1)) * 1000);
            var yNorm = Math.round(clamp01(e.clientY / (w.innerHeight || 1)) * 1000);
            prevNormX = xNorm;
            prevNormY = yNorm;
            if (pendingReplay.length < 180) {
              pendingReplay.push([1, dt, xNorm, yNorm, info.secId]);
            }
            hasDirtyData = true;
            setTimeout(function () {
              try {
                pushReplayState(false);
              } catch (_) {}
            }, 140);
          } catch (_) {}
        },
        true
      );

      var onPointerSample = function (clientX, clientY) {
        var nowP = performance.now();
        if (nowP - lastMovePerf < 100) return;
        var dtMove = lastMovePerf > 0 ? nowP - lastMovePerf : 100;
        lastMovePerf = nowP;
        lastInputPerf = nowP;

        if (prevPxX !== null && dtMove > 0 && dtMove < 2500) {
          var dist = Math.hypot(clientX - prevPxX, clientY - prevPxY);
          var speed = dist / dtMove;
          wCount += 1;
          var delta = speed - wMean;
          wMean += delta / wCount;
          wM2 += delta * (speed - wMean);
        }
        prevPxX = clientX;
        prevPxY = clientY;

        var rx = clamp01(clientX / (w.innerWidth || 1));
        var ry = clamp01(clientY / (w.innerHeight || 1));
        lastPos.x = Number(rx.toFixed(4));
        lastPos.y = Number(ry.toFixed(4));
        lastPos.sec = activeSec;

        var nx = Math.round(rx * 1000);
        var ny = Math.round(ry * 1000);
        var dx = nx - prevNormX;
        var dy = ny - prevNormY;
        if (dx === 0 && dy === 0) return;
        prevNormX = nx;
        prevNormY = ny;

        var dtFrame = Math.max(0, Math.round(nowP - lastReplayPerf));
        lastReplayPerf = nowP;
        if (pendingReplay.length < 180) {
          pendingReplay.push([0, dtFrame, dx, dy]);
          hasDirtyData = true;
        }
      };

      d.addEventListener(
        'pointermove',
        function (e) {
          try {
            onPointerSample(e.clientX, e.clientY);
          } catch (_) {}
        },
        { passive: true }
      );

      d.addEventListener(
        'mousemove',
        function (e) {
          try {
            onPointerSample(e.clientX, e.clientY);
          } catch (_) {}
        },
        { passive: true }
      );

      d.addEventListener(
        'touchmove',
        function (e) {
          try {
            if (e.touches && e.touches[0]) {
              onPointerSample(e.touches[0].clientX, e.touches[0].clientY);
            }
          } catch (_) {}
        },
        { passive: true }
      );

      d.addEventListener('visibilitychange', function () {
        try {
          var nowP = performance.now();
          if (d.visibilityState === 'hidden') {
            flushBatch(true);
            dwellAnchor = 0;
            beginAway();
          } else {
            finishAway(false);
            lastInputPerf = nowP;
            dwellAnchor = nowP;
            beginStopForCurrent(nowP);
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
        }
        var nestedNodes = d.querySelectorAll('.nestedSwiper');
        for (var i = 0; i < nestedNodes.length; i++) {
          var nsw = nestedNodes[i].swiper;
          if (nsw && !nsw.__ob) {
            nsw.__ob = 1;
            nsw.on('slideChange', onNestedSlideTransition);
            nsw.on('transitionEnd', onNestedSlideTransition);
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
                replay: pendingReplay.splice(0, 32),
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
          }, 4000);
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
