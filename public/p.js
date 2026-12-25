(function () {
  'use strict';

  const SLIDE_META = {
    'scene-cover': '01 · Sampul Kenangan',
    'scene-vellum': '02 · Awal Perjalanan',
    'scene-stats': '03 · Catatan Rasa',
    'chapter-roblox': '04 · Roblox Era',
    'chapter-billiard': '05 · Main Billiard',
    'chapter-iceskate': '06 · Ice Skating',
    'chapter-k3mart': '07 · Horror & K3 Mart',
    'chapter-ejji': '08 · Ejji Coffee Corner',
    'chapter-karnaval': '09 · Karnaval Siwalanpanji',
    'chapter-nugaspace': '10 · Productive Day Nugaspace',
    'scene-reflection': '11 · Catatan Kecil',
    'scene-letter': '12 · Surat untuk Anggraini',
    'scene-closing': '13 · Selamat Tahun Baru 2026',
  };

  const EXTRA_SLIDE_LABELS = {
    'book-cover': '📖 Sampul Buku Rahasia',
    'book-ch-0': '📖 Buku · Prolog',
    'book-ch-1': '📖 Buku · Bab I',
    'book-ch-2': '📖 Buku · Bab II',
    'book-ch-3': '📖 Buku · Bab III',
    'book-ch-4': '📖 Buku · Bab IV',
    'book-ch-5': '📖 Buku · Bab V',
    'book-ch-6': '📖 Buku · Bab VI',
    'book-ch-7': '📖 Buku · Bab VII',
    'book-closing': '📖 Buku · Penutup',
    slide1: '01 · Hero 2025 (Lama)',
    'closing-slide': 'Closing 2026 (Lama)',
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
      moveFrames: [],
      awayRanges: [],
      durationMs: 0,
      curMs: 0,
      playing: false,
      speed: 1,
      skipIdle: true,
      soundOn: false,
      rafId: 0,
      lastTick: 0,
      ripples: [],
      trail: [],
      activeSec: 'slide1',
      rawW: 390,
      rawH: 844,
      stageScale: 1,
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
    return SLIDE_META[id] || EXTRA_SLIDE_LABELS[id] || id || '-';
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
                <span id="rp-zoom-badge" class="badge" style="display:none;color:#38bdf8;border-color:rgba(56,189,248,.35)">Zoom: 1.0×</span>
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
              <button id="rp-sound" class="btn-ctrl" type="button" title="Nyalakan / matikan suara musik saat replay">🔇 Suara Mati</button>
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
      rp.lastTick = performance.now();
      applyReplayFrameAt(rp.curMs);
    });

    document.getElementById('rp-speed').addEventListener('change', (e) => {
      state.replay.speed = Number(e.target.value) || 1;
    });

    document.getElementById('rp-skip').addEventListener('change', (e) => {
      state.replay.skipIdle = Boolean(e.target.checked);
      document.getElementById('rp-skip-wrap').classList.toggle('active', state.replay.skipIdle);
    });
    document.getElementById('rp-sound').addEventListener('click', () => {
      state.replay.soundOn = !state.replay.soundOn;
      const btn = document.getElementById('rp-sound');
      if (btn) {
        btn.textContent = state.replay.soundOn ? '🔊 Suara Aktif' : '🔇 Suara Mati';
        btn.classList.toggle('active', state.replay.soundOn);
      }
      applyReplayFrameAt(state.replay.curMs);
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
        const sec = v.secret || {};
        const bookChCount = Array.isArray(sec.bookChapters) ? sec.bookChapters.length : 0;
        const secretBadges = [
          sec.letterFlipped ? '<span class="badge badge-secret">💌 Balik Surat</span>' : '',
          sec.bookOpened || sec.bookPageOpened
            ? `<span class="badge badge-secret">📖 Buku${bookChCount ? ` · ${bookChCount}/8` : ''}</span>`
            : '',
          sec.bookFinished ? '<span class="badge badge-book-done">✨ Selesai Buku</span>' : '',
        ].join('');

        return `
          <div class="visit-row">
            ${renderMockupHtml(v.deviceType, v.theme)}
            <div class="v-main">
              <div class="v-city">
                <span>${esc(placeText)}</span>
                <span class="geo-note">(perkiraan IP)</span>
                ${v.isp ? `<span class="badge badge-isp">ISP: ${esc(v.isp)}</span>` : ''}
                <span class="badge${retCls}">Kunjungan ke-${Number(v.visitNum) || 1}</span>
                ${secretBadges}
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
        state.replay.moveFrames = [];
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
      state.replay.moveFrames = [];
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
      preparePreviewDoc(ifr, iframeId === 'hm-iframe');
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
      doc.querySelectorAll('audio').forEach((a) => {
        try {
          a.muted = true;
          a.pause();
        } catch (_) {}
      });
      doc.querySelectorAll('video').forEach((v) => {
        try {
          v.muted = true;
        } catch (_) {}
      });
      if (dismissOverlayImmediately) {
        const intro = doc.getElementById('intro-overlay');
        if (intro) {
          intro.classList.add('is-hidden');
          intro.style.display = 'none';
        }
        const legacyLoader = doc.getElementById('loader-wrapper');
        if (legacyLoader) {
          legacyLoader.classList.add('loader-hidden');
          legacyLoader.style.display = 'none';
        }
        const legacyOv = doc.getElementById('overlay');
        if (legacyOv) {
          legacyOv.classList.add('hide-overlay');
          legacyOv.style.display = 'none';
        }
      }
    } catch (_) {}
  }

  function scrollIframeToScene(ifr, sceneIdx) {
    try {
      const doc = ifr.contentDocument;
      const win = ifr.contentWindow;
      if (!doc || !win) return;
      preparePreviewDoc(ifr, true);
      const slideIds = Object.keys(SLIDE_META);
      const targetId = slideIds[sceneIdx] || 'scene-cover';
      const el = doc.getElementById(targetId);
      if (el) {
        win.scrollTo(0, el.offsetTop);
      }
    } catch (_) {}
  }

  function driveIframeToFullState(ifr, ui, zoom, stageScale, speedMs, isPlaying) {
    try {
      if (!ifr) return;
      const zScale = Math.max(0.5, Number(zoom?.scale) || 1);
      const zOx = Number(zoom?.ox) || 0;
      const zOy = Number(zoom?.oy) || 0;
      ifr.style.transformOrigin = '0 0';
      ifr.style.transform = `scale(${(stageScale * zScale).toFixed(5)}) translate(${(-zOx).toFixed(2)}px, ${(-zOy).toFixed(2)}px)`;

      const wantBook = ui.pg === 'book';
      const wantSrc = wantBook ? '/halaman-terakhir.html?admin=1' : '/?admin=1';
      ifr._lastReplayArgs = { ui, zoom, stageScale, speedMs, isPlaying };
      if (!ifr._replayOnloadBound) {
        ifr._replayOnloadBound = true;
        ifr.addEventListener('load', () => {
          const last = ifr._lastReplayArgs;
          if (last) {
            setTimeout(() => {
              driveIframeToFullState(ifr, last.ui, last.zoom, last.stageScale, last.speedMs, last.isPlaying);
            }, 60);
          }
        });
      }
      if (ifr.dataset.pageSrc !== wantSrc) {
        ifr.dataset.pageSrc = wantSrc;
        ifr.dataset.bookCh = '';
        ifr.dataset.booted = '1';
        ifr.src = wantSrc;
        return;
      }

      const doc = ifr.contentDocument;
      const win = ifr.contentWindow;
      if (!doc || !win) return;

      const soundOn = Boolean(state.replay.soundOn);

      if (wantBook) {
        if (typeof win.__applyBookReplay === 'function') {
          win.__applyBookReplay({
            bk: String(ui.bk || 'cover'),
            bt: ui.bt,
            sy: ui.sy,
            mc: ui.mc ?? 1,
            mt: ui.mt || '',
            soundOn,
            isPlaying,
          });
        } else {
          if (ui.bt !== undefined && doc.documentElement) {
            doc.documentElement.classList.toggle('dark', ui.bt === 1);
          }
          const bk = String(ui.bk || 'cover');
          if (bk === 'cover' && typeof win.showCover === 'function') {
            const cov = doc.getElementById('cover-view') || doc.getElementById('view-cover');
            if (cov && cov.classList.contains('hidden')) win.showCover();
          } else if (bk === 'closing' && typeof win.showClosing === 'function') {
            const cls = doc.getElementById('closing-view') || doc.getElementById('view-closing');
            if (cls && cls.classList.contains('hidden')) win.showClosing();
          } else if (bk.startsWith('ch') && typeof win.openChapter === 'function') {
            const parsedCh = parseInt(bk.slice(2), 10);
            const chIdx = Number.isFinite(parsedCh) ? Math.max(0, Math.min(7, parsedCh)) : 1;
            if (ifr.dataset.bookCh !== String(chIdx)) {
              ifr.dataset.bookCh = String(chIdx);
              win.openChapter(chIdx);
            }
          }
          if (ui.sy !== undefined) {
            const maxSc = Math.max(0, (doc.documentElement?.scrollHeight || 0) - (win.innerHeight || 0));
            const targetY = Math.round((Math.max(0, Math.min(10000, Number(ui.sy) || 0)) / 10000) * maxSc);
            if (Math.abs((win.scrollY || 0) - targetY) > 2) {
              win.scrollTo({ top: targetY, behavior: 'instant' });
            }
          }
        }

        const pm = doc.getElementById('photo-modal');
        const pmImg = doc.getElementById('photo-modal-img');
        const pmReadout = doc.getElementById('photo-zoom-readout');
        if (pm && pmImg) {
          const fvRaw = String(ui.fv || '').trim();
          const fvSrc = fvRaw && !fvRaw.startsWith('/') && !/^https?:/i.test(fvRaw) ? `/${fvRaw}` : fvRaw;
          if (fvSrc) {
            if (pmImg.getAttribute('src') !== fvSrc) pmImg.setAttribute('src', fvSrc);
            pm.classList.remove('hidden');
            pm.classList.add('flex');
            const [zsRaw, zxRaw, zyRaw] = String(ui.iz || '1,0,0').split(',');
            const zs = Math.max(1, Math.min(4, Number.parseFloat(zsRaw) || 1));
            const zx = Number.parseFloat(zxRaw) || 0;
            const zy = Number.parseFloat(zyRaw) || 0;
            pmImg.style.transform = `translate3d(${zx.toFixed(1)}px, ${zy.toFixed(1)}px, 0) scale(${zs.toFixed(3)})`;
            if (pmReadout) pmReadout.textContent = `${Math.round(zs * 100)}%`;
          } else {
            pm.classList.remove('flex');
            pm.classList.add('hidden');
            pmImg.style.transform = 'translate3d(0, 0, 0) scale(1)';
            if (pmReadout) pmReadout.textContent = '100%';
          }
        }
        return;
      }

      // Main redesigned page (index.html)
      const intro = doc.getElementById('intro-overlay');
      if (intro) {
        const ovState = ui.ov ?? 2;
        if (ovState === 2) {
          intro.classList.add('is-hidden');
          intro.classList.remove('is-opening');
          intro.style.display = 'none';
        } else if (ovState === 1) {
          intro.style.display = 'flex';
          intro.classList.remove('is-hidden');
          intro.classList.add('is-opening');
        } else {
          intro.style.display = 'flex';
          intro.classList.remove('is-hidden', 'is-opening');
        }
      }

      if (ui.sy !== undefined) {
        const maxSc = Math.max(0, (doc.documentElement?.scrollHeight || 0) - (win.innerHeight || 0));
        const targetY = Math.round((Math.max(0, Math.min(10000, Number(ui.sy) || 0)) / 10000) * maxSc);
        if (Math.abs((win.scrollY || 0) - targetY) > 2) {
          win.scrollTo({ top: targetY, behavior: 'instant' });
        }
      }

      const isVideoPlayingNow = Boolean(ui.vd && String(ui.vd).split('|')[1] === '1');
      if (typeof win.__applyMusicReplay === 'function') {
        win.__applyMusicReplay({
          mc: ui.mc ?? 0,
          pl: ui.pl ?? 0,
          mt: ui.mt || '',
          soundOn,
          isPlaying,
          videoPlaying: isVideoPlayingNow,
        });
      } else {
        const mc = ui.mc ?? 0;
        const mpgEl = doc.getElementById('music-pill-group');
        const mcEl = doc.getElementById('music-control');
        const mpEl = doc.getElementById('music-popup');
        const isDark = ui.sec === 'scene-letter' || ui.sec === 'scene-closing';
        if (mpgEl) {
          mpgEl.classList.toggle('visible', mc > 0);
          mpgEl.classList.toggle('dark-hud', isDark);
        }
        if (mcEl) {
          mcEl.classList.toggle('visible', mc > 0);
          mcEl.classList.toggle('is-paused', mc === 2);
          mcEl.classList.toggle('dark-hud', isDark);
          const lbl = mcEl.querySelector('.music-label');
          if (lbl) lbl.textContent = mc === 2 ? 'Paused' : 'Playing';
        }
        if (mpEl) {
          mpEl.classList.toggle('dark-hud', isDark);
          mpEl.classList.toggle('open', Number(ui.pl || 0) === 1 && mc > 0);
        }
      }

      // Letter 3D paper + unfolded envelope + flip back side
      if (typeof win.__applyLetterReplay === 'function') {
        win.__applyLetterReplay(Number(ui.lt || 0), ui.ls);
      } else {
        const paperEl = doc.getElementById('full-letter-paper');
        const flipperEl = doc.getElementById('letter-flipper');
        const backSideEl = doc.getElementById('letter-side-back');
        if (paperEl) {
          const lt = Number(ui.lt || 0);
          if (lt >= 1) {
            paperEl.classList.add('is-readable', 'is-blooming');
            paperEl.style.opacity = '1';
            paperEl.style.zIndex = '20';
            paperEl.style.pointerEvents = 'auto';
            if (flipperEl) flipperEl.classList.toggle('is-flipped', lt === 2);
            if (backSideEl) backSideEl.setAttribute('aria-hidden', lt === 2 ? 'false' : 'true');
            if (paperEl.scrollHeight > paperEl.clientHeight && ui.ls !== undefined) {
              const targetScroll =
                (Math.max(0, Math.min(10000, Number(ui.ls) || 0)) / 10000) *
                (paperEl.scrollHeight - paperEl.clientHeight);
              if (Math.abs(paperEl.scrollTop - targetScroll) > 1) {
                paperEl.scrollTop = targetScroll;
              }
            }
          } else {
            paperEl.classList.remove('is-readable', 'is-blooming');
            if (flipperEl) flipperEl.classList.remove('is-flipped');
            if (backSideEl) backSideEl.setAttribute('aria-hidden', 'true');
          }
        }
      }

      // Lightbox photo (#fullView.open) + internal zoom/pan sync
      const fvEl = doc.getElementById('fullView');
      const imgFull = doc.getElementById('imgFull');
      const dlBtn = doc.getElementById('downloadBtn');
      const zReadout = doc.getElementById('zoomResetBtn');
      if (fvEl && imgFull) {
        const fvRaw = String(ui.fv || '').trim();
        const fvSrc = fvRaw && !fvRaw.startsWith('/') && !/^https?:/i.test(fvRaw) ? `/${fvRaw}` : fvRaw;
        if (fvSrc) {
          if (imgFull.getAttribute('src') !== fvSrc) imgFull.setAttribute('src', fvSrc);
          if (dlBtn && dlBtn.getAttribute('href') !== fvSrc) dlBtn.setAttribute('href', fvSrc);
          fvEl.classList.add('open');
          fvEl.setAttribute('aria-hidden', 'false');
          const [zsRaw, zxRaw, zyRaw] = String(ui.iz || '1,0,0').split(',');
          const zs = Math.max(1, Math.min(4, Number.parseFloat(zsRaw) || 1));
          const zx = Number.parseFloat(zxRaw) || 0;
          const zy = Number.parseFloat(zyRaw) || 0;
          imgFull.style.transform = `translate3d(${zx.toFixed(1)}px, ${zy.toFixed(1)}px, 0) scale(${zs.toFixed(3)})`;
          if (zReadout) zReadout.textContent = `${Math.round(zs * 100)}%`;
        } else {
          fvEl.classList.remove('open');
          fvEl.setAttribute('aria-hidden', 'true');
          imgFull.style.transform = 'translate3d(0, 0, 0) scale(1)';
          if (zReadout) zReadout.textContent = '100%';
        }
      }

      // Active video playback + fullscreen overlay sync
      const vdStr = String(ui.vd || '').trim();
      const vfsView = doc.getElementById('videoFullView');
      const vfsStage = doc.getElementById('videoFullStage');
      const videos = doc.querySelectorAll('video');
      if (!vdStr) {
        videos.forEach((v) => {
          try {
            if (!v.paused) v.pause();
          } catch (_) {}
        });
        if (vfsView && vfsView.classList.contains('open')) {
          vfsView.classList.remove('open');
          vfsView.setAttribute('aria-hidden', 'true');
          if (vfsStage) vfsStage.innerHTML = '';
        }
      } else {
        const [vSrc, vPlayFlag, vTimeRaw, vFsFlag] = vdStr.split('|');
        const wantPlay = vPlayFlag === '1' && Boolean(isPlaying);
        const wantTime = Number.parseFloat(vTimeRaw) || 0;
        const wantFs = vFsFlag === '1';
        let matchedVid = null;
        videos.forEach((v) => {
          try {
            v.muted = true;
            const rawAttr = (v.getAttribute('src') || '').replace(/^\/+/, '');
            if (rawAttr && rawAttr === vSrc) {
              matchedVid = v;
              if (Number.isFinite(wantTime) && Math.abs((v.currentTime || 0) - wantTime) > 0.75) {
                v.currentTime = wantTime;
              }
              if (wantPlay && v.paused) {
                v.play().catch(() => {});
              } else if (!wantPlay && !v.paused) {
                v.pause();
              }
            } else if (!v.paused && !(vfsStage && vfsStage.contains(v))) {
              v.pause();
            }
          } catch (_) {}
        });
        if (vfsView && vfsStage) {
          if (wantFs && matchedVid) {
            const wantSrcAbs = vSrc.startsWith('/') ? vSrc : `/${vSrc}`;
            let mirror = vfsStage.querySelector('video');
            if (!mirror || mirror.getAttribute('src') !== wantSrcAbs) {
              vfsStage.innerHTML = '';
              mirror = doc.createElement('video');
              mirror.setAttribute('src', wantSrcAbs);
              mirror.muted = true;
              mirror.playsInline = true;
              mirror.controls = true;
              mirror.style.maxWidth = '100%';
              mirror.style.maxHeight = '100%';
              vfsStage.appendChild(mirror);
            }
            if (Number.isFinite(wantTime) && Math.abs((mirror.currentTime || 0) - wantTime) > 0.75) {
              mirror.currentTime = wantTime;
            }
            if (wantPlay && mirror.paused) mirror.play().catch(() => {});
            else if (!wantPlay && !mirror.paused) mirror.pause();
            vfsView.classList.add('open');
            vfsView.setAttribute('aria-hidden', 'false');
          } else if (vfsView.classList.contains('open')) {
            vfsView.classList.remove('open');
            vfsView.setAttribute('aria-hidden', 'true');
            vfsStage.innerHTML = '';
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
      scrollIframeToScene(ifr, state.hmSlideIdx);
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

    const hmIfr = document.getElementById('hm-iframe');
    const hmDoc = !state.hmCustomBg && hmIfr ? hmIfr.contentDocument : null;
    const isDesktop = state.hmViewport === 'desktop';
    const hmRawW = isDesktop ? 1280 : 390;
    const hmRawH = isDesktop ? 720 : 844;

    if (state.hmMode === 'both' || state.hmMode === 'clicks') {
      for (const c of state.data.heatmap.clicks || []) {
        if (c.sec !== targetSec) continue;
        let cx = (Number(c.xPct) || 0.5) * w;
        let cy = (Number(c.secYPct ?? c.yDocPct) || 0.5) * h;
        if (hmDoc && c.sel) {
          try {
            const el = hmDoc.querySelector(c.sel);
            if (el) {
              const r = el.getBoundingClientRect();
              if (r && r.width > 0 && r.height > 0) {
                const lx = r.left + (Number(c.elRx ?? 0.5) * r.width);
                const ly = r.top + (Number(c.elRy ?? 0.5) * r.height);
                if (lx >= 0 && lx <= hmRawW && ly >= 0 && ly <= hmRawH) {
                  cx = (lx / hmRawW) * w;
                  cy = (ly / hmRawH) * h;
                }
              }
            }
          } catch (_) {}
        }
        clickPts.push({
          x: cx,
          y: cy,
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

    const slideIds = Object.keys(SLIDE_META);
    const initW = Math.max(320, Number(sess.vw) || 390);
    const initH = Math.max(480, Number(sess.vh) || 844);

    const ui = {
      pg: 'main',
      sy: 0,
      sec: 'scene-cover',
      fi: -1,
      mi: 0,
      mp: 0,
      ni: -1,
      np: 0,
      ld: 1,
      ov: 0,
      mc: 0,
      pl: 0,
      mt: '',
      md: 0,
      ms: 0,
      lt: 0,
      ls: 0,
      fv: '',
      iz: '',
      vd: '',
      bk: 'cover',
      bt: 0,
      vw: initW,
      vh: initH,
    };
    let zoom = { scale: 1, ox: 0, oy: 0 };

    // Separate absolute-time v3 frames (types 13..16) from legacy relative-dt frames (0..6)
    const hasV3 = rawFrames.some((f) => Array.isArray(f) && Number(f[0]) >= 13);
    let orderedFrames = [];
    if (hasV3) {
      let minV3T = Infinity;
      const tagged = [];
      for (let i = 0; i < rawFrames.length; i++) {
        const f = rawFrames[i];
        if (!Array.isArray(f) || f.length < 3) continue;
        const type = Number(f[0]);
        if (type >= 13) {
          const absT = Math.max(0, Number(f[1]) || 0);
          if (absT < minV3T) minV3T = absT;
          tagged.push({ t: absT, seq: i, f });
        }
      }
      tagged.sort((a, b) => (a.t !== b.t ? a.t - b.t : a.seq - b.seq));
      const baseT = Number.isFinite(minV3T) ? minV3T : 0;
      orderedFrames = tagged.map((item) => ({
        t: Math.max(0, item.t - baseT),
        type: Number(item.f[0]) - 10,
        f: item.f,
      }));
    } else {
      let tAcc = 0;
      for (const f of rawFrames) {
        if (!Array.isArray(f) || f.length < 3) continue;
        const dt = Math.max(0, Number(f[1]) || 0);
        tAcc += dt;
        orderedFrames.push({ t: tAcc, type: Number(f[0]), f });
      }
    }

    const timeline = [];
    const moveFrames = [];
    let maxFrameT = 0;
    let curX = 5000;
    let curY = 5000;
    let strokeSeq = 0;
    let isPressed = false;

    for (const item of orderedFrames) {
      const f = item.f;
      const type = item.type;
      const tCur = item.t;
      if (tCur > maxFrameT) maxFrameT = tCur;

      if (type === 0) {
        curX = Math.max(0, Math.min(10000, curX + (Number(f[2]) || 0) * 10));
        curY = Math.max(0, Math.min(10000, curY + (Number(f[3]) || 0) * 10));
        const ev = {
          t: tCur,
          kind: 'hover',
          phase: 0,
          strokeId: 0,
          pressed: false,
          x: curX,
          y: curY,
          ui: { ...ui },
          zoom: { ...zoom },
        };
        timeline.push(ev);
        moveFrames.push(ev);
      } else if (type === 1) {
        curX = Math.max(0, Math.min(10000, (Number(f[2]) || 500) * 10));
        curY = Math.max(0, Math.min(10000, (Number(f[3]) || 500) * 10));
        const secId = String(f[4] || slideIds[ui.mi] || 'scene-cover');
        const ev = {
          t: tCur,
          kind: 'click',
          phase: 0,
          strokeId: 0,
          pressed: false,
          x: curX,
          y: curY,
          sel: '',
          elRx: 5000,
          elRy: 5000,
          secId,
          ui: { ...ui },
          zoom: { ...zoom },
        };
        timeline.push(ev);
        moveFrames.push(ev);
      } else if (type === 2) {
        ui.mi = Math.max(0, Math.min(slideIds.length - 1, Number(f[2]) || 0));
        ui.ni = Number(f[3] ?? -1);
        const flags = Number(f[4] ?? 0);
        ui.ov = (flags & 1) === 1 ? 2 : 0;
        ui.mc = (flags & 1) === 1 ? 1 : 0;
        ui.md = (flags & 2) === 2 ? 1 : 0;
        timeline.push({
          t: tCur,
          kind: 'state',
          phase: 0,
          strokeId: isPressed ? strokeSeq : 0,
          pressed: isPressed,
          x: curX,
          y: curY,
          ui: { ...ui },
          zoom: { ...zoom },
        });
      } else if (type === 3 && f.length >= 5) {
        const phase = Number(f[2]) || 0;
        curX = Math.max(0, Math.min(10000, Number(f[3]) || 0));
        curY = Math.max(0, Math.min(10000, Number(f[4]) || 0));
        if (phase === 4 && f.length >= 7) {
          isPressed = false;
          const ev = {
            t: tCur,
            kind: 'pinch',
            phase: 4,
            strokeId: 0,
            pressed: false,
            x: curX,
            y: curY,
            x2: Math.max(0, Math.min(10000, Number(f[5]) || curX)),
            y2: Math.max(0, Math.min(10000, Number(f[6]) || curY)),
            ui: { ...ui },
            zoom: { ...zoom },
          };
          timeline.push(ev);
          moveFrames.push(ev);
        } else if (phase === 1) {
          strokeSeq += 1;
          isPressed = true;
          const ev = {
            t: tCur,
            kind: 'stroke',
            phase: 1,
            strokeId: strokeSeq,
            pressed: true,
            x: curX,
            y: curY,
            ui: { ...ui },
            zoom: { ...zoom },
          };
          timeline.push(ev);
          moveFrames.push(ev);
        } else if (phase === 2) {
          if (!isPressed) {
            strokeSeq += 1;
            isPressed = true;
          }
          const ev = {
            t: tCur,
            kind: 'stroke',
            phase: 2,
            strokeId: strokeSeq,
            pressed: true,
            x: curX,
            y: curY,
            ui: { ...ui },
            zoom: { ...zoom },
          };
          timeline.push(ev);
          moveFrames.push(ev);
        } else if (phase === 3) {
          const endStrokeId = isPressed ? strokeSeq : 0;
          isPressed = false;
          const ev = {
            t: tCur,
            kind: 'stroke',
            phase: 3,
            strokeId: endStrokeId,
            pressed: false,
            x: curX,
            y: curY,
            ui: { ...ui },
            zoom: { ...zoom },
          };
          timeline.push(ev);
          moveFrames.push(ev);
        } else {
          isPressed = false;
          const ev = {
            t: tCur,
            kind: 'hover',
            phase: 0,
            strokeId: 0,
            pressed: false,
            x: curX,
            y: curY,
            ui: { ...ui },
            zoom: { ...zoom },
          };
          timeline.push(ev);
          moveFrames.push(ev);
        }
      } else if (type === 4 && f.length >= 5) {
        curX = Math.max(0, Math.min(10000, Number(f[2]) || curX));
        curY = Math.max(0, Math.min(10000, Number(f[3]) || curY));
        const ev = {
          t: tCur,
          kind: 'click',
          phase: 0,
          strokeId: 0,
          pressed: false,
          x: curX,
          y: curY,
          sel: String(f[4] || ''),
          elRx: Number(f[5] ?? 5000),
          elRy: Number(f[6] ?? 5000),
          secId: String(f[7] || slideIds[ui.mi] || 'scene-cover'),
          ui: { ...ui },
          zoom: { ...zoom },
        };
        timeline.push(ev);
        moveFrames.push(ev);
      } else if (type === 5 && f[2] && typeof f[2] === 'object') {
        const st = f[2];
        if (st.pg !== undefined) ui.pg = st.pg === 'book' ? 'book' : 'main';
        if (st.sy !== undefined) ui.sy = Number(st.sy) || 0;
        if (st.sec !== undefined) ui.sec = String(st.sec || 'scene-cover');
        if (st.fi !== undefined) ui.fi = Number(st.fi ?? -1);
        if (st.mi !== undefined) ui.mi = Math.max(0, Math.min(slideIds.length - 1, Number(st.mi) || 0));
        if (st.mp !== undefined) ui.mp = Number(st.mp) || 0;
        if (st.ni !== undefined) ui.ni = Number(st.ni ?? -1);
        if (st.np !== undefined) ui.np = Number(st.np) || 0;
        if (st.ld !== undefined) ui.ld = Number(st.ld);
        if (st.ov !== undefined) ui.ov = Number(st.ov);
        if (st.mc !== undefined) ui.mc = Number(st.mc);
        if (st.pl !== undefined) ui.pl = Number(st.pl);
        if (st.mt !== undefined) ui.mt = String(st.mt || '');
        if (st.md !== undefined) ui.md = Number(st.md);
        if (st.ms !== undefined) ui.ms = Number(st.ms) || 0;
        if (st.lt !== undefined) ui.lt = Number(st.lt) || 0;
        if (st.ls !== undefined) ui.ls = Number(st.ls) || 0;
        if (st.fv !== undefined) ui.fv = String(st.fv || '');
        if (st.iz !== undefined) ui.iz = String(st.iz || '');
        if (st.vd !== undefined) ui.vd = String(st.vd || '');
        if (st.bk !== undefined) ui.bk = String(st.bk || 'cover');
        if (st.bt !== undefined) ui.bt = Number(st.bt) || 0;
        if (st.vw !== undefined && st.vw > 200) ui.vw = Number(st.vw);
        if (st.vh !== undefined && st.vh > 200) ui.vh = Number(st.vh);
        timeline.push({
          t: tCur,
          kind: 'state',
          phase: 0,
          strokeId: isPressed ? strokeSeq : 0,
          pressed: isPressed,
          x: curX,
          y: curY,
          ui: { ...ui },
          zoom: { ...zoom },
        });
      } else if (type === 6 && f.length >= 5) {
        zoom = {
          scale: Math.max(0.5, Math.min(10, (Number(f[2]) || 1000) / 1000)),
          ox: (Number(f[3]) || 0) / 10,
          oy: (Number(f[4]) || 0) / 10,
        };
        timeline.push({
          t: tCur,
          kind: 'zoom',
          phase: 0,
          strokeId: isPressed ? strokeSeq : 0,
          pressed: isPressed,
          x: curX,
          y: curY,
          ui: { ...ui },
          zoom: { ...zoom },
        });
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
    rp.moveFrames = moveFrames;
    rp.awayRanges = awayRanges;
    rp.durationMs = Math.max(1000, maxFrameT, maxAwayEnd);
    rp.curMs = 0;
    rp.rawW = initW;
    rp.rawH = initH;

    renderAwayTimelineBlocks();

    const geom = configureStageGeometry(
      document.getElementById('rp-stage'),
      document.getElementById('rp-iframe'),
      document.getElementById('rp-canvas'),
      initW,
      initH,
      620
    );
    rp.stageScale = geom.scale;

    const place = sess.placeLabel || sess.city || sess.country || 'Unknown';
    const ispPart = sess.isp ? ` · ISP: ${sess.isp}` : '';
    document.getElementById('rp-title').textContent =
      `Replay · ${place} · ${sess.deviceModel} (Kunjungan ke-${sess.visitNum})`;
    document.getElementById('rp-meta').textContent =
      `${sess.localTimeStr || '-'}${ispPart} · Viewport ${initW}×${initH} · ${timeline.length} event frame · Skor ${sess.engagementScore}`;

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

  function drawCatmullRomPath(ctx, pts) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
      return;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i === 0 ? 0 : i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
    }
  }

  function evalCatmullRomPoint(p0, p1, p2, p3, u) {
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    const inv = 1 - u;
    const b0 = inv * inv * inv;
    const b1 = 3 * inv * inv * u;
    const b2 = 3 * inv * u * u;
    const b3 = u * u * u;
    return {
      x: b0 * p1.x + b1 * cp1x + b2 * cp2x + b3 * p2.x,
      y: b0 * p1.y + b1 * cp1y + b2 * cp2y + b3 * p2.y,
    };
  }

  function resolveAnchoredCanvasPos(clickFrame, ifr, zoom, rawW, rawH, w, h) {
    const zKey = `${zoom.scale.toFixed(3)}:${zoom.ox.toFixed(1)}:${zoom.oy.toFixed(1)}:${w}x${h}`;
    if (clickFrame.sel && ifr && ifr.contentDocument) {
      try {
        const el = ifr.contentDocument.querySelector(clickFrame.sel);
        if (el) {
          const r = el.getBoundingClientRect();
          if (r && r.width > 0 && r.height > 0) {
            const lx = r.left + (Number(clickFrame.elRx ?? 5000) / 10000) * r.width;
            const ly = r.top + (Number(clickFrame.elRy ?? 5000) / 10000) * r.height;
            const sx = (((lx - zoom.ox) * zoom.scale) / (rawW || 1)) * w;
            const sy = (((ly - zoom.oy) * zoom.scale) / (rawH || 1)) * h;
            if (
              Number.isFinite(sx) &&
              Number.isFinite(sy) &&
              sx >= -20 &&
              sx <= w + 20 &&
              sy >= -20 &&
              sy <= h + 20
            ) {
              clickFrame._cx = sx;
              clickFrame._cy = sy;
              clickFrame._zk = zKey;
              return { x: sx, y: sy };
            }
          }
        }
      } catch (_) {}
    }
    if (clickFrame._zk === zKey && Number.isFinite(clickFrame._cx)) {
      return { x: clickFrame._cx, y: clickFrame._cy };
    }
    return {
      x: ((Number(clickFrame.x) || 5000) / 10000) * w,
      y: ((Number(clickFrame.y) || 5000) / 10000) * h,
    };
  }

  function applyReplayFrameAt(targetMs) {
    const rp = state.replay;
    const canvas = document.getElementById('rp-canvas');
    const ifr = document.getElementById('rp-iframe');
    if (!canvas) return;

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
      const ctxEmpty = canvas.getContext('2d');
      ctxEmpty.clearRect(0, 0, canvas.width, canvas.height);
      if (activeAway) drawAwayCanvasBadge(ctxEmpty, canvas.width, canvas.height);
      return;
    }

    let lastIdx = 0;
    for (let i = 0; i < rp.timeline.length; i++) {
      if (rp.timeline[i].t <= targetMs) lastIdx = i;
      else break;
    }

    const cur = rp.timeline[lastIdx];
    const next = rp.timeline[lastIdx + 1];

    // Dynamic viewport resize check (e.g. mobile address bar collapse or rotation)
    const targetVw = cur.ui.vw || rp.rawW || 390;
    const targetVh = cur.ui.vh || rp.rawH || 844;
    if (targetVw !== rp.rawW || targetVh !== rp.rawH) {
      rp.rawW = targetVw;
      rp.rawH = targetVh;
      const geom = configureStageGeometry(
        document.getElementById('rp-stage'),
        ifr,
        canvas,
        targetVw,
        targetVh,
        620
      );
      rp.stageScale = geom.scale;
    }

    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Smooth pinch-zoom & pan interpolation
    let liveZoom = cur.zoom || { scale: 1, ox: 0, oy: 0 };
    if (next && next.zoom && next.t > cur.t && next.t - cur.t <= 320) {
      const zr = (targetMs - cur.t) / (next.t - cur.t);
      liveZoom = {
        scale: liveZoom.scale + (next.zoom.scale - liveZoom.scale) * zr,
        ox: liveZoom.ox + (next.zoom.ox - liveZoom.ox) * zr,
        oy: liveZoom.oy + (next.zoom.oy - liveZoom.oy) * zr,
      };
    }

    const zoomBadge = document.getElementById('rp-zoom-badge');
    if (zoomBadge) {
      if (liveZoom.scale > 1.03) {
        zoomBadge.style.display = 'inline-flex';
        zoomBadge.textContent = `🔍 Zoom: ${liveZoom.scale.toFixed(1)}×`;
      } else {
        zoomBadge.style.display = 'none';
      }
    }

    const slideIds = Object.keys(SLIDE_META);
    const secId = cur.ui.sec || slideIds[cur.ui.mi] || 'scene-cover';
    const vdParts = cur.ui.vd ? cur.ui.vd.split('|') : [];
    const imgZ = cur.ui.iz ? Number.parseFloat(cur.ui.iz.split(',')[0]) || 1 : 1;
    const extraState = cur.ui.pg === 'book'
      ? ` · 📖 ${cur.ui.bk || 'Buku'}${cur.ui.fv ? ` · 🖼${imgZ > 1.04 ? ` ${imgZ.toFixed(1)}×` : ' Foto'}` : ''}`
      : cur.ui.fv
        ? ` · 🖼 Foto${imgZ > 1.04 ? ` (${imgZ.toFixed(1)}×)` : ''}`
        : cur.ui.lt === 2
          ? ' · 💌 Balik Surat'
          : cur.ui.lt === 1 || cur.ui.md === 1
            ? ' · ✉️ Surat'
            : vdParts[3] === '1'
              ? ' · ⛶ Video FS'
              : vdParts[1] === '1'
                ? ' · ▶ Video'
                : '';
    document.getElementById('rp-sec-badge').textContent = `Bab: #${secId}${extraState}`;

    driveIframeToFullState(ifr, cur.ui, liveZoom, rp.stageScale, rp.playing ? 220 : 0, rp.playing);

    // Interpolate pointer/finger head strictly from clean moveFrames (never polluted by scroll/state frames!)
    const mf = rp.moveFrames || [];
    let mIdx = -1;
    for (let i = 0; i < mf.length; i++) {
      if (mf[i].t <= targetMs) mIdx = i;
      else break;
    }

    const mCur = mIdx >= 0 ? mf[mIdx] : null;
    const mNext = mIdx >= 0 && mIdx + 1 < mf.length ? mf[mIdx + 1] : null;
    let cx = mCur ? (mCur.x / 10000) * w : (cur.x / 10000) * w;
    let cy = mCur ? (mCur.y / 10000) * h : (cur.y / 10000) * h;

    if (mCur) {
      if (mCur.kind === 'click' && (!mNext || targetMs - mCur.t < 240)) {
        const anchored = resolveAnchoredCanvasPos(mCur, ifr, liveZoom, rp.rawW, rp.rawH, w, h);
        cx = anchored.x;
        cy = anchored.y;
      } else if (mNext && mNext.t > mCur.t && mNext.t - mCur.t <= 320) {
        const u = (targetMs - mCur.t) / (mNext.t - mCur.t);
        const sameStroke = mCur.strokeId > 0 && mNext.strokeId === mCur.strokeId;
        const contHover = mCur.kind === 'hover' && mNext.kind === 'hover';
        if (sameStroke || contHover) {
          const prevOk =
            mIdx > 0 &&
            (sameStroke
              ? mf[mIdx - 1].strokeId === mCur.strokeId
              : mf[mIdx - 1].kind === 'hover' && mCur.t - mf[mIdx - 1].t <= 260);
          const next2Ok =
            mIdx + 2 < mf.length &&
            (sameStroke
              ? mf[mIdx + 2].strokeId === mCur.strokeId
              : mf[mIdx + 2].kind === 'hover' && mf[mIdx + 2].t - mNext.t <= 260);
          const p0f = prevOk ? mf[mIdx - 1] : mCur;
          const p3f = next2Ok ? mf[mIdx + 2] : mNext;
          const pt = evalCatmullRomPoint(
            { x: (p0f.x / 10000) * w, y: (p0f.y / 10000) * h },
            { x: (mCur.x / 10000) * w, y: (mCur.y / 10000) * h },
            { x: (mNext.x / 10000) * w, y: (mNext.y / 10000) * h },
            { x: (p3f.x / 10000) * w, y: (p3f.y / 10000) * h },
            u
          );
          cx = pt.x;
          cy = pt.y;
        } else if (mNext.kind === 'pinch') {
          cx = ((mCur.x + (mNext.x - mCur.x) * u) / 10000) * w;
          cy = ((mCur.y + (mNext.y - mCur.y) * u) / 10000) * h;
        }
      }
    }

    // Group recent movement points from clean moveFrames into distinct strokes & render Catmull-Rom curves
    const TRAIL_WINDOW_MS = 1800;
    const strokeGroups = [];
    let activeGroup = null;

    let startMoveScan = mIdx;
    while (startMoveScan > 0 && targetMs - mf[startMoveScan - 1].t <= TRAIL_WINDOW_MS) {
      startMoveScan--;
    }

    for (let j = Math.max(0, startMoveScan); j <= mIdx; j++) {
      const f = mf[j];
      if (!f || (f.kind !== 'stroke' && f.kind !== 'hover')) continue;
      const isTouchStroke = f.kind === 'stroke' && f.strokeId > 0;
      const groupKey = isTouchStroke ? `s_${f.strokeId}` : 'hover';

      if (
        !activeGroup ||
        activeGroup.key !== groupKey ||
        (!isTouchStroke && f.t - activeGroup.lastT > 260)
      ) {
        activeGroup = {
          key: groupKey,
          isTouch: isTouchStroke,
          strokeId: f.strokeId || 0,
          lastT: f.t,
          pts: [],
        };
        strokeGroups.push(activeGroup);
      }
      const px = (f.x / 10000) * w;
      const py = (f.y / 10000) * h;
      const prevPt = activeGroup.pts[activeGroup.pts.length - 1];
      if (!prevPt || Math.hypot(px - prevPt.x, py - prevPt.y) >= 0.8) {
        activeGroup.pts.push({ x: px, y: py, t: f.t });
      }
      activeGroup.lastT = f.t;
    }

    if (
      strokeGroups.length > 0 &&
      mCur &&
      ((mCur.strokeId > 0 && strokeGroups[strokeGroups.length - 1].strokeId === mCur.strokeId) ||
        (mCur.kind === 'hover' &&
          !strokeGroups[strokeGroups.length - 1].isTouch &&
          targetMs - mCur.t <= 260))
    ) {
      strokeGroups[strokeGroups.length - 1].pts.push({ x: cx, y: cy, t: targetMs });
      strokeGroups[strokeGroups.length - 1].lastT = targetMs;
    }

    for (const grp of strokeGroups) {
      if (grp.pts.length < 2) continue;
      const age = Math.max(0, targetMs - grp.lastT);
      const fade = Math.max(0, 1 - age / TRAIL_WINDOW_MS);
      if (fade <= 0.02) continue;

      ctx.save();
      drawCatmullRomPath(ctx, grp.pts);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (grp.isTouch) {
        ctx.strokeStyle = `rgba(234, 179, 8, ${(0.78 * fade).toFixed(3)})`;
        ctx.lineWidth = 3.6;
        ctx.shadowColor = 'rgba(234, 179, 8, 0.45)';
        ctx.shadowBlur = 6;
      } else {
        ctx.strokeStyle = `rgba(234, 179, 8, ${(0.45 * fade).toFixed(3)})`;
        ctx.lineWidth = 2.4;
      }
      ctx.stroke();
      ctx.restore();
    }

    // Render element-anchored click ripples
    for (let j = Math.max(0, startMoveScan); j <= mIdx; j++) {
      const f = mf[j];
      if (f && f.kind === 'click') {
        const age = targetMs - f.t;
        if (age >= 0 && age <= 750) {
          const p = age / 750;
          const pos = resolveAnchoredCanvasPos(f, ifr, liveZoom, rp.rawW, rp.rawH, w, h);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 5 + p * 26, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(239, 68, 68, ${(1 - p).toFixed(3)})`;
          ctx.lineWidth = 2.6;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 4 * (1 - p * 0.5), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(239, 68, 68, ${(0.7 * (1 - p)).toFixed(3)})`;
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Render two-finger pinch gesture or single finger/cursor head
    if (mCur && mCur.kind === 'pinch' && targetMs - mCur.t <= 350) {
      let x2 = (mCur.x2 / 10000) * w;
      let y2 = (mCur.y2 / 10000) * h;
      if (mNext && mNext.kind === 'pinch' && mNext.t > mCur.t && mNext.t - mCur.t <= 350) {
        const u = (targetMs - mCur.t) / (mNext.t - mCur.t);
        x2 = ((mCur.x2 + (mNext.x2 - mCur.x2) * u) / 10000) * w;
        y2 = ((mCur.y2 + (mNext.y2 - mCur.y2) * u) / 10000) * h;
      }
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      for (const [fx, fy] of [
        [cx, cy],
        [x2, y2],
      ]) {
        ctx.beginPath();
        ctx.arc(fx, fy, 9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();
      }
      ctx.restore();
    } else if (mCur) {
      const touchingNow = Boolean(mCur.pressed && (!mNext || targetMs - mCur.t <= 400));
      ctx.save();
      if (touchingNow) {
        ctx.beginPath();
        ctx.arc(cx, cy, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(234, 179, 8, 0.22)';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, touchingNow ? 7.5 : 6.5, 0, Math.PI * 2);
      ctx.fillStyle = '#eab308';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#090b10';
      ctx.stroke();
      ctx.restore();
    }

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
      const rawDt = Math.min(100, Math.max(0, now - rp.lastTick));
      const dt = rawDt * rp.speed;
      rp.lastTick = now;
      let nextMs = rp.curMs + dt;

      if (rp.skipIdle) {
        const hitAway = (rp.awayRanges || []).find(
          (r) => nextMs > r.startMs + 250 && nextMs < r.endMs
        );
        if (hitAway) {
          nextMs = hitAway.endMs + 10;
        } else {
          for (let i = 0; i < rp.timeline.length - 1; i++) {
            const a = rp.timeline[i];
            const b = rp.timeline[i + 1];
            if (b.t - a.t > 3000 && nextMs > a.t + 600 && nextMs < b.t - 250) {
              nextMs = b.t - 150;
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
    try {
      const ifr = document.getElementById('rp-iframe');
      if (ifr && ifr.contentDocument) {
        ifr.contentDocument.querySelectorAll('video, audio').forEach((m) => {
          if (!m.paused) m.pause();
        });
      }
    } catch (_) {}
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
    const nextOffline = new Map();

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
        setTimeout(() => {
          const card = document.querySelector(`.sess-card[data-sid="${sid}"]`);
          if (card) card.classList.remove('rejoin');
        }, 1220);
      }

      const isStale = isAway && (Boolean(u.stale) || ageMs > 25000);
      if (isStale) {
        if (prev.frozenSec === null) {
          prev.frozenSec = Math.max(0, Math.round((lastSeenAt - awayStart) / 1000));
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
        stale: isStale,
      };

      if (isStale) {
        nextOffline.set(sid, { ...item, stale: true, offline: true });
      } else {
        nextOnline.push(item);
      }
    }

    for (const o of rawOffline) {
      if (!o || !o.sid) continue;
      const sid = o.sid;
      if (nextOnline.some((x) => x.sid === sid || (x.fp && o.fp && x.fp === o.fp))) continue;
      const lastSeenAt = Number(o.lastSeenAt) || now - 26000;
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
      nextOffline.set(sid, {
        ...o,
        lastSeenAt,
        away: true,
        awayStart,
        stale: true,
        offline: true,
      });
    }

    // Prune stale liveMeta entries no longer reported by server
    const aliveIds = new Set([...nextOnline.map((x) => x.sid), ...nextOffline.keys()]);
    for (const k of state.liveMeta.keys()) {
      if (!aliveIds.has(k)) state.liveMeta.delete(k);
    }

    state.offlineMap = nextOffline;
    nextOnline.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
    state.online = nextOnline;
    state.offline = [...nextOffline.values()].sort(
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
      strip.dataset.sig = '';
      return;
    }

    const sig = [
      ...liveList.map((u) => `L:${u.sid}:${u.away ? 1 : 0}:${u.stale ? 1 : 0}:${u.lastSection || ''}:${u.awayStart || 0}`),
      ...offlineList.map((u) => `O:${u.sid}:${u.lastSection || ''}:${u.awayStart || 0}`),
    ].join('|');
    if (strip.dataset.sig === sig) {
      return;
    }
    strip.dataset.sig = sig;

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
