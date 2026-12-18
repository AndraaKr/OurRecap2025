(function () {
  'use strict';

  const SLIDE_META = {
    slide1: '01 · Hero 2025 Recap',
    'slide-stat-intro': '02 · Good or Bad Year?',
    'slide-stat-sad': '03 · Nangis Momen',
    'slide-stat-angry': '04 · Stress Momen',
    'slide-stat-happy': '05 · Bahagia Momen',
    'sec-03b': '06 · Intro Bahagia',
    'sec-01': '07 · Roblox Era',
    'sec-02': '08 · Main Billiard',
    'sec-03': '09 · Ice Skating',
    'sec-04': '10 · K3 Mart',
    'sec-05': '11 · Ejji Coffee',
    'sec-06': '12 · Karnaval',
    'sec-07': '13 · Nugaspace',
    'sec-11b': '14 · Intro Penutup',
    'sec-08': '15 · A Message (Amplop)',
    'closing-slide': '16 · Happy New Year 2026',
  };

  const state = {
    range: 'all',
    hideInternal: true,
    hideBot: true,
    tab: 'overview',
    data: null,
    map: null,
    mapLayer: null,
    es: null,
    online: [],
    offline: [],
    liveMeta: new Map(),
    offlineMap: new Map(),
    hmMode: 'both',
    hmViewport: 'mobile',
    hmSlideIdx: 0,
    hmShowAway: true,
    hmCustomBg: '',
    replay: {
      sid: '',
      session: null,
      timeline: [],
      awayRanges: [],
      durationMs: 0,
      curMs: 0,
      playing: false,
      speed: 1,
      skipIdle: true,
      rafId: 0,
      lastTick: 0,
      ripples: [],
      trail: [],
      activeSec: 'slide1',
    },
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function slideLabel(id) {
    return SLIDE_META[id] || id || '-';
  }

  function relTime(epochMs) {
    if (!epochMs) return '-';
    const diffSec = Math.max(0, Math.round((Date.now() - epochMs) / 1000));
    if (diffSec < 60) return `${diffSec}d lalu`;
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m lalu`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}j lalu`;
    return `${Math.floor(diffSec / 86400)}h lalu`;
  }

  function fmtClock(ms) {
    const totalSec = Math.max(0, Math.floor((ms || 0) / 1000));
    const mm = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const ss = String(totalSec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function fmtAwayClock(totalSec) {
    const s = Math.max(0, Math.floor(Number(totalSec) || 0));
    if (s < 60) return `${s}d`;
    const m = Math.floor(s / 60);
    if (m < 60) {
      const rem = String(s % 60).padStart(2, '0');
      return `${m}m ${rem}d`;
    }
    const h = Math.floor(m / 60);
    const remM = String(m % 60).padStart(2, '0');
    return `${h}j ${remM}m`;
  }

  function wxText(wx) {
    if (!wx || typeof wx.temp !== 'number') return '-';
    const c = Number(wx.code) || 0;
    let icon = '☀️';
    let desc = 'Cerah';
    if (c >= 1 && c <= 3) {
      icon = '⛅';
      desc = 'Berawan';
    } else if (c === 45 || c === 48) {
      icon = '🌫️';
      desc = 'Berkabut';
    } else if (c >= 51 && c <= 67) {
      icon = '🌧️';
      desc = 'Hujan';
    } else if (c >= 71 && c <= 77) {
      icon = '❄️';
      desc = 'Salju';
    } else if (c >= 80 && c <= 82) {
      icon = '🌦️';
      desc = 'Hujan Lokal';
    } else if (c >= 95) {
      icon = '⛈️';
      desc = 'Badai Petir';
    } else if (!wx.isDay) {
      icon = '🌙';
    }
    return `${icon} ${wx.temp}°C · ${desc}`;
  }

  function isThisDeviceInternal() {
    try {
      if (localStorage.getItem('internal') === '1') return true;
    } catch (_) {}
    return /(?:^|;\s*)internal=1(?:;|$)/.test(document.cookie || '');
  }

  function buildScaffold() {
    const root = document.getElementById('app');
    const slideOpts = Object.keys(SLIDE_META)
      .map((id, idx) => `<option value="${idx}">${esc(SLIDE_META[id])} (#${esc(id)})</option>`)
      .join('');

    root.innerHTML = `
      <div class="shell">
        <header id="live" class="topbar">
          <div class="brand-wrap">
            <div class="brand-title">OurRecap 2025 · Panel</div>
            <div id="live-pill" class="live-pill idle">
              <span class="live-dot"></span>
              <span id="live-summary">0 sedang online</span>
            </div>
          </div>
          <div class="controls">
            <button id="tog-internal" class="chip-toggle active" type="button">Sembunyikan Internal</button>
            <button id="tog-bot" class="chip-toggle active" type="button">Sembunyikan Bot</button>
            <select id="sel-range" class="sel-ctrl">
              <option value="24h">24 Jam</option>
              <option value="7d">7 Hari</option>
              <option value="30d">30 Hari</option>
              <option value="all" selected>Semua Waktu</option>
            </select>
            <button id="btn-mark-internal" class="btn-ctrl" type="button"></button>
            <button id="btn-refresh" class="btn-ctrl" type="button">↻ Muat Ulang</button>
            <button id="btn-clear-all" class="btn-ctrl btn-danger" type="button">🗑 Hapus Semua</button>
          </div>
        </header>

        <div id="live-strip" class="live-strip"></div>

        <section class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Total Buka</div>
            <div id="kpi-opens" class="kpi-val">0</div>
            <div class="kpi-sub">Sesi sesuai filter aktif</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Pengunjung Unik</div>
            <div id="kpi-unique" class="kpi-val">0</div>
            <div class="kpi-sub">Berdasarkan fingerprint</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Rata-Rata Depth &amp; Skor</div>
            <div id="kpi-depth" class="kpi-val">0%</div>
            <div id="kpi-score" class="kpi-sub">Engagement rata-rata: 0/100</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Top Section</div>
            <div id="kpi-top" class="kpi-val" style="font-size:1.25rem">-</div>
            <div id="kpi-top-sub" class="kpi-sub">0 pembaca</div>
          </div>
        </section>

        <nav class="tabs">
          <button class="tab-btn active" data-tab="overview" type="button">Ringkasan, Peta &amp; Kunjungan</button>
          <button class="tab-btn" data-tab="heatmap" type="button">Heatmap Visual</button>
          <button class="tab-btn" data-tab="replay" type="button">Session Replay</button>
        </nav>

        <div id="pane-overview" class="tab-pane active">
          <div class="two-col">
            <div class="panel-card">
              <div class="panel-head">
                <div class="panel-title">Peta Lokasi Pengunjung (OpenStreetMap)</div>
                <span id="map-count" class="v-sub">0 titik koordinat</span>
              </div>
              <div id="map-box"></div>
            </div>
            <div class="panel-card">
              <div class="panel-head">
                <div class="panel-title">Dwell Time Aktif per Slide</div>
                <span class="v-sub">Rata-rata detik baca (tab aktif)</span>
              </div>
              <div id="dwell-chart" class="dwell-list"></div>
            </div>
          </div>

          <div class="panel-card">
            <div class="panel-head">
              <div class="panel-title">Daftar Kunjungan Terbaru</div>
              <span id="visits-count" class="v-sub">0 sesi</span>
            </div>
            <div id="visits-box" class="visits-list"></div>
          </div>
        </div>

        <div id="pane-heatmap" class="tab-pane">
          <div class="panel-card">
            <div class="stage-toolbar">
              <div class="controls">
                <select id="hm-slide" class="sel-ctrl">${slideOpts}</select>
                <button id="hm-prev" class="btn-ctrl" type="button">◀ Slide</button>
                <button id="hm-next" class="btn-ctrl" type="button">Slide ▶</button>
                <select id="hm-mode" class="sel-ctrl">
                  <option value="both">Klik + Scroll-Stop (&gt;1d)</option>
                  <option value="clicks">Hanya Klik</option>
                  <option value="stops">Hanya Scroll-Stop (&gt;1d)</option>
                </select>
                <select id="hm-vp" class="sel-ctrl">
                  <option value="mobile">Viewport Mobile (390×844)</option>
                  <option value="desktop">Viewport Desktop (1280×720)</option>
                </select>
              </div>
              <div class="controls">
                <label class="btn-ctrl" style="cursor:pointer">
                  Unggah Screenshot Statis (Opsional)
                  <input id="hm-bg-file" type="file" accept="image/*" style="display:none">
                </label>
                <button id="hm-clear-bg" class="btn-ctrl" type="button" style="display:none">Pakai Live Preview</button>
                <span id="hm-stats" class="v-sub">0 titik</span>
              </div>
            </div>
            <div class="hm-legend">
              <span class="hm-legend-item"><span class="hm-swatch hm-swatch-click"></span>Klik</span>
              <span class="hm-legend-item"><span class="hm-swatch hm-swatch-stop"></span>Scroll-stop (&gt;1d)</span>
              <span id="hm-legend-away" class="hm-legend-item"><span class="hm-swatch hm-swatch-away"></span>di luar tab</span>
              <label class="hm-legend-toggle">
                <input id="hm-away-cb" type="checkbox" checked style="accent-color:#5b8cff">
                Tampilkan aktivitas di luar tab
              </label>
            </div>
            <div class="stage-wrap">
              <div id="hm-stage" class="device-stage">
                <iframe id="hm-iframe" class="stage-iframe" src="about:blank"></iframe>
                <img id="hm-bg-img" class="stage-bg-img" alt="">
                <canvas id="hm-canvas" class="stage-canvas"></canvas>
              </div>
            </div>
          </div>
        </div>

        <div id="pane-replay" class="tab-pane">
          <div class="panel-card">
            <div class="panel-head">
              <div>
                <div id="rp-title" class="panel-title">Session Replay Player</div>
                <div id="rp-meta" class="v-sub">Pilih tombol "▶ Replay" pada daftar kunjungan untuk memutar rekaman sesi.</div>
              </div>
              <div class="controls">
                <div id="rp-detail-chips" class="detail-chips" style="display:none">
                  <span class="detail-chip">Total di luar tab: <strong id="rp-chip-away-total">0d</strong></span>
                  <span class="detail-chip">Jumlah keluar tab: <strong id="rp-chip-away-count">0×</strong></span>
                </div>
                <span id="rp-sec-badge" class="badge">Slide: -</span>
              </div>
            </div>

            <div class="stage-wrap">
              <div id="rp-stage" class="device-stage">
                <iframe id="rp-iframe" class="stage-iframe" src="about:blank"></iframe>
                <canvas id="rp-canvas" class="stage-canvas"></canvas>
              </div>
            </div>

            <div class="replay-bar">
              <button id="rp-play" class="btn-ctrl btn-primary" type="button">▶ Play</button>
              <span id="rp-time" class="v-sub" style="min-width:92px;font-variant-numeric:tabular-nums">00:00 / 00:00</span>
              <div class="seek-wrap">
                <div id="rp-away-layer" class="replay-away-layer"></div>
                <input id="rp-seek" class="seek-input" type="range" min="0" max="1000" value="0">
              </div>
              <select id="rp-speed" class="sel-ctrl">
                <option value="0.5">0.5x</option>
                <option value="1" selected>1x</option>
                <option value="2">2x</option>
                <option value="4">4x</option>
              </select>
              <label class="chip-toggle active" id="rp-skip-wrap">
                <input id="rp-skip" type="checkbox" checked style="display:none">
                Lewati jeda
              </label>
            </div>
          </div>
        </div>
      </div>
    `;

    syncInternalBtnLabel();
    bindUiEvents();
    initMap();
  }

  function syncInternalBtnLabel() {
    const btn = document.getElementById('btn-mark-internal');
    if (!btn) return;
    if (isThisDeviceInternal()) {
      btn.textContent = '✓ Perangkat Ini Internal';
      btn.classList.add('active');
    } else {
      btn.textContent = 'Tandai Perangkat Ini Internal';
      btn.classList.remove('active');
    }
  }

  function switchTab(tabName) {
    state.tab = tabName;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-pane').forEach((p) => {
      p.classList.toggle('active', p.id === `pane-${tabName}`);
    });
    if (tabName === 'overview' && state.map) {
      setTimeout(() => state.map.invalidateSize(), 60);
    }
    if (tabName === 'heatmap') {
      ensurePreviewIframe('hm-iframe', () => syncHeatmapStage());
      syncHeatmapStage();
    }
    if (tabName === 'replay') {
      ensurePreviewIframe('rp-iframe', () => applyReplayFrameAt(state.replay.curMs));
    }
  }

  function bindUiEvents() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('tog-internal').addEventListener('click', (e) => {
      state.hideInternal = !state.hideInternal;
      e.currentTarget.classList.toggle('active', state.hideInternal);
      loadOverview();
      restartLiveStream();
    });

    document.getElementById('tog-bot').addEventListener('click', (e) => {
      state.hideBot = !state.hideBot;
      e.currentTarget.classList.toggle('active', state.hideBot);
      loadOverview();
      restartLiveStream();
    });

    document.getElementById('sel-range').addEventListener('change', (e) => {
      state.range = e.target.value;
      loadOverview();
    });

    document.getElementById('btn-mark-internal').addEventListener('click', () => {
      try {
        localStorage.setItem('internal', '1');
      } catch (_) {}
      document.cookie = 'internal=1; path=/; max-age=31536000; SameSite=Lax';
      syncInternalBtnLabel();
    });

    document.getElementById('btn-refresh').addEventListener('click', () => loadOverview());

    document.getElementById('btn-clear-all').addEventListener('click', () => deleteAllData());

    document.getElementById('hm-slide').addEventListener('change', (e) => {
      state.hmSlideIdx = Number(e.target.value) || 0;
      syncHeatmapStage();
    });

    document.getElementById('hm-prev').addEventListener('click', () => {
      state.hmSlideIdx = Math.max(0, state.hmSlideIdx - 1);
      document.getElementById('hm-slide').value = String(state.hmSlideIdx);
      syncHeatmapStage();
    });

    document.getElementById('hm-next').addEventListener('click', () => {
      const maxIdx = Object.keys(SLIDE_META).length - 1;
      state.hmSlideIdx = Math.min(maxIdx, state.hmSlideIdx + 1);
      document.getElementById('hm-slide').value = String(state.hmSlideIdx);
      syncHeatmapStage();
    });

    document.getElementById('hm-mode').addEventListener('change', (e) => {
      state.hmMode = e.target.value;
      drawHeatmapCanvas();
    });

    document.getElementById('hm-vp').addEventListener('change', (e) => {
      state.hmViewport = e.target.value;
      syncHeatmapStage();
    });

    document.getElementById('hm-away-cb').addEventListener('change', (e) => {
      state.hmShowAway = e.target.checked;
      const leg = document.getElementById('hm-legend-away');
      if (leg) leg.classList.toggle('dimmed', !state.hmShowAway);
      drawHeatmapCanvas();
    });

    document.getElementById('hm-bg-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.hmCustomBg = String(reader.result || '');
        document.getElementById('hm-clear-bg').style.display = 'inline-flex';
        syncHeatmapStage();
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('hm-clear-bg').addEventListener('click', () => {
      state.hmCustomBg = '';
      document.getElementById('hm-clear-bg').style.display = 'none';
      syncHeatmapStage();
    });

    document.getElementById('rp-play').addEventListener('click', () => toggleReplayPlay());

    document.getElementById('rp-seek').addEventListener('input', (e) => {
      const rp = state.replay;
      if (!rp.durationMs) return;
      const ratio = Number(e.target.value) / 1000;
      rp.curMs = Math.round(ratio * rp.durationMs);
      applyReplayFrameAt(rp.curMs);
    });

    document.getElementById('rp-speed').addEventListener('change', (e) => {
      state.replay.speed = Number(e.target.value) || 1;
    });

    document.getElementById('rp-skip-wrap').addEventListener('click', () => {
      state.replay.skipIdle = !state.replay.skipIdle;
      document.getElementById('rp-skip-wrap').classList.toggle('active', state.replay.skipIdle);
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        stopLiveStream();
      } else {
        restartLiveStream();
      }
    });
  }

  function initMap() {
    if (typeof window.L === 'undefined') return;
    const mapEl = document.getElementById('map-box');
    state.map = window.L.map(mapEl, { zoomControl: true }).setView([-2.5, 117.5], 4);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap',
    }).addTo(state.map);
    state.mapLayer = window.L.layerGroup().addTo(state.map);
  }

  async function loadOverview() {
    const qs = new URLSearchParams({
      action: 'overview',
      range: state.range,
      hideInternal: state.hideInternal ? '1' : '0',
      hideBot: state.hideBot ? '1' : '0',
    });

    try {
      const res = await fetch(`/api/admin-data?${qs.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) return;
      state.data = await res.json();
      renderOverview();
      if (state.tab === 'heatmap') {
        drawHeatmapCanvas();
      }
    } catch (_) {}
  }

  function renderOverview() {
    const d = state.data;
    if (!d) return;

    document.getElementById('kpi-opens').textContent = String(d.kpis.totalOpens || 0);
    document.getElementById('kpi-unique').textContent = String(d.kpis.uniqueVisitors || 0);
    document.getElementById('kpi-depth').textContent = `${d.kpis.avgDepth || 0}%`;
    document.getElementById('kpi-score').textContent = `Engagement rata-rata: ${d.kpis.avgEngagement || 0}/100`;

    const topId = d.kpis.topSection?.id || '-';
    document.getElementById('kpi-top').textContent = topId === '-' ? '-' : slideLabel(topId);
    document.getElementById('kpi-top-sub').textContent =
      topId === '-'
        ? 'Belum ada data'
        : `#${topId} · ${d.kpis.topSection.views} sesi (${d.kpis.topSection.pct}%)`;

    renderMap(d.mapPoints || []);
    renderDwellChart(d.dwellBySlide || []);
    renderVisits(d.visits || []);
  }

  function renderMap(points) {
    document.getElementById('map-count').textContent = `${points.length} titik lokasi`;
    if (!state.map || !state.mapLayer) return;
    state.mapLayer.clearLayers();

    const bounds = [];
    for (const pt of points) {
      if (!Number.isFinite(pt.lat) || !Number.isFinite(pt.lon)) continue;
      const radius = Math.min(22, 6 + Math.sqrt(pt.count || 1) * 3);
      const marker = window.L.circleMarker([pt.lat, pt.lon], {
        radius,
        color: '#eab308',
        weight: 2,
        fillColor: '#eab308',
        fillOpacity: 0.45,
      });
      marker.bindPopup(
        `<strong>${esc(pt.city)}</strong>${pt.country ? ` (${esc(pt.country)})` : ''}<br>` +
          `${pt.count} kunjungan · Aktif ${esc(relTime(pt.lastSeenAt))}`
      );
      marker.addTo(state.mapLayer);
      bounds.push([pt.lat, pt.lon]);
    }

    if (bounds.length === 1) {
      state.map.setView(bounds[0], 9);
    } else if (bounds.length > 1) {
      state.map.fitBounds(bounds, { padding: [28, 28], maxZoom: 10 });
    }
  }

  function renderDwellChart(rows) {
    const box = document.getElementById('dwell-chart');
    if (!rows.length) {
      box.innerHTML = '<div class="empty-note">Belum ada data dwell time.</div>';
      return;
    }
    const maxSec = Math.max(1, ...rows.map((r) => Number(r.avgDwellSec) || 0));
    box.innerHTML = rows
      .map((r) => {
        const avg = Number(r.avgDwellSec) || 0;
        const pct = Math.min(100, Math.round((avg / maxSec) * 100));
        return `
          <div class="dwell-row" title="#${esc(r.id)} · ${r.views} pembaca">
            <div class="dwell-sec-name"><code>#${esc(r.id)}</code> ${esc(slideLabel(r.id).replace(/^\d+\s·\s/, ''))}</div>
            <div class="dwell-bar-track">
              <div class="dwell-bar-fill" style="width:${pct}%"></div>
            </div>
            <div class="dwell-val">${avg}d (${r.views})</div>
          </div>
        `;
      })
      .join('');
  }

  function renderMockupHtml(deviceType, theme) {
    const lightCls = theme === 'light' ? ' light' : '';
    if (deviceType === 'tablet') {
      return `<div class="mockup"><div class="mockup-tablet${lightCls}"></div></div>`;
    }
    if (deviceType === 'desktop') {
      return `<div class="mockup"><div class="mockup-desktop${lightCls}"></div></div>`;
    }
    return `<div class="mockup"><div class="mockup-phone${lightCls}"></div></div>`;
  }

  function renderVisits(visits) {
    document.getElementById('visits-count').textContent = `${visits.length} sesi ditampilkan`;
    const box = document.getElementById('visits-box');
    if (!visits.length) {
      box.innerHTML = '<div class="empty-note">Belum ada kunjungan yang cocok dengan filter saat ini.</div>';
      return;
    }

    box.innerHTML = visits
      .map((v) => {
        const placeText =
          v.placeLabel || v.city || v.region || v.country || 'Lokasi tidak diketahui';
        const retCls = v.visitNum > 1 ? ' badge-return' : '';
        const scoreCls =
          v.engagementScore >= 60 ? ' badge-score-hi' : v.engagementScore >= 30 ? ' badge-score-mid' : '';
        const segCount = Array.isArray(v.awaySegments) ? v.awaySegments.length : 0;
        const awayMs = Number(v.awayMs) || 0;
        const awayFooterHtml =
          segCount > 0 && awayMs > 3000
            ? `<div class="visit-away-footer">di luar tab: ${esc(fmtAwayClock(Math.round(awayMs / 1000)))} · ${segCount}×</div>`
            : '';

        return `
          <div class="visit-row">
            ${renderMockupHtml(v.deviceType, v.theme)}
            <div class="v-main">
              <div class="v-city">
                <span>${esc(placeText)}</span>
                <span class="geo-note">(perkiraan IP)</span>
                ${v.isp ? `<span class="badge badge-isp">ISP: ${esc(v.isp)}</span>` : ''}
                <span class="badge${retCls}">Kunjungan ke-${Number(v.visitNum) || 1}</span>
                ${v.isInternal ? '<span class="badge">Internal</span>' : ''}
                ${v.isBot ? '<span class="badge">Bot</span>' : ''}
              </div>
              <div class="v-sub">
                ${esc(v.localTimeStr || '-')} · ${esc(relTime(v.openedAt))} · fp:${esc(v.fpShort)}
              </div>
              ${awayFooterHtml}
            </div>
            <div class="v-main">
              <div style="font-size:0.84rem;font-weight:600">${esc(v.deviceModel)}</div>
              <div class="v-sub">${esc(v.screen || '-')} · ${Number(v.dpr) || 1}x · ${esc(v.theme)}</div>
            </div>
            <div class="v-main">
              <div class="wx-box">${esc(wxText(v.weather))}</div>
              <div class="v-sub">
                <span class="badge${scoreCls}">Skor ${Number(v.engagementScore) || 0}</span>
                Depth ${Number(v.maxDepth) || 0}% · Dwell ${Number(v.totalDwellSec) || 0}d · #${esc(v.lastSection)}
              </div>
            </div>
            <div class="visit-actions">
              <button class="btn-ctrl btn-replay-open" data-sid="${esc(v.sid)}" type="button">▶ Replay</button>
              <button class="btn-ctrl btn-danger btn-del-visit" data-sid="${esc(v.sid)}" type="button" title="Hapus kunjungan ini">🗑</button>
            </div>
          </div>
        `;
      })
      .join('');

    box.querySelectorAll('.btn-replay-open').forEach((btn) => {
      btn.addEventListener('click', () => openReplayForSid(btn.dataset.sid));
    });

    box.querySelectorAll('.btn-del-visit').forEach((btn) => {
      btn.addEventListener('click', () => deleteSingleVisit(btn.dataset.sid));
    });
  }

  async function deleteSingleVisit(sid) {
    if (!sid) return;
    if (!window.confirm('Hapus data kunjungan ini?')) return;
    try {
      const res = await fetch(`/api/admin-data?mode=session&sid=${encodeURIComponent(sid)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) return;
      if (state.replay.sid === sid) {
        pauseReplay();
        state.replay.sid = '';
        state.replay.timeline = [];
        state.replay.awayRanges = [];
        renderAwayTimelineBlocks();
        const chipsWrap = document.getElementById('rp-detail-chips');
        if (chipsWrap) chipsWrap.style.display = 'none';
        document.getElementById('rp-meta').textContent = 'Sesi ini telah dihapus.';
      }
      state.offlineMap.delete(sid);
      state.liveMeta.delete(sid);
      await loadOverview();
    } catch (_) {}
  }

  async function deleteAllData() {
    if (
      !window.confirm(
        'Hapus SEMUA data kunjungan, heatmap, dwell time, replay, dan reset hitungan "kunjungan ke-1"?'
      )
    ) {
      return;
    }
    try {
      const res = await fetch('/api/admin-data?mode=all', {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) return;
      pauseReplay();
      state.replay.sid = '';
      state.replay.timeline = [];
      state.replay.awayRanges = [];
      renderAwayTimelineBlocks();
      const chipsWrap = document.getElementById('rp-detail-chips');
      if (chipsWrap) chipsWrap.style.display = 'none';
      state.online = [];
      state.offline = [];
      state.offlineMap.clear();
      state.liveMeta.clear();
      renderLiveBanner();
      await loadOverview();
    } catch (_) {}
  }

  function ensurePreviewIframe(iframeId, onReady) {
    const ifr = document.getElementById(iframeId);
    if (!ifr) return;
    if (ifr.dataset.booted === '1') {
      preparePreviewDoc(ifr, true);
      if (onReady) onReady();
      return;
    }
    ifr.dataset.booted = '1';
    ifr.addEventListener('load', () => {
      preparePreviewDoc(ifr, iframeId === 'hm-iframe');
      if (onReady) onReady();
    });
    ifr.src = '/?admin=1';
  }

  function preparePreviewDoc(ifr, dismissOverlayImmediately) {
    try {
      const doc = ifr.contentDocument;
      if (!doc) return;
      doc.querySelectorAll('audio, video').forEach((m) => {
        try {
          m.muted = true;
          m.pause();
        } catch (_) {}
      });
      const loader = doc.getElementById('loader-wrapper');
      if (loader) {
        loader.classList.add('loader-hidden');
        loader.style.display = 'none';
      }
      if (dismissOverlayImmediately) {
        const ov = doc.getElementById('overlay');
        if (ov) {
          ov.classList.add('hide-overlay');
          ov.style.display = 'none';
        }
      }
    } catch (_) {}
  }

  function driveIframeToState(ifr, mainIdx, nestedIdx, uiFlags, speedMs) {
    try {
      const doc = ifr.contentDocument;
      if (!doc) return;
      preparePreviewDoc(ifr, false);

      const ov = doc.getElementById('overlay');
      if (ov) {
        const hideOv = (uiFlags & 1) === 1;
        ov.style.display = hideOv ? 'none' : 'flex';
        ov.classList.toggle('hide-overlay', hideOv);
      }

      const mod = doc.getElementById('m');
      if (mod) {
        const showMod = (uiFlags & 2) === 2;
        mod.style.display = showMod ? 'flex' : 'none';
        mod.classList.toggle('open', showMod);
      }

      const mainEl = doc.querySelector('.mainSwiper');
      const mainSw = mainEl && mainEl.swiper;
      if (mainSw && typeof mainSw.slideTo === 'function') {
        if (mainSw.activeIndex !== mainIdx) {
          mainSw.slideTo(mainIdx, speedMs);
        }
        const activeSlide = mainSw.slides && mainSw.slides[mainIdx];
        if (activeSlide && nestedIdx >= 0) {
          const nEl = activeSlide.querySelector('.nestedSwiper');
          const nSw = nEl && nEl.swiper;
          if (nSw && typeof nSw.slideTo === 'function' && nSw.activeIndex !== nestedIdx) {
            nSw.slideTo(nestedIdx, speedMs);
          }
        }
      }
    } catch (_) {}
  }

  function configureStageGeometry(stageEl, iframeEl, canvasEl, rawW, rawH, maxDisplayH) {
    const scale = Math.min(1, maxDisplayH / rawH, 920 / rawW);
    const dispW = Math.round(rawW * scale);
    const dispH = Math.round(rawH * scale);

    stageEl.style.width = `${dispW}px`;
    stageEl.style.height = `${dispH}px`;
    stageEl.classList.toggle('desktop-frame', rawW > 700);

    iframeEl.style.width = `${rawW}px`;
    iframeEl.style.height = `${rawH}px`;
    iframeEl.style.transform = `scale(${scale})`;

    canvasEl.width = dispW;
    canvasEl.height = dispH;
    return { dispW, dispH, scale };
  }

  function syncHeatmapStage() {
    const stage = document.getElementById('hm-stage');
    const ifr = document.getElementById('hm-iframe');
    const bgImg = document.getElementById('hm-bg-img');
    const canvas = document.getElementById('hm-canvas');
    if (!stage || !ifr || !canvas) return;

    const isDesktop = state.hmViewport === 'desktop';
    const rawW = isDesktop ? 1280 : 390;
    const rawH = isDesktop ? 720 : 844;
    configureStageGeometry(stage, ifr, canvas, rawW, rawH, 640);

    if (state.hmCustomBg) {
      bgImg.src = state.hmCustomBg;
      bgImg.style.display = 'block';
      ifr.style.visibility = 'hidden';
    } else {
      bgImg.style.display = 'none';
      ifr.style.visibility = 'visible';
      driveIframeToState(ifr, state.hmSlideIdx, -1, 1, 0);
    }

    drawHeatmapCanvas();
  }

  function renderThermalLayer(pts, w, h) {
    if (!pts.length) return null;
    const alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = w;
    alphaCanvas.height = h;
    const aCtx = alphaCanvas.getContext('2d');

    for (const p of pts) {
      const grad = aCtx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.radius);
      grad.addColorStop(0, `rgba(0,0,0,${p.weight})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      aCtx.fill();
    }

    const img = aCtx.getImageData(0, 0, w, h);
    const px = img.data;
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      if (a < 8) {
        px[i + 3] = 0;
        continue;
      }
      const t = a / 255;
      let r = 0;
      let g = 0;
      let b = 0;
      if (t < 0.25) {
        const k = t / 0.25;
        r = 0;
        g = Math.round(180 * k);
        b = 255;
      } else if (t < 0.55) {
        const k = (t - 0.25) / 0.3;
        r = Math.round(120 * k);
        g = 220;
        b = Math.round(255 * (1 - k));
      } else if (t < 0.8) {
        const k = (t - 0.55) / 0.25;
        r = Math.round(120 + 135 * k);
        g = Math.round(220 - 40 * k);
        b = 0;
      } else {
        const k = (t - 0.8) / 0.2;
        r = 255;
        g = Math.round(180 * (1 - k));
        b = 0;
      }
      px[i] = r;
      px[i + 1] = g;
      px[i + 2] = b;
      px[i + 3] = Math.min(215, Math.round(a * 0.88 + 30));
    }
    aCtx.putImageData(img, 0, 0);
    return alphaCanvas;
  }

  function drawHeatmapCanvas() {
    const canvas = document.getElementById('hm-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!state.data || !state.data.heatmap) return;
    const slideIds = Object.keys(SLIDE_META);
    const targetSec = slideIds[state.hmSlideIdx] || 'slide1';

    const clickPts = [];
    const stopPts = [];
    const awayPts = [];

    if (state.hmMode === 'both' || state.hmMode === 'clicks') {
      for (const c of state.data.heatmap.clicks || []) {
        if (c.sec !== targetSec) continue;
        clickPts.push({
          x: (Number(c.xPct) || 0.5) * w,
          y: (Number(c.secYPct ?? c.yDocPct) || 0.5) * h,
          weight: 0.75,
          radius: Math.round(Math.min(w, h) * 0.085),
        });
      }
    }

    if (state.hmShowAway) {
      for (const at of state.data.heatmap.awayTicks || []) {
        if (at.sec !== targetSec) continue;
        awayPts.push({
          x: (Number(at.x) || 0.5) * w,
          y: (Number(at.y) || 0.5) * h,
        });
      }
    }

    if (state.hmMode === 'both' || state.hmMode === 'stops') {
      for (const st of state.data.heatmap.scrollStops || []) {
        if (st.sec !== targetSec) continue;
        const secDur = Math.min(15, (Number(st.durMs) || 1000) / 1000);
        stopPts.push({
          x: (Number(st.xPct) || 0.5) * w,
          y: (Number(st.secYPct ?? st.yDocPct) || 0.5) * h,
          weight: Math.min(1, 0.35 + secDur * 0.06),
          radius: Math.round(Math.min(w, h) * 0.13),
        });
      }
    }

    document.getElementById('hm-stats').textContent =
      `#${targetSec}: ${clickPts.length} klik · ${awayPts.length} di luar tab · ${stopPts.length} scroll-stop (>1d)`;

    // 1) Clicks layer
    const clickLayer = renderThermalLayer(clickPts, w, h);
    if (clickLayer) ctx.drawImage(clickLayer, 0, 0);

    // 2) Away ticks layer (AFTER clicks, BELOW scroll-stops)
    if (awayPts.length) {
      ctx.save();
      ctx.fillStyle = 'rgba(91,140,255,.22)';
      for (const p of awayPts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3) Scroll-stop layer
    const stopLayer = renderThermalLayer(stopPts, w, h);
    if (stopLayer) ctx.drawImage(stopLayer, 0, 0);
  }

  async function openReplayForSid(sid) {
    if (!sid) return;
    pauseReplay();
    switchTab('replay');

    document.getElementById('rp-meta').textContent = 'Memuat data rekaman sesi...';
    const qs = new URLSearchParams({
      action: 'replay',
      sid,
      hideInternal: state.hideInternal ? '1' : '0',
      hideBot: state.hideBot ? '1' : '0',
    });

    try {
      const res = await fetch(`/api/admin-data?${qs.toString()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        document.getElementById('rp-meta').textContent = 'Rekaman tidak ditemukan atau difilter.';
        return;
      }
      const payload = await res.json();
      setupReplaySession(payload.session, payload.frames || []);
    } catch (_) {
      document.getElementById('rp-meta').textContent = 'Gagal memuat rekaman.';
    }
  }

  function setupReplaySession(sess, rawFrames) {
    const rp = state.replay;
    rp.sid = sess.sid;
    rp.session = sess;
    rp.ripples = [];
    rp.trail = [];

    const timeline = [];
    let tAcc = 0;
    let curX = 500;
    let curY = 500;
    let mainIdx = 0;
    let nestedIdx = -1;
    let uiFlags = 0;
    const slideIds = Object.keys(SLIDE_META);

    for (const f of rawFrames) {
      if (!Array.isArray(f) || f.length < 3) continue;
      const type = Number(f[0]);
      const dt = Math.max(0, Number(f[1]) || 0);
      tAcc += dt;
      if (type === 0) {
        curX = Math.max(0, Math.min(1000, curX + (Number(f[2]) || 0)));
        curY = Math.max(0, Math.min(1000, curY + (Number(f[3]) || 0)));
        timeline.push({ t: tAcc, type: 0, x: curX, y: curY, mainIdx, nestedIdx, uiFlags });
      } else if (type === 1) {
        curX = Math.max(0, Math.min(1000, Number(f[2]) || curX));
        curY = Math.max(0, Math.min(1000, Number(f[3]) || curY));
        const secId = String(f[4] || slideIds[mainIdx] || 'slide1');
        timeline.push({ t: tAcc, type: 1, x: curX, y: curY, secId, mainIdx, nestedIdx, uiFlags });
      } else if (type === 2) {
        mainIdx = Math.max(0, Math.min(slideIds.length - 1, Number(f[2]) || 0));
        nestedIdx = Number(f[3] ?? -1);
        uiFlags = Number(f[4] ?? 0);
        timeline.push({ t: tAcc, type: 2, x: curX, y: curY, mainIdx, nestedIdx, uiFlags });
      }
    }

    const openedAt = Number(sess.openedAt) || 0;
    const awayRanges = [];
    let maxAwayEnd = 0;
    for (const seg of sess.awaySegments || []) {
      if (!seg || typeof seg !== 'object') continue;
      const startMs = Math.max(0, (Number(seg.start) || openedAt) - openedAt);
      const durMs = Math.max(0, Number(seg.ms) || (Number(seg.end) || 0) - (Number(seg.start) || 0));
      const endMs = Math.max(startMs + durMs, (Number(seg.end) || 0) - openedAt);
      if (durMs > 0) {
        awayRanges.push({ startMs, endMs, ms: durMs });
        if (endMs > maxAwayEnd) maxAwayEnd = endMs;
      }
    }

    rp.timeline = timeline;
    rp.awayRanges = awayRanges;
    rp.durationMs = Math.max(1000, tAcc, maxAwayEnd);
    rp.curMs = 0;

    renderAwayTimelineBlocks();

    const rawW = Math.max(320, Number(sess.vw) || 390);
    const rawH = Math.max(480, Number(sess.vh) || 844);
    configureStageGeometry(
      document.getElementById('rp-stage'),
      document.getElementById('rp-iframe'),
      document.getElementById('rp-canvas'),
      rawW,
      rawH,
      620
    );

    const place = sess.placeLabel || sess.city || sess.country || 'Unknown';
    const ispPart = sess.isp ? ` · ISP: ${sess.isp}` : '';
    document.getElementById('rp-title').textContent =
      `Replay · ${place} · ${sess.deviceModel} (Kunjungan ke-${sess.visitNum})`;
    document.getElementById('rp-meta').textContent =
      `${sess.localTimeStr || '-'}${ispPart} · Viewport ${rawW}×${rawH} · ${timeline.length} event frame · Skor ${sess.engagementScore}`;

    const chipsWrap = document.getElementById('rp-detail-chips');
    if (chipsWrap) {
      const segs = Array.isArray(sess.awaySegments) ? sess.awaySegments : [];
      const totalAwayMs = Number(sess.awayMs) || 0;
      chipsWrap.style.display = 'inline-flex';
      document.getElementById('rp-chip-away-total').textContent = fmtAwayClock(
        Math.round(totalAwayMs / 1000)
      );
      document.getElementById('rp-chip-away-count').textContent = `${segs.length}×`;
    }

    ensurePreviewIframe('rp-iframe', () => {
      applyReplayFrameAt(0);
    });
    applyReplayFrameAt(0);
  }

  function renderAwayTimelineBlocks() {
    const layer = document.getElementById('rp-away-layer');
    if (!layer) return;
    const rp = state.replay;
    const ranges = rp.awayRanges || [];
    if (!ranges.length || !rp.durationMs) {
      layer.innerHTML = '';
      return;
    }
    layer.innerHTML = ranges
      .map((r) => {
        const leftPct = Math.min(99, Math.max(0, (r.startMs / rp.durationMs) * 100));
        const widthPct = Math.max(
          1.2,
          Math.min(100 - leftPct, ((r.endMs - r.startMs) / rp.durationMs) * 100)
        );
        const durLabel = fmtAwayClock(Math.round(r.ms / 1000));
        const pillHtml =
          r.ms >= 3000
            ? `<span class="replay-away-pill">di luar tab · ${esc(durLabel)}</span>`
            : '';
        return `<div class="replay-away" style="left:${leftPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%" title="di luar tab · ${esc(durLabel)}">${pillHtml}</div>`;
      })
      .join('');
  }

  function drawAwayCanvasBadge(ctx, w, h) {
    const label = 'di luar tab';
    ctx.save();
    ctx.font = '600 12px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    const textW = ctx.measureText(label).width;
    const padX = 12;
    const boxW = Math.ceil(textW + padX * 2);
    const boxH = 26;
    const x = Math.round((w - boxW) / 2);
    const y = Math.max(8, h - boxH - 14);
    const r = 13;

    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + boxW, y, x + boxW, y + boxH, r);
    ctx.arcTo(x + boxW, y + boxH, x, y + boxH, r);
    ctx.arcTo(x, y + boxH, x, y, r);
    ctx.arcTo(x, y, x + boxW, y, r);
    ctx.closePath();

    ctx.fillStyle = 'rgba(11,11,15,.75)';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(91,140,255,.45)';
    ctx.stroke();

    ctx.fillStyle = '#5b8cff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, y + boxH / 2 + 0.5);
    ctx.restore();
  }

  function applyReplayFrameAt(targetMs) {
    const rp = state.replay;
    const canvas = document.getElementById('rp-canvas');
    const ifr = document.getElementById('rp-iframe');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    document.getElementById('rp-time').textContent =
      `${fmtClock(targetMs)} / ${fmtClock(rp.durationMs)}`;
    if (rp.durationMs > 0) {
      document.getElementById('rp-seek').value = String(
        Math.min(1000, Math.round((targetMs / rp.durationMs) * 1000))
      );
    }

    const activeAway = (rp.awayRanges || []).find(
      (r) => targetMs >= r.startMs && targetMs <= r.endMs
    );

    if (!rp.timeline.length) {
      if (activeAway) drawAwayCanvasBadge(ctx, w, h);
      return;
    }

    let lastIdx = 0;
    for (let i = 0; i < rp.timeline.length; i++) {
      if (rp.timeline[i].t <= targetMs) lastIdx = i;
      else break;
    }

    const cur = rp.timeline[lastIdx];
    const next = rp.timeline[lastIdx + 1];
    let interpX = cur.x;
    let interpY = cur.y;
    if (next && next.t > cur.t && next.t - cur.t <= 400) {
      const ratio = (targetMs - cur.t) / (next.t - cur.t);
      interpX = cur.x + (next.x - cur.x) * ratio;
      interpY = cur.y + (next.y - cur.y) * ratio;
    }

    const slideIds = Object.keys(SLIDE_META);
    const secId = slideIds[cur.mainIdx] || 'slide1';
    document.getElementById('rp-sec-badge').textContent = `Slide: #${secId}`;

    driveIframeToState(ifr, cur.mainIdx, cur.nestedIdx, cur.uiFlags, 220);

    const trailPts = [];
    for (let j = Math.max(0, lastIdx - 12); j <= lastIdx; j++) {
      const f = rp.timeline[j];
      if (targetMs - f.t <= 900) {
        trailPts.push({ x: (f.x / 1000) * w, y: (f.y / 1000) * h });
      }
    }
    const cx = (interpX / 1000) * w;
    const cy = (interpY / 1000) * h;
    trailPts.push({ x: cx, y: cy });

    if (trailPts.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(trailPts[0].x, trailPts[0].y);
      for (let k = 1; k < trailPts.length; k++) {
        ctx.lineTo(trailPts[k].x, trailPts[k].y);
      }
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    for (let j = Math.max(0, lastIdx - 8); j <= lastIdx; j++) {
      const f = rp.timeline[j];
      if (f.type === 1) {
        const age = targetMs - f.t;
        if (age >= 0 && age <= 700) {
          const p = age / 700;
          ctx.save();
          ctx.beginPath();
          ctx.arc((f.x / 1000) * w, (f.y / 1000) * h, 6 + p * 26, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(239, 68, 68, ${1 - p})`;
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#eab308';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#090b10';
    ctx.stroke();
    ctx.restore();

    if (activeAway) {
      drawAwayCanvasBadge(ctx, w, h);
    }
  }

  function toggleReplayPlay() {
    const rp = state.replay;
    if (!rp.timeline.length && !(rp.awayRanges && rp.awayRanges.length)) return;
    if (rp.playing) {
      pauseReplay();
      return;
    }
    if (rp.curMs >= rp.durationMs) {
      rp.curMs = 0;
    }
    rp.playing = true;
    rp.lastTick = performance.now();
    document.getElementById('rp-play').textContent = '⏸ Pause';

    const step = (now) => {
      if (!rp.playing) return;
      const dt = (now - rp.lastTick) * rp.speed;
      rp.lastTick = now;
      let nextMs = rp.curMs + dt;

      if (rp.skipIdle) {
        const hitAway = (rp.awayRanges || []).find(
          (r) => nextMs > r.startMs + 250 && nextMs < r.endMs - 150
        );
        if (hitAway) {
          nextMs = hitAway.endMs;
        } else {
          for (let i = 0; i < rp.timeline.length - 1; i++) {
            const a = rp.timeline[i];
            const b = rp.timeline[i + 1];
            if (a.t <= nextMs && b.t > nextMs && b.t - a.t > 5000 && nextMs - a.t > 800) {
              nextMs = b.t - 200;
              break;
            }
          }
        }
      }

      if (nextMs >= rp.durationMs) {
        rp.curMs = rp.durationMs;
        applyReplayFrameAt(rp.curMs);
        pauseReplay();
        return;
      }

      rp.curMs = nextMs;
      applyReplayFrameAt(rp.curMs);
      rp.rafId = requestAnimationFrame(step);
    };

    rp.rafId = requestAnimationFrame(step);
  }

  function pauseReplay() {
    const rp = state.replay;
    rp.playing = false;
    if (rp.rafId) {
      cancelAnimationFrame(rp.rafId);
      rp.rafId = 0;
    }
    const btn = document.getElementById('rp-play');
    if (btn) btn.textContent = '▶ Play';
  }

  function stopLiveStream() {
    if (state.es) {
      try {
        state.es.close();
      } catch (_) {}
      state.es = null;
    }
  }

  function restartLiveStream() {
    stopLiveStream();
    if (document.visibilityState === 'hidden') return;
    const qs = new URLSearchParams({
      hideInternal: state.hideInternal ? '1' : '0',
      hideBot: state.hideBot ? '1' : '0',
    });
    try {
      const es = new EventSource(`/api/live?${qs.toString()}`);
      state.es = es;
      es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          ingestLivePayload(
            Array.isArray(parsed.online) ? parsed.online : [],
            Array.isArray(parsed.offline) ? parsed.offline : []
          );
        } catch (_) {}
      };
      es.onerror = () => {
        // Seamless auto-reconnect handled natively by EventSource every ~50s cycle
      };
    } catch (_) {}
  }

  function ingestLivePayload(rawOnline, rawOffline) {
    const now = Date.now();
    const nextOnline = [];

    for (const u of rawOnline) {
      if (!u || !u.sid) continue;
      const sid = u.sid;
      const lastSeenAt = Number(u.lastSeenAt) || now - (Number(u.ageSec) || 0) * 1000;
      const ageMs = Math.max(0, now - lastSeenAt);
      const isAway = Boolean(u.away);
      const awayStart = Number(u.awayStart) || (isAway ? lastSeenAt : 0);

      const prev = state.liveMeta.get(sid) || {
        wasAway: false,
        rejoinUntil: 0,
        frozenSec: null,
        lastSeenAt: 0,
      };

      if (prev.wasAway && !isAway) {
        prev.rejoinUntil = now + 1200;
        prev.frozenSec = null;
        state.offlineMap.delete(sid);
        setTimeout(() => {
          const card = document.querySelector(`.sess-card[data-sid="${sid}"]`);
          if (card) card.classList.remove('rejoin');
        }, 1220);
      }

      if (isAway) {
        state.offlineMap.delete(sid);
        const isStale = Boolean(u.stale) || ageMs > 25000;
        if (isStale) {
          if (prev.frozenSec === null) {
            prev.frozenSec = Math.max(0, Math.round((lastSeenAt - awayStart) / 1000));
          }
        } else {
          prev.frozenSec = null;
        }
      } else {
        prev.frozenSec = null;
      }

      prev.wasAway = isAway;
      prev.lastSeenAt = lastSeenAt;
      state.liveMeta.set(sid, prev);

      const item = {
        ...u,
        lastSeenAt,
        away: isAway,
        awayStart,
        stale: isAway && (Boolean(u.stale) || ageMs > 25000),
      };

      if (isAway && ageMs >= 300000) {
        state.offlineMap.set(sid, { ...item, stale: true, offline: true });
      } else {
        nextOnline.push(item);
      }
    }

    for (const o of rawOffline) {
      if (!o || !o.sid) continue;
      const sid = o.sid;
      if (nextOnline.some((x) => x.sid === sid)) continue;
      const lastSeenAt = Number(o.lastSeenAt) || now - 300000;
      const awayStart = Number(o.awayStart) || lastSeenAt;
      const prev = state.liveMeta.get(sid) || {
        wasAway: true,
        rejoinUntil: 0,
        frozenSec: null,
        lastSeenAt,
      };
      if (prev.frozenSec === null) {
        prev.frozenSec = Math.max(0, Math.round((lastSeenAt - awayStart) / 1000));
      }
      prev.wasAway = true;
      prev.lastSeenAt = lastSeenAt;
      state.liveMeta.set(sid, prev);
      state.offlineMap.set(sid, {
        ...o,
        lastSeenAt,
        away: true,
        awayStart,
        stale: true,
        offline: true,
      });
    }

    nextOnline.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
    state.online = nextOnline;
    state.offline = [...state.offlineMap.values()].sort(
      (a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0)
    );
    renderLiveBanner();
  }

  function buildLiveCardHtml(u, isOfflineGroup) {
    const now = Date.now();
    const meta = state.liveMeta.get(u.sid) || {};
    const isAway = Boolean(u.away);
    const ageMs = Math.max(0, now - (Number(u.lastSeenAt) || now));
    const isStale = isOfflineGroup || (isAway && (Boolean(u.stale) || ageMs > 25000));
    const isRejoin = !isAway && !isOfflineGroup && meta.rejoinUntil && now < meta.rejoinUntil;

    const cardClasses = ['sess-card'];
    if (isAway || isOfflineGroup) cardClasses.push('away');
    if (isStale) cardClasses.push('away-stale');
    if (isRejoin) cardClasses.push('rejoin');

    const dotClass = isAway || isOfflineGroup ? 'dot away' : 'dot';
    const rawSec = u.lastSection || u.section || '';
    const awaySecLabel = rawSec ? `#${rawSec}` : 'slide tak diketahui';
    const tagText = isStale
      ? 'sinyal putus'
      : isAway
        ? 'di luar tab'
        : rawSec
          ? `online · #${rawSec}`
          : 'online';

    let awayLineHtml = '';
    if (isAway || isOfflineGroup) {
      const since = Number(u.awayStart) || Number(u.lastSeenAt) || now;
      const frozenSec =
        isStale
          ? meta.frozenSec !== null && meta.frozenSec !== undefined
            ? meta.frozenSec
            : Math.max(0, Math.round(((Number(u.lastSeenAt) || now) - since) / 1000))
          : Math.max(0, Math.round((now - since) / 1000));
      awayLineHtml = `
        <div class="away-line">
          <span class="away-ico">⏸</span>
          <span class="away-txt">keluar tab di slide <b data-away-sec>${esc(awaySecLabel)}</b></span>
          <span class="away-clock" data-since="${since}" data-frozen="${isStale ? '1' : '0'}">${esc(fmtAwayClock(frozenSec))}</span>
        </div>`;
    }

    return `
      <div class="${cardClasses.join(' ')}" data-sid="${esc(u.sid)}">
        <div class="sess-head">
          <span class="${dotClass}"></span>
          <span class="sess-city">${esc(u.city)}</span>
          <span class="sess-dev">${esc(u.deviceModel)}</span>
          <span class="sess-tag">${esc(tagText)}</span>
        </div>
        ${awayLineHtml}
      </div>`;
  }

  function renderLiveBanner() {
    const pill = document.getElementById('live-pill');
    const summary = document.getElementById('live-summary');
    const strip = document.getElementById('live-strip');
    if (!pill || !summary || !strip) return;

    const liveList = state.online || [];
    const offlineList = state.offline || [];

    if (!liveList.length) {
      pill.classList.add('idle');
      summary.textContent = '0 sedang online';
    } else {
      pill.classList.remove('idle');
      const awayCount = liveList.filter((u) => u.away).length;
      summary.textContent = awayCount
        ? `${liveList.length} live (${awayCount} di luar tab)`
        : `${liveList.length} sedang online`;
    }

    if (!liveList.length && !offlineList.length) {
      strip.classList.remove('visible');
      strip.innerHTML = '';
      return;
    }

    strip.classList.add('visible');
    const parts = [];
    if (liveList.length) {
      parts.push(
        `<div><div class="live-group-label">Live (${liveList.length})</div><div class="live-cards-grid">${liveList
          .map((u) => buildLiveCardHtml(u, false))
          .join('')}</div></div>`
      );
    }
    if (offlineList.length) {
      parts.push(
        `<div><div class="live-group-label">Offline · Sinyal Putus (${offlineList.length})</div><div class="live-cards-grid">${offlineList
          .map((u) => buildLiveCardHtml(u, true))
          .join('')}</div></div>`
      );
    }
    strip.innerHTML = parts.join('');
  }

  function tickAwayClocks() {
    const now = Date.now();
    let needsRerender = false;

    const keptOnline = [];
    for (const u of state.online || []) {
      const ageMs = Math.max(0, now - (Number(u.lastSeenAt) || now));
      if (u.away && ageMs >= 300000) {
        const meta = state.liveMeta.get(u.sid);
        if (meta && meta.frozenSec === null) {
          const since = Number(u.awayStart) || Number(u.lastSeenAt) || now;
          meta.frozenSec = Math.max(0, Math.round(((Number(u.lastSeenAt) || now) - since) / 1000));
        }
        state.offlineMap.set(u.sid, { ...u, stale: true, offline: true });
        needsRerender = true;
      } else {
        if (u.away && !u.stale && ageMs > 25000) {
          u.stale = true;
          const meta = state.liveMeta.get(u.sid);
          if (meta && meta.frozenSec === null) {
            const since = Number(u.awayStart) || Number(u.lastSeenAt) || now;
            meta.frozenSec = Math.max(0, Math.round(((Number(u.lastSeenAt) || now) - since) / 1000));
          }
          needsRerender = true;
        }
        keptOnline.push(u);
      }
    }

    if (needsRerender) {
      state.online = keptOnline;
      state.offline = [...state.offlineMap.values()].sort(
        (a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0)
      );
      renderLiveBanner();
      return;
    }

    document.querySelectorAll('[data-since]').forEach((el) => {
      if (el.dataset.frozen === '1') return;
      const since = Number(el.dataset.since) || 0;
      if (!since) return;
      const elapsedSec = Math.max(0, Math.floor((now - since) / 1000));
      el.textContent = fmtAwayClock(elapsedSec);
    });
  }

  buildScaffold();
  loadOverview();
  restartLiveStream();
  setInterval(tickAwayClocks, 1000);
  if (window.location.hash === '#live') {
    const el = document.getElementById('live');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
})();
