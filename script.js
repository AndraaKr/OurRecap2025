(() => {
  'use strict';

  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }
  window.scrollTo(0, 0);

  const isTouchDevice =
    (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) ||
    ('ontouchstart' in window) ||
    (navigator.maxTouchPoints > 0);
  const themeColorMeta = document.getElementById('theme-color-meta');

  // Urutan playlist musik utama (khusus Chapters 01–11: dari Sampul hingga sebelum Surat).
  // Musik Surat (letter.mp3) dan Penutup (closing.mp3) melekat khusus di bab masing-masing.
  // Tambahkan file MP3/M4A baru ke assets/audio/ lalu daftarkan di array ini sesuai urutan putar.
  const MAIN_PLAYLIST = [
    {
      id: 'track-1',
      title: 'Best Day Of My Life',
      artist: 'American Authors',
      src: 'assets/audio/default.m4a',
      type: 'audio/mp4'
    },
    {
      id: 'track-2',
      title: 'everything u are',
      artist: 'Hindia',
      src: 'assets/audio/everything-u-are.mp3',
      type: 'audio/mpeg'
    },
    {
      id: 'track-3',
      title: 'Tarot',
      artist: '.Feast',
      src: 'assets/audio/tarot.mp3',
      type: 'audio/mpeg'
    },
    {
      id: 'track-4',
      title: 'Garam & Madu (Slowed & Reverb)',
      artist: 'Tenxi, Naykilla & Jemsii',
      src: 'assets/audio/garam-dan-madu.mp3',
      type: 'audio/mpeg'
    },
    {
      id: 'track-5',
      title: 'mejikuhibiniu',
      artist: 'Tenxi',
      src: 'assets/audio/mejikuhibiniu.mp3',
      type: 'audio/mpeg'
    }
  ];

  // Checkpoint lagu minimum saat masuk bagian tertentu.
  // Dimulai dari "Best Day Of My Life" (#1); saat masuk Roblox Era (atau bab setelahnya) jika masih di #1,
  // langsung ganti ke lagu berikutnya (#2: everything u are). Jika pembaca santai dan lagu sudah lanjut sendiri, urutan tetap mengalir.
  const MAIN_SCENE_MIN_TRACK = {
    'chapter-roblox': 1,
    'chapter-billiard': 1,
    'chapter-iceskate': 1,
    'chapter-k3mart': 1,
    'chapter-ejji': 1,
    'chapter-karnaval': 1,
    'chapter-nugaspace': 1,
    'scene-reflection': 1
  };

  // Local preloaded audio files in assets/audio/ for instant switching
  const MUSIC_TRACKS = {
    default: MAIN_PLAYLIST[0].src,
    letter:  'assets/audio/letter.mp3',
    closing: 'assets/audio/closing.mp3'
  };

  const STACK_LABELS = [
    '01 / 06 · Summit MT Sunda',
    '02 / 06 · Ice Skating',
    '03 / 06 · Ejji Coffee Corner',
    '04 / 06 · K3 Mart Brick',
    '05 / 06 · Karnaval Siwalanpanji',
    '06 / 06 · Gunung Talamau'
  ];

  const MEMORY_CHAPTERS = [
    {
      id: 'chapter-roblox',
      chapterLabel: '04 · Roblox Era',
      kicker: 'CHAPTER 04 · VIRTUAL ADVENTURE',
      title: 'Roblox Era ⏣',
      subtitle: 'Muncak terus sampe bosen.',
      paperClass: 'paper-cream',
      prevPaperColor: '#ece7df',
      wipeDir: 'wipe-left',
      doodleColor: 'red',
      showCrossFrame: true,
      trackVh: 1150,
      items: [
        { type: 'img', src: 'assets/mtsunda1.jpeg', caption: 'Awal kali Main Roblox langsung Muncak' },
        { type: 'img', src: 'assets/mtsunda2.jpeg', caption: 'Dengan Ava Baconnya + Emot nangis 😭' },
        { type: 'img', src: 'assets/mtsunda3.jpeg', caption: 'GGWP!!! Langsung berhasil Summit MT Sunda' },
        { type: 'img', src: 'assets/mtjawa3.jpeg', caption: 'Coba ndaki Gunung Jawa yang Berhantu' },
        { type: 'img', src: 'assets/mtjawa2.jpeg', caption: 'Creepy ada makam masing-masing Player' },
        { type: 'img', src: 'assets/mtjawa.jpeg', caption: 'Meskipun Berhantu tetep Berhasil Summit YGY 😜' },
        { type: 'img', src: 'assets/everest2.jpeg', caption: 'Karena PD sama skill ndaki, akhirnya nyoba gunung tertinggi di Dunia' },
        { type: 'img', src: 'assets/everest3.jpeg', caption: 'Berkabut Euyy 🥶' },
        { type: 'img', src: 'assets/everest1.jpeg', caption: 'Feeling buruk mulai terasa di tangga keramat pertama' },
        { type: 'video', src: 'assets/everest-video.mp4', poster: 'assets/posters/everest-video.jpg', caption: 'Dan yap, Si Peyek partnerku gagal Summit karena jatuh 😔' },
        { type: 'img', src: 'assets/roblox-everest.jpg', caption: 'Berkali-kali mencoba akhirnya TAMAT Everest' },
        { type: 'img', src: 'assets/talamau.jpeg', caption: 'Talamau Ava Bacon' },
        { type: 'img', src: 'assets/talamau6.jpeg', caption: 'Ayam e lucu' },
        { type: 'img', src: 'assets/talamau3.jpeg', caption: 'Foto ini wapik smph' },
        { type: 'img', src: 'assets/talamau2.jpeg', caption: 'Narsis parah nie ye' },
        { type: 'img', src: 'assets/talamau5.jpeg', caption: 'Anjayy Summit Talamau' },
        { type: 'img', src: 'assets/ganteng.jpeg', caption: 'DAY 1 jadi Tamvan' },
        { type: 'img', src: 'assets/cantik.jpeg', caption: 'DAY 1 jadi camtik' },
        { type: 'img', src: 'assets/ganteng2.jpeg', caption: 'Jadi idola cewe-cewe 🤭😜' },
        { type: 'img', src: 'assets/lupa.jpeg', caption: 'Gatau lupa nama gunung e' },
        { type: 'img', src: 'assets/lupa2.jpeg', caption: 'Rehat dulu bos' },
        { type: 'img', src: 'assets/masurai.jpeg', caption: 'Gunung Masurai, WKWKW Digendong loh ya' },
        { type: 'img', src: 'assets/masurai2.jpeg', caption: 'Nahh gini sing bener' },
        { type: 'img', src: 'assets/roblox-mtsantai.jpg', caption: 'Join rombongan orang seru jier' },
        { type: 'img', src: 'assets/masurai3.jpeg', caption: 'Ciaelah gaya bgt nyoba fitur face ID :V' },
        { type: 'video', src: 'assets/dugem.mp4', poster: 'assets/posters/dugem.jpg', caption: 'Mari gunung langsung Dugem Boss 😎' }
      ]
    },
    {
      id: 'chapter-billiard',
      chapterLabel: '05 · Main Billiard',
      kicker: 'CHAPTER 05 · FIRST MATCH',
      title: 'Main Billiard 🎱',
      subtitle: 'Torn-paper chapter · Lavender edition',
      paperClass: 'paper-lavender',
      prevPaperColor: '#ece7df',
      wipeDir: 'wipe-right',
      doodleColor: 'yellow',
      showCrossFrame: false,
      trackVh: 260,
      items: [
        { type: 'video', src: 'assets/bl.mp4', poster: 'assets/posters/bl.jpg', caption: 'Day 1 Pertama kali main bareng langsung by 1 BL Boss' },
        { type: 'video', src: 'assets/bl-video.mp4', poster: 'assets/posters/bl-video.jpg', caption: 'AWKAOWKA YAALLAHHH' }
      ]
    },
    {
      id: 'chapter-iceskate',
      chapterLabel: '06 · Ice Skating',
      kicker: 'CHAPTER 06 · ON THE ICE',
      title: 'Ice Skating ⛸️',
      subtitle: 'Dari pegangan tembok sampai meluncur lancar',
      paperClass: 'paper-cream',
      prevPaperColor: '#b8a8dc',
      wipeDir: 'wipe-left',
      doodleColor: 'red',
      showCrossFrame: true,
      trackVh: 420,
      items: [
        { type: 'img', src: 'assets/iceskate.jpg', caption: 'Awas jatoh' },
        { type: 'video', src: 'assets/Iceskate-Video.mp4', poster: 'assets/posters/Iceskate-Video.jpg', caption: 'Masih belajar bos' },
        { type: 'video', src: 'assets/Iceskate-Video2.mp4', poster: 'assets/posters/Iceskate-Video2.jpg', caption: 'Asek kita wes jago bos' },
        { type: 'img', src: 'assets/iceskate2.jpg', caption: 'Foto sek' },
        { type: 'img', src: 'assets/iceskate3.jpg', caption: 'Pose wajib sebelum pulang ⛸️✨' }
      ]
    },
    {
      id: 'chapter-k3mart',
      chapterLabel: '07 · Horror & K3 Mart',
      kicker: 'CHAPTER 07 · SPONTAN HANGOUT',
      title: 'Nonton horror, geser K3 Mart',
      subtitle: 'Torn-paper chapter · Mustard edition',
      paperClass: 'paper-yellow',
      prevPaperColor: '#ece7df',
      wipeDir: 'wipe-up',
      doodleColor: 'white',
      showCrossFrame: false,
      trackVh: 460,
      items: [
        { type: 'img', src: 'assets/k3mart1.jpg', caption: 'Sakno rek iki nahan perut e sakit' },
        { type: 'img', src: 'assets/k3mart2.jpg', caption: 'mikir kids' },
        { type: 'img', src: 'assets/k3mart3.jpg', caption: 'Cebelapa imut si aku' },
        { type: 'img', src: 'assets/k3mart4.jpg', caption: 'p mksd.' },
        { type: 'video', src: 'assets/k3mart-video.mp4', poster: 'assets/posters/k3mart-video.jpg', caption: 'Ngerakit Brick EZ tapi suwe. (btw ojo salfok lagu e wkwk)' },
        { type: 'img', src: 'assets/k3mart5.jpg', caption: 'YEAY JADI' }
      ]
    },
    {
      id: 'chapter-ejji',
      chapterLabel: '08 · Ejji Coffee Corner',
      kicker: 'CHAPTER 08 · COFFEE & STORIES',
      title: 'Ejji Coffee Corner',
      subtitle: 'Nongkrong, revisi, dan stok foto terbanyak',
      paperClass: 'paper-cream',
      prevPaperColor: '#ebd036',
      wipeDir: 'wipe-right',
      doodleColor: 'red',
      showCrossFrame: false,
      trackVh: 310,
      items: [
        { type: 'img', src: 'assets/ejji2.jpg', caption: 'Review editan tugas akhir. Sempet nangis areke gara-gara editane mari 😅' },
        { type: 'img', src: 'assets/ejji1.jpg', caption: 'Ciaelah ngumpulno stok foto-foto mbek tiktok akeh ndek ejji 🤭' },
        { type: 'img', src: 'assets/ejji3.jpg', caption: 'Suangar jir gayaku' }
      ]
    },
    {
      id: 'chapter-karnaval',
      chapterLabel: '09 · Karnaval Siwalanpanji',
      kicker: 'CHAPTER 09 · FESTIVE NIGHTS',
      title: 'Karnaval Siwalanpanji',
      subtitle: 'Torn-paper chapter · Cornflower Blue edition',
      paperClass: 'paper-blue',
      prevPaperColor: '#ece7df',
      wipeDir: 'wipe-left',
      doodleColor: 'yellow',
      showCrossFrame: true,
      trackVh: 460,
      items: [
        { type: 'img', src: 'assets/h-1karnaval.jpeg', caption: 'H-1 karnaval nonton opening bazzar' },
        { type: 'img', src: 'assets/latihan2.jpeg', caption: 'H-2 karnaval latihan dulu supaya lancar' },
        { type: 'video', src: 'assets/latihankarnaval.mp4', poster: 'assets/posters/latihankarnaval.jpg', caption: 'Semangat e rek' },
        { type: 'img', src: 'assets/karnaval.jpeg', caption: 'Prajurit wes READY iki' },
        { type: 'img', src: 'assets/karnval.jpeg', caption: 'Tinggal budal BOSS' },
        { type: 'img', src: 'assets/maskot.jpg', caption: 'YaAllah maskot e tumbang 😅' }
      ]
    },
    {
      id: 'chapter-nugaspace',
      chapterLabel: '10 · Productive Day Nugaspace',
      kicker: 'CHAPTER 10 · STUDY SESSION?',
      title: 'Productive Day di Nugaspace 📚',
      subtitle: 'Nugas tapi ujung-ujungnya main Roblox wkwkwk',
      paperClass: 'paper-cream',
      prevPaperColor: '#5295f2',
      wipeDir: 'wipe-up',
      doodleColor: 'red',
      showCrossFrame: false,
      featuredVideo: true,
      trackVh: 210,
      items: [
        { type: 'video', src: 'assets/Nugaspace-Edit.mp4', poster: 'assets/posters/Nugaspace-Edit.jpg', caption: 'Nugas tapi ujung-ujungnya main Roblox wkwkwk' }
      ]
    }
  ];

  // Preload happy2.gif so prank reveal does not blink
  const preloadHappyGif = new Image();
  preloadHappyGif.src = 'assets/happy2.gif';

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const clamp01 = (v) => clamp(v, 0, 1);
  const seg = (p, start, end) => clamp01((p - start) / (end - start));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const chaptersRoot = document.getElementById('memory-chapters-root');
  const memorySceneRefs = [];

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function buildMemoryChapters() {
    const frag = document.createDocumentFragment();

    MEMORY_CHAPTERS.forEach((ch) => {
      const section = document.createElement('section');
      section.className = 'scene-track memory-scene';
      section.id = ch.id;
      section.dataset.chapter = ch.chapterLabel;
      section.dataset.music = 'default';
      const isCompactPhone = window.innerWidth <= 760;
      const effectiveTrackVh = (isCompactPhone && ch.items.length > 3)
        ? Math.max(260, Math.round(ch.trackVh * 0.78))
        : ch.trackVh;
      section.style.height = `${effectiveTrackVh}vh`;

      const stage = document.createElement('div');
      stage.className = `scene-stage memory-stage ${ch.paperClass}`;

      const curtain = document.createElement('div');
      curtain.className = `torn-curtain ${ch.wipeDir}`;
      curtain.style.backgroundColor = ch.prevPaperColor;
      stage.appendChild(curtain);

      const shell = document.createElement('div');
      shell.className = 'memory-shell';

      const header = document.createElement('div');
      header.className = 'memory-header';
      header.innerHTML = `
        <span class="memory-kicker">${ch.kicker}</span>
        <div class="memory-title-wrap">
          <h2 class="memory-title">${ch.title}</h2>
          <svg class="doodle-oval ${ch.doodleColor}" viewBox="0 0 280 92" preserveAspectRatio="none" aria-hidden="true">
            <path class="draw-path" d="M26,56 C16,22 86,8 156,11 C232,14 270,34 260,60 C248,84 170,86 98,80 C38,74 12,58 38,28" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
          </svg>
        </div>
        <p class="memory-subtitle">${ch.subtitle}</p>
      `;
      shell.appendChild(header);

      let cards = [];
      let captionEl = null;
      let counterEl = null;
      let crossFramePath = null;
      let featuredFrame = null;

      if (ch.featuredVideo) {
        const item = ch.items[0];
        const posterAttr = item.poster ? ` poster="${item.poster}"` : '';
        featuredFrame = document.createElement('div');
        featuredFrame.className = 'featured-video-frame';
        featuredFrame.innerHTML = `
          <div class="memory-card-media" data-video-caption="${escapeHtml(item.caption)}">
            <span class="video-badge">VIDEO</span>
            <video src="${item.src}"${posterAttr} preload="none" playsinline webkit-playsinline></video>
            <button type="button" class="card-play-btn" aria-label="Putar video">▶</button>
            <button type="button" class="video-fs-btn" aria-label="Layar penuh" title="Layar penuh">⛶</button>
          </div>
        `;
        shell.appendChild(featuredFrame);

        const footer = document.createElement('div');
        footer.className = 'memory-footer';
        footer.innerHTML = `<p class="memory-caption">${item.caption}</p>`;
        shell.appendChild(footer);
      } else {
        const viewport = document.createElement('div');
        viewport.className = 'filmstrip-viewport';

        if (ch.showCrossFrame) {
          const crossSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          crossSvg.setAttribute('class', `center-sketch-frame cross-frame ${ch.doodleColor}`);
          crossSvg.setAttribute('viewBox', '0 0 320 380');
          crossSvg.setAttribute('preserveAspectRatio', 'none');
          crossSvg.setAttribute('aria-hidden', 'true');
          crossSvg.innerHTML = `<path class="draw-path" d="M24,4 V376 M4,24 H316 M296,4 V376 M4,356 H316" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`;
          viewport.appendChild(crossSvg);
          crossFramePath = crossSvg.querySelector('.draw-path');
        }

        const track = document.createElement('div');
        track.className = 'filmstrip-track';

        ch.items.forEach((item, idx) => {
          const card = document.createElement('article');
          card.className = 'memory-card';
          card.dataset.index = idx;

          const mediaHtml = item.type === 'video'
            ? `<div class="memory-card-media" data-video-caption="${escapeHtml(item.caption)}">
                 <span class="video-badge">VIDEO</span>
                 <video src="${item.src}"${item.poster ? ` poster="${item.poster}"` : ''} preload="none" playsinline webkit-playsinline></video>
                 <button type="button" class="card-play-btn" aria-label="Putar video">▶</button>
                 <button type="button" class="video-fs-btn" aria-label="Layar penuh" title="Layar penuh">⛶</button>
                 <span class="memory-card-sheen" aria-hidden="true"></span>
               </div>`
            : `<div class="memory-card-media">
                 <img src="${item.src}" alt="${escapeHtml(item.caption)}" loading="lazy" draggable="false" />
                 <span class="memory-card-sheen" aria-hidden="true"></span>
               </div>`;

          card.innerHTML = `
            <div class="memory-card-tilt">
              <span class="card-washi" aria-hidden="true"></span>
              <span class="photo-corner pc-tl" aria-hidden="true"></span>
              <span class="photo-corner pc-br" aria-hidden="true"></span>
              ${mediaHtml}
            </div>
          `;

          if (item.type !== 'video') {
            const img = card.querySelector('img');
            img.addEventListener('click', () => openFull(item.src, item.caption));
          }

          // Subtle 3D micro-tilt + warm paper sheen on desktop pointer hover only
          if (!isTouchDevice) {
            const tiltBox = card.querySelector('.memory-card-tilt');
            const sheen = card.querySelector('.memory-card-sheen');
            card.addEventListener('mousemove', (e) => {
              const rect = card.getBoundingClientRect();
              const rx = (e.clientX - rect.left) / rect.width;
              const ry = (e.clientY - rect.top) / rect.height;
              const rotY = (rx - 0.5) * 9.5;
              const rotX = (0.5 - ry) * 9.5;
              tiltBox.style.transform = `perspective(700px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(1.015)`;
              if (sheen) {
                sheen.style.setProperty('--mx', `${(rx * 100).toFixed(1)}%`);
                sheen.style.setProperty('--my', `${(ry * 100).toFixed(1)}%`);
              }
            });
            card.addEventListener('mouseleave', () => {
              tiltBox.style.transform = '';
            });
          }

          track.appendChild(card);
          cards.push(card);
        });

        // Horizontal finger swipe anywhere on the Polaroid stage for Android/touch phones
        let swipeStartX = 0;
        let swipeStartY = 0;
        let swipeLastX = 0;
        let swipeLastY = 0;
        let swipeStartTime = 0;
        let swipeActive = false;
        stage.addEventListener('touchstart', (e) => {
          if (e.touches.length !== 1 || e.target.closest('button, video, .video-fs-btn')) return;
          if (isVideoFullscreenActive()) return;
          swipeActive = true;
          swipeStartX = swipeLastX = e.touches[0].clientX;
          swipeStartY = swipeLastY = e.touches[0].clientY;
          swipeStartTime = performance.now();
        }, { passive: true });
        stage.addEventListener('touchmove', (e) => {
          if (!swipeActive || !e.touches.length) return;
          swipeLastX = e.touches[0].clientX;
          swipeLastY = e.touches[0].clientY;
        }, { passive: true });
        stage.addEventListener('touchend', (e) => {
          if (!swipeActive) return;
          swipeActive = false;
          const endX = e.changedTouches && e.changedTouches.length ? e.changedTouches[0].clientX : swipeLastX;
          const endY = e.changedTouches && e.changedTouches.length ? e.changedTouches[0].clientY : swipeLastY;
          const dx = endX - swipeStartX;
          const dy = endY - swipeStartY;
          const dt = performance.now() - swipeStartTime;
          if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2 && dt < 700) {
            stepMemoryChapter(ch.id, dx < 0 ? 1 : -1);
          }
        }, { passive: true });

        viewport.appendChild(track);
        shell.appendChild(viewport);

        const footer = document.createElement('div');
        footer.className = 'memory-footer';
        footer.innerHTML = `
          <p class="memory-caption">${ch.items[0].caption}</p>
          <svg class="caption-scribble ${ch.doodleColor}" viewBox="0 0 160 18" aria-hidden="true">
            <path d="M8,11 Q48,4 86,10 T152,8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
          </svg>
          <div class="memory-controls-row">
            <button type="button" class="rail-btn rail-prev" aria-label="Foto sebelumnya">◀</button>
            <span class="memory-counter">01 / ${String(ch.items.length).padStart(2, '0')}</span>
            <button type="button" class="rail-btn rail-next" aria-label="Foto berikutnya">▶</button>
          </div>
          <span class="swipe-hint-mobile" aria-hidden="true">← geser foto atau scroll ↓</span>
        `;
        captionEl = footer.querySelector('.memory-caption');
        const scribbleEl = footer.querySelector('.caption-scribble');
        counterEl = footer.querySelector('.memory-counter');
        footer.querySelector('.rail-prev').addEventListener('click', () => stepMemoryChapter(ch.id, -1));
        footer.querySelector('.rail-next').addEventListener('click', () => stepMemoryChapter(ch.id, 1));
        shell.appendChild(footer);

        stage.appendChild(shell);
        section.appendChild(stage);
        frag.appendChild(section);

        memorySceneRefs.push({
          config: ch,
          section,
          curtain,
          ovalPath: header.querySelector('.draw-path'),
          crossFramePath,
          featuredFrame,
          cards,
          captionEl,
          scribbleEl,
          counterEl,
          activeIndex: 0,
          pendingIndex: null,
          pendingTimer: null
        });
        return;
      }

      stage.appendChild(shell);
      section.appendChild(stage);
      frag.appendChild(section);

      memorySceneRefs.push({
        config: ch,
        section,
        curtain,
        ovalPath: header.querySelector('.draw-path'),
        crossFramePath,
        featuredFrame,
        cards,
        captionEl,
        counterEl,
        activeIndex: 0
      });
    });

    chaptersRoot.appendChild(frag);
  }

  buildMemoryChapters();

  const drawPaths = new Map();
  function initDrawPaths() {
    document.querySelectorAll('.draw-path').forEach((path) => {
      const len = path.getTotalLength();
      path.style.strokeDasharray = `${len}`;
      path.style.strokeDashoffset = `${len}`;
      path._len = len;
      if (path.dataset.draw) drawPaths.set(path.dataset.draw, path);
    });
  }
  function setPathProgress(path, progress) {
    if (!path || !path._len) return;
    path.style.strokeDashoffset = `${path._len * (1 - clamp01(progress))}`;
  }
  initDrawPaths();

  /* Audio & Video Management (Multi-Track Sequential Playlist + iOS-Safe Muted Unlock) */
  const defaultAudioEl = document.getElementById('bgMusic');
  const musicPillGroup = document.getElementById('music-pill-group');
  const musicBtn = document.getElementById('music-control');
  const musicLabel = musicBtn.querySelector('.music-label');
  const musicListBtn = document.getElementById('music-list-btn');
  const musicPopup = document.getElementById('music-popup');
  const mpCloseBtn = document.getElementById('mp-close-btn');
  const mpPrevBtn = document.getElementById('mp-prev-btn');
  const mpNextBtn = document.getElementById('mp-next-btn');
  const mpToggleBtn = document.getElementById('mp-toggle-btn');
  const mpTrackList = document.getElementById('mp-track-list');
  const mpNowTitle = document.getElementById('mp-now-title');
  const mpNowArtist = document.getElementById('mp-now-artist');
  const mpProgressBar = document.getElementById('mp-progress-bar');
  const mpProgressFill = document.getElementById('mp-progress-fill');
  const mpTimeCur = document.getElementById('mp-time-cur');
  const mpTimeDur = document.getElementById('mp-time-dur');
  const mpSceneNote = document.getElementById('mp-scene-note');
  const introOverlay = document.getElementById('intro-overlay');
  const startBtn = document.getElementById('start-btn');

  function createAudioChannel(url) {
    const a = new Audio();
    a.src = url;
    a.loop = true;
    a.preload = 'auto';
    return a;
  }

  const audioPool = {
    default: defaultAudioEl,
    letter:  createAudioChannel(MUSIC_TRACKS.letter),
    closing: createAudioChannel(MUSIC_TRACKS.closing)
  };
  // Matikan loop pada track utama agar event 'ended' bisa melanjutkan playlist berurutan
  audioPool.default.loop = false;
  audioPool.default.src = MAIN_PLAYLIST[0].src;

  let experienceStarted = false;
  let currentTrackKey = 'default';
  let playlistIndex = 0;
  let playlistPopupOpen = false;
  let manualPlaylistOverride = false;
  let hasPassedIntroTrack = false;
  let mainFadeTimer = null;
  let musicManuallyPaused = false;
  let pausedByVideo = false;
  let videoResumeTimer = null;
  let lastMediaPosSyncMs = 0;

  function formatAudioTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function getActiveAudio() {
    return audioPool[currentTrackKey] || audioPool.default;
  }

  function getChapterDisplayInfo() {
    if (currentTrackKey === 'letter') {
      return { title: 'Endless Memories', artist: 'Joelmusicbox · Musik Surat' };
    }
    if (currentTrackKey === 'closing') {
      return { title: 'New Year 2026', artist: 'Musik Penutup' };
    }
    const tr = MAIN_PLAYLIST[playlistIndex] || MAIN_PLAYLIST[0];
    return { title: tr.title, artist: tr.artist };
  }

  function cancelMainFade() {
    if (mainFadeTimer) {
      clearInterval(mainFadeTimer);
      mainFadeTimer = null;
    }
  }

  function fadeInMainAudio(el, durationMs = 560) {
    cancelMainFade();
    if (!el) return;
    if (document.hidden || durationMs <= 0) {
      try { el.volume = 1; } catch (_) {}
      return;
    }
    try { el.volume = 0.14; } catch (_) { return; }
    const startMs = performance.now();
    mainFadeTimer = setInterval(() => {
      if (document.hidden || el.paused) {
        cancelMainFade();
        try { el.volume = 1; } catch (_) {}
        return;
      }
      const ratio = clamp01((performance.now() - startMs) / durationMs);
      try { el.volume = Math.min(1, 0.14 + 0.86 * ratio); } catch (_) {}
      if (ratio >= 1) {
        cancelMainFade();
        try { el.volume = 1; } catch (_) {}
      }
    }, 35);
  }

  function resolveAssetUrl(relPath) {
    try {
      return new URL(relPath, window.location.href).href;
    } catch (_) {
      return relPath;
    }
  }

  function syncMainMediaPosition(force = false) {
    if (!('mediaSession' in navigator) || typeof navigator.mediaSession.setPositionState !== 'function') return;
    const now = performance.now();
    if (!force && now - lastMediaPosSyncMs < 900) return;
    const active = getActiveAudio();
    if (!active || !Number.isFinite(active.duration) || active.duration <= 0) return;
    lastMediaPosSyncMs = now;
    try {
      navigator.mediaSession.setPositionState({
        duration: active.duration,
        playbackRate: active.playbackRate || 1,
        position: Math.max(0, Math.min(active.duration, active.currentTime || 0))
      });
    } catch (_) {}
  }

  function syncMainMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const active = getActiveAudio();
    const info = getChapterDisplayInfo();
    const isDedicatedScene = currentTrackKey !== 'default';
    try {
      if (typeof window.MediaMetadata === 'function') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: info.title,
          artist: info.artist,
          album: 'OurRecap 2025',
          artwork: [
            { src: resolveAssetUrl('assets/bg-hero.jpg'), sizes: '512x512', type: 'image/jpeg' }
          ]
        });
      }
      navigator.mediaSession.playbackState = active && !active.paused ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('previoustrack', isDedicatedScene ? null : () => {
        if (currentTrackKey === 'default') playPrevPlaylistTrack();
      });
      navigator.mediaSession.setActionHandler('nexttrack', isDedicatedScene ? null : () => {
        if (currentTrackKey === 'default') playNextPlaylistTrack(false);
      });
    } catch (_) {}
    syncMainMediaPosition(true);
  }

  function initMainMediaSession() {
    if (!('mediaSession' in navigator)) return;
    const setHandler = (action, fn) => {
      try { navigator.mediaSession.setActionHandler(action, fn); } catch (_) {}
    };
    setHandler('play', () => {
      if (!experienceStarted) return;
      pauseAllVideos();
      musicManuallyPaused = false;
      pausedByVideo = false;
      const active = getActiveAudio();
      stopAllOtherTracks(currentTrackKey);
      active.muted = false;
      active.play().then(() => updateMusicUI(false)).catch(() => {});
    });
    setHandler('pause', () => {
      musicManuallyPaused = true;
      pausedByVideo = false;
      cancelMainFade();
      Object.values(audioPool).forEach((ch) => { if (!ch.paused) ch.pause(); });
      updateMusicUI(true);
    });
    setHandler('stop', () => {
      musicManuallyPaused = true;
      pausedByVideo = false;
      cancelMainFade();
      Object.values(audioPool).forEach((ch) => { if (!ch.paused) ch.pause(); });
      updateMusicUI(true);
    });
    setHandler('seekto', (details) => {
      const active = getActiveAudio();
      if (!active || !details || !Number.isFinite(details.seekTime)) return;
      if (Number.isFinite(active.duration) && active.duration > 0) {
        active.currentTime = Math.max(0, Math.min(active.duration, details.seekTime));
        updatePlaylistProgress();
        syncMainMediaPosition(true);
      }
    });
    setHandler('seekbackward', (details) => {
      const active = getActiveAudio();
      if (!active) return;
      const offset = (details && details.seekOffset) || 10;
      active.currentTime = Math.max(0, (active.currentTime || 0) - offset);
      updatePlaylistProgress();
      syncMainMediaPosition(true);
    });
    setHandler('seekforward', (details) => {
      const active = getActiveAudio();
      if (!active || !Number.isFinite(active.duration)) return;
      const offset = (details && details.seekOffset) || 10;
      active.currentTime = Math.min(active.duration, (active.currentTime || 0) + offset);
      updatePlaylistProgress();
      syncMainMediaPosition(true);
    });
  }
  initMainMediaSession();

  function renderPlaylistUI() {
    if (!mpTrackList) return;
    const active = getActiveAudio();
    const isPaused = !active || active.paused;
    const isDedicatedScene = currentTrackKey !== 'default';
    const info = getChapterDisplayInfo();
    if (mpNowTitle) mpNowTitle.textContent = info.title;
    if (mpNowArtist) mpNowArtist.textContent = info.artist;
    if (mpToggleBtn) mpToggleBtn.textContent = isPaused ? '▶' : '⏸';
    if (mpPrevBtn) mpPrevBtn.disabled = isDedicatedScene || MAIN_PLAYLIST.length <= 1;
    if (mpNextBtn) mpNextBtn.disabled = isDedicatedScene || MAIN_PLAYLIST.length <= 1;
    if (mpSceneNote) {
      mpSceneNote.hidden = !isDedicatedScene;
      if (isDedicatedScene) {
        mpSceneNote.textContent = 'Musik ini melekat khusus di bab ini. Playlist bisa diganti di halaman Sampul hingga sebelum Surat.';
      }
    }

    mpTrackList.innerHTML = '';
    MAIN_PLAYLIST.forEach((tr, idx) => {
      const isCurrent = !isDedicatedScene && idx === playlistIndex;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = isDedicatedScene;
      btn.className = `mp-track-item${isCurrent ? ' is-active' : ''}${isDedicatedScene ? ' is-locked' : ''}`;
      btn.innerHTML = `
        <span class="mp-track-num">${String(idx + 1).padStart(2, '0')}</span>
        <span class="mp-track-info">
          <span class="mp-track-name" style="display:block">${escapeHtml(tr.title)}</span>
          <span class="mp-track-artist" style="display:block">${escapeHtml(tr.artist)}</span>
        </span>
        ${isCurrent ? `<span class="mp-track-badge">${isPaused ? '⏸' : '♫'}</span>` : ''}
      `;
      btn.addEventListener('click', () => {
        if (currentTrackKey !== 'default') return;
        playPlaylistTrack(idx, true);
      });
      li.appendChild(btn);
      mpTrackList.appendChild(li);
    });
  }

  function updatePlaylistProgress() {
    const active = getActiveAudio();
    if (!active) return;
    const dur = active.duration;
    const cur = active.currentTime || 0;
    const pct = Number.isFinite(dur) && dur > 0 ? clamp01(cur / dur) * 100 : 0;
    if (mpProgressFill) mpProgressFill.style.width = `${pct.toFixed(1)}%`;
    if (mpTimeCur) mpTimeCur.textContent = formatAudioTime(cur);
    if (mpTimeDur) mpTimeDur.textContent = formatAudioTime(dur);
  }

  function setPlaylistPopupOpen(open) {
    playlistPopupOpen = Boolean(open);
    if (musicPopup) {
      musicPopup.classList.toggle('open', playlistPopupOpen);
      musicPopup.setAttribute('aria-hidden', playlistPopupOpen ? 'false' : 'true');
    }
    if (musicListBtn) {
      musicListBtn.setAttribute('aria-expanded', playlistPopupOpen ? 'true' : 'false');
    }
    if (playlistPopupOpen) {
      renderPlaylistUI();
      updatePlaylistProgress();
    }
  }

  function playPlaylistTrack(index, fromUserClick = false, opts = {}) {
    if (!MAIN_PLAYLIST.length) return;
    const nextIdx = ((index % MAIN_PLAYLIST.length) + MAIN_PLAYLIST.length) % MAIN_PLAYLIST.length;
    const tr = MAIN_PLAYLIST[nextIdx];
    const srcChanged = playlistIndex !== nextIdx || !audioPool.default.getAttribute('src')?.includes(tr.src);
    playlistIndex = nextIdx;
    if (nextIdx >= 1) hasPassedIntroTrack = true;
    currentTrackKey = 'default';
    if (fromUserClick) {
      manualPlaylistOverride = true;
      musicManuallyPaused = false;
      pausedByVideo = false;
      pauseAllVideos();
    }
    cancelMainFade();
    stopAllOtherTracks('default');
    if (srcChanged) {
      audioPool.default.src = tr.src;
      audioPool.default.load();
    } else if (fromUserClick && audioPool.default.ended) {
      audioPool.default.currentTime = 0;
    }
    audioPool.default.muted = false;
    try { audioPool.default.volume = (opts.smoothFade && !document.hidden) ? 0.14 : 1; } catch (_) {}
    if (experienceStarted && !musicManuallyPaused && !isAnyVideoPlaying()) {
      audioPool.default.play().then(() => {
        if (opts.smoothFade && !document.hidden) {
          fadeInMainAudio(audioPool.default, 560);
        } else {
          try { audioPool.default.volume = 1; } catch (_) {}
        }
        updateMusicUI(false);
      }).catch(() => {
        try { audioPool.default.volume = 1; } catch (_) {}
        updateMusicUI(true);
      });
    } else {
      try { audioPool.default.volume = 1; } catch (_) {}
      updateMusicUI(audioPool.default.paused);
    }
    renderPlaylistUI();
    updatePlaylistProgress();
    syncMainMediaSession();
  }

  function playNextPlaylistTrack(autoAdvance = false) {
    if (autoAdvance && (currentTrackKey !== 'default' || musicManuallyPaused || isAnyVideoPlaying())) {
      return;
    }
    playPlaylistTrack(playlistIndex + 1, !autoAdvance);
  }

  function playPrevPlaylistTrack() {
    if (currentTrackKey === 'default' && audioPool.default.currentTime > 3) {
      audioPool.default.currentTime = 0;
      updatePlaylistProgress();
      syncMainMediaPosition(true);
      return;
    }
    playPlaylistTrack(playlistIndex - 1, true);
  }

  audioPool.default.addEventListener('ended', () => {
    playNextPlaylistTrack(true);
  });

  Object.values(audioPool).forEach((ch) => {
    ch.addEventListener('timeupdate', () => {
      if (ch !== getActiveAudio()) return;
      if (playlistPopupOpen) updatePlaylistProgress();
      syncMainMediaPosition(false);
    });
    ch.addEventListener('loadedmetadata', () => {
      if (ch !== getActiveAudio()) return;
      if (playlistPopupOpen) updatePlaylistProgress();
      syncMainMediaPosition(true);
    });
    ch.addEventListener('play', () => {
      if (ch === getActiveAudio()) {
        renderPlaylistUI();
        syncMainMediaSession();
      }
    });
    ch.addEventListener('pause', () => {
      if (ch === getActiveAudio()) {
        renderPlaylistUI();
        syncMainMediaSession();
      }
    });
  });

  function isAnyVideoPlaying() {
    return Array.from(document.querySelectorAll('video')).some((v) => !v.paused && !v.ended);
  }

  function stopAllOtherTracks(activeKey) {
    Object.entries(audioPool).forEach(([key, el]) => {
      if (key !== activeKey && !el.paused) {
        el.pause();
      }
    });
  }

  document.body.classList.add('locked-scroll');

  startBtn.addEventListener('click', () => {
    if (experienceStarted) return;
    experienceStarted = true;
    introOverlay.classList.add('is-opening');

    // Unlock secondary tracks silently with muted = true (safe on iOS Safari)
    ['letter', 'closing'].forEach((key) => {
      const ch = audioPool[key];
      ch.muted = true;
      const p = ch.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (currentTrackKey !== key) {
            ch.pause();
            ch.currentTime = 0;
          }
          ch.muted = false;
        }).catch(() => {
          ch.muted = false;
          ch.load();
        });
      } else {
        ch.muted = false;
      }
    });

    const mainTrack = audioPool.default;
    mainTrack.muted = false;
    try { mainTrack.volume = 1; } catch (_) {}
    mainTrack.play().then(() => {
      musicManuallyPaused = false;
      updateMusicUI(false);
      ensureSfxAudio();
      playPaperTurnSfx(0.085);
    }).catch(() => {
      updateMusicUI(true);
    });

    // Wait for butterfly flight + spinning cassette + cover turn before hiding overlay
    setTimeout(() => {
      introOverlay.classList.add('is-hidden');
      document.body.classList.remove('locked-scroll');
      musicBtn.classList.add('visible');
      if (musicPillGroup) musicPillGroup.classList.add('visible');
      if (themeColorMeta) themeColorMeta.setAttribute('content', '#ece7df');
      renderPlaylistUI();
    }, 1140);
  });

  // Biarkan musik latar tetap berputar di latar belakang (gaya Spotify) saat berpindah aplikasi / mengunci layar.
  // Hanya jeda video latar depan dan suspend efek suara kertas (WebAudio SFX).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (isVideoFullscreenActive()) return;
      if (mainFadeTimer) {
        cancelMainFade();
        try { getActiveAudio().volume = 1; } catch (_) {}
      }
      pauseAllVideos();
      if (sfxCtx && sfxCtx.state === 'running') sfxCtx.suspend().catch(() => {});
    } else {
      if (sfxCtx && sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
      if (pausedByVideo && !isAnyVideoPlaying() && !musicManuallyPaused && experienceStarted) {
        const active = getActiveAudio();
        stopAllOtherTracks(currentTrackKey);
        active.muted = false;
        active.play().then(() => {
          pausedByVideo = false;
          updateMusicUI(false);
        }).catch(() => {});
      } else if (experienceStarted) {
        const active = getActiveAudio();
        if (active) {
          updateMusicUI(active.paused);
          updatePlaylistProgress();
        }
      }
    }
  });

  function updateMusicUI(isPaused) {
    musicBtn.classList.toggle('is-paused', isPaused);
    musicLabel.textContent = isPaused ? 'Paused' : 'Playing';
    musicBtn.dataset.trackIdx = currentTrackKey === 'default' ? String(playlistIndex) : currentTrackKey;
    renderPlaylistUI();
    syncMainMediaSession();
  }

  function toggleActiveMusic() {
    const active = getActiveAudio();
    if (active.paused || isAnyVideoPlaying()) {
      pauseAllVideos();
      musicManuallyPaused = false;
      pausedByVideo = false;
      stopAllOtherTracks(currentTrackKey);
      active.muted = false;
      try { active.volume = 1; } catch (_) {}
      active.play().then(() => updateMusicUI(false)).catch(() => {});
    } else {
      musicManuallyPaused = true;
      pausedByVideo = false;
      cancelMainFade();
      Object.values(audioPool).forEach((ch) => { if (!ch.paused) ch.pause(); });
      updateMusicUI(true);
    }
  }

  musicBtn.addEventListener('click', toggleActiveMusic);
  if (musicListBtn) {
    musicListBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setPlaylistPopupOpen(!playlistPopupOpen);
    });
  }
  if (mpCloseBtn) mpCloseBtn.addEventListener('click', () => setPlaylistPopupOpen(false));
  if (mpToggleBtn) mpToggleBtn.addEventListener('click', toggleActiveMusic);
  if (mpPrevBtn) mpPrevBtn.addEventListener('click', playPrevPlaylistTrack);
  if (mpNextBtn) mpNextBtn.addEventListener('click', () => playNextPlaylistTrack(false));
  if (mpProgressBar) {
    mpProgressBar.addEventListener('click', (e) => {
      const active = getActiveAudio();
      if (!active || !Number.isFinite(active.duration) || active.duration <= 0) return;
      const rect = mpProgressBar.getBoundingClientRect();
      const ratio = clamp01((e.clientX - rect.left) / rect.width);
      active.currentTime = ratio * active.duration;
      updatePlaylistProgress();
      syncMainMediaPosition(true);
    });
  }
  document.addEventListener('click', (e) => {
    if (!playlistPopupOpen) return;
    const hudWrap = document.getElementById('music-hud-wrap');
    if (hudWrap && !hudWrap.contains(e.target)) {
      setPlaylistPopupOpen(false);
    }
  });

  function switchMusicTrack(trackKey, sceneId = '') {
    if (!experienceStarted || !trackKey || !audioPool[trackKey]) return;
    // Saat berpindah bab, izinkan musik khusus bab aktif lagi jika sebelumnya user override
    if (trackKey !== 'default' && manualPlaylistOverride) {
      manualPlaylistOverride = false;
    }
    if (trackKey === 'default') {
      const minIdx = sceneId && MAIN_SCENE_MIN_TRACK[sceneId] !== undefined ? MAIN_SCENE_MIN_TRACK[sceneId] : null;
      if (minIdx !== null && !manualPlaylistOverride && !hasPassedIntroTrack && playlistIndex < minIdx) {
        hasPassedIntroTrack = true;
        playPlaylistTrack(minIdx, false, { smoothFade: true });
        return;
      }
    }
    if (trackKey === currentTrackKey) return;
    currentTrackKey = trackKey;
    cancelMainFade();
    stopAllOtherTracks(trackKey);

    const nextAudio = audioPool[trackKey];
    if (!musicManuallyPaused && !isAnyVideoPlaying()) {
      nextAudio.muted = false;
      try { nextAudio.volume = 1; } catch (_) {}
      nextAudio.play().then(() => updateMusicUI(false)).catch(() => {});
    } else {
      renderPlaylistUI();
      syncMainMediaSession();
    }
  }

  /* Fullscreen Video Stage + Native Fullscreen Lock (never skips active slide) */
  const videoFullView = document.getElementById('videoFullView');
  const videoFullStage = document.getElementById('videoFullStage');
  const videoFullCaption = document.getElementById('videoFullCaption');
  const closeVideoFullBtn = document.getElementById('closeVideoFullBtn');
  let videoFullOpen = false;
  let activeFsVideo = null;
  let activeFsPlaceholder = null;
  let lockedVideoState = null;

  function getNativeFullscreenVideo() {
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
    if (!fsEl) return null;
    if (fsEl.tagName === 'VIDEO') return fsEl;
    if (videoFullView && fsEl === videoFullView && activeFsVideo) return activeFsVideo;
    return null;
  }

  function isVideoFullscreenActive() {
    return Boolean(videoFullOpen || getNativeFullscreenVideo());
  }

  function syncBodyModalLock() {
    document.body.classList.toggle('media-modal-open', Boolean(lightboxOpen || videoFullOpen));
  }

  function findVideoSlideContext(videoEl) {
    const sceneEl = videoEl.closest('.scene-track') || allScenes.find((s) => s.id === lastActiveSceneId) || null;
    const chapterRef = memorySceneRefs.find((r) => r.section === sceneEl) || null;
    let cardIndex = 0;
    if (chapterRef && chapterRef.cards.length) {
      const cardEl = videoEl.closest('.memory-card');
      const idx = chapterRef.cards.indexOf(cardEl);
      if (idx >= 0) cardIndex = idx;
      else cardIndex = chapterRef.activeIndex;
    }
    return {
      sceneEl,
      chapterRef,
      cardIndex,
      scrollY: window.scrollY || window.pageYOffset || 0
    };
  }

  function lockVideoSlide(videoEl) {
    if (!lockedVideoState) {
      lockedVideoState = findVideoSlideContext(videoEl);
    }
    videoEl.dataset.fsActive = '1';
  }

  function unlockVideoSlide() {
    const prevLock = lockedVideoState;
    lockedVideoState = null;
    if (activeFsVideo) delete activeFsVideo.dataset.fsActive;
    document.querySelectorAll('video[data-fs-active="1"]').forEach((v) => {
      delete v.dataset.fsActive;
    });
    if (prevLock) {
      const restoreY = prevLock.scrollY;
      window.scrollTo(0, restoreY);
      smoothedY = restoreY;
      if (prevLock.chapterRef) {
        prevLock.chapterRef.activeIndex = prevLock.cardIndex;
        prevLock.chapterRef.pendingIndex = null;
      }
      setTimeout(() => {
        if (!isVideoFullscreenActive()) {
          measureLayout(true);
          window.scrollTo(0, restoreY);
          smoothedY = restoreY;
        }
      }, 90);
    }
  }

  function openVideoFullscreen(videoEl, caption = '') {
    if (!videoEl || !videoFullView || !videoFullStage) return;
    if (videoFullOpen && activeFsVideo === videoEl) return;
    if (videoFullOpen) closeVideoFullscreen();

    clearTimeout(videoResumeTimer);
    pauseAllVideos(videoEl);
    lockVideoSlide(videoEl);

    activeFsVideo = videoEl;
    activeFsPlaceholder = document.createComment('video-fs-anchor');
    videoEl.parentNode.insertBefore(activeFsPlaceholder, videoEl);
    videoEl.controls = true;
    videoFullStage.appendChild(videoEl);
    if (videoFullCaption) videoFullCaption.textContent = caption || '';

    videoFullOpen = true;
    videoFullView.classList.add('open');
    videoFullView.setAttribute('aria-hidden', 'false');
    syncBodyModalLock();

    if (videoEl.paused) {
      videoEl.play().catch(() => {});
    }
    // Best-effort native fullscreen on top-level modal (falls back cleanly to pure CSS 100dvh fullscreen)
    const reqFs = videoFullView.requestFullscreen || videoFullView.webkitRequestFullscreen;
    if (typeof reqFs === 'function') {
      try {
        const res = reqFs.call(videoFullView);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
  }

  function closeVideoFullscreen() {
    if (!videoFullOpen && !activeFsVideo) return;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
    if (fsEl && fsEl === videoFullView) {
      const exitFs = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exitFs === 'function') {
        try {
          const res = exitFs.call(document);
          if (res && typeof res.catch === 'function') res.catch(() => {});
        } catch (_) {}
      }
    }

    if (activeFsVideo && activeFsPlaceholder && activeFsPlaceholder.parentNode) {
      activeFsPlaceholder.parentNode.insertBefore(activeFsVideo, activeFsPlaceholder);
      activeFsPlaceholder.parentNode.removeChild(activeFsPlaceholder);
    }
    if (activeFsVideo) delete activeFsVideo.dataset.fsActive;
    activeFsVideo = null;
    activeFsPlaceholder = null;
    videoFullOpen = false;
    if (videoFullView) {
      videoFullView.classList.remove('open');
      videoFullView.setAttribute('aria-hidden', 'true');
    }
    syncBodyModalLock();
    unlockVideoSlide();
  }

  if (closeVideoFullBtn) {
    closeVideoFullBtn.addEventListener('click', closeVideoFullscreen);
  }
  if (videoFullView) {
    videoFullView.addEventListener('click', (e) => {
      if (e.target === videoFullView || e.target === videoFullStage) {
        closeVideoFullscreen();
      }
    });
  }

  function onAnyNativeFullscreenChange() {
    const nativeVid = getNativeFullscreenVideo();
    if (nativeVid) {
      lockVideoSlide(nativeVid);
    } else if (!videoFullOpen && lockedVideoState) {
      unlockVideoSlide();
    }
  }
  document.addEventListener('fullscreenchange', onAnyNativeFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onAnyNativeFullscreenChange);

  function pauseAllVideos(exceptVideo = null) {
    document.querySelectorAll('video').forEach((vid) => {
      if (vid !== exceptVideo && !vid.paused) vid.pause();
    });
  }

  function setupVideoPlayers() {
    document.querySelectorAll('.memory-card-media').forEach((wrap) => {
      const video = wrap.querySelector('video');
      const playBtn = wrap.querySelector('.card-play-btn');
      const fsBtn = wrap.querySelector('.video-fs-btn');
      if (!video || !playBtn) return;

      const caption = wrap.dataset.videoCaption || '';

      playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (video.paused) {
          clearTimeout(videoResumeTimer);
          pauseAllVideos(video);
          video.controls = true;
          wrap.classList.add('has-controls');
          video.play().catch(() => {});
        } else {
          video.pause();
        }
      });

      if (fsBtn) {
        fsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openVideoFullscreen(video, caption);
        });
      }

      // iOS native video fullscreen hooks
      video.addEventListener('webkitbeginfullscreen', () => lockVideoSlide(video));
      video.addEventListener('webkitendfullscreen', () => {
        if (!videoFullOpen) unlockVideoSlide();
      });

      video.addEventListener('play', () => {
        clearTimeout(videoResumeTimer);
        wrap.classList.add('is-playing', 'has-controls');
        video.controls = true;
        pauseAllVideos(video);
        const active = getActiveAudio();
        if (!active.paused) {
          pausedByVideo = true;
          active.pause();
        }
        updateMusicUI(true);
      });

      const handleStop = () => {
        wrap.classList.remove('is-playing');
        clearTimeout(videoResumeTimer);
        videoResumeTimer = setTimeout(() => {
          if (!document.hidden && !isAnyVideoPlaying() && pausedByVideo && !musicManuallyPaused && experienceStarted) {
            const active = getActiveAudio();
            stopAllOtherTracks(currentTrackKey);
            active.muted = false;
            try { active.volume = 1; } catch (_) {}
            active.play().then(() => {
              pausedByVideo = false;
              updateMusicUI(false);
            }).catch(() => {});
          }
        }, 80);
      };

      video.addEventListener('pause', handleStop);
      video.addEventListener('ended', handleStop);
    });
  }

  setupVideoPlayers();

  /* Lightbox with Zoom-In / Zoom-Out / Double-Tap / Wheel / Pinch-to-Zoom / Pan */
  const fullView = document.getElementById('fullView');
  const fullImgStage = document.getElementById('fullImgStage');
  const imgFull = document.getElementById('imgFull');
  const captionFull = document.getElementById('captionFull');
  const downloadBtn = document.getElementById('downloadBtn');
  const closeFullBtn = document.getElementById('closeFullBtn');
  const zoomInBtn = document.getElementById('zoomInBtn');
  const zoomOutBtn = document.getElementById('zoomOutBtn');
  const zoomResetBtn = document.getElementById('zoomResetBtn');
  let lightboxOpen = false;
  let lbScale = 1;
  let lbX = 0;
  let lbY = 0;
  let lbPointerDown = false;
  let lbMoved = false;
  let lbStartX = 0;
  let lbStartY = 0;
  let lbOriginX = 0;
  let lbOriginY = 0;
  let lbTouchStartY = 0;
  let lbPinchStartDist = 0;
  let lbPinchStartScale = 1;
  let lbLastTapTime = 0;
  let lbSavedScrollY = 0;

  function clampLightboxPan() {
    if (!fullImgStage || !imgFull || lbScale <= 1.01) {
      lbX = 0;
      lbY = 0;
      return;
    }
    const maxX = ((imgFull.offsetWidth || 300) * (lbScale - 1)) / 2 + 80;
    const maxY = ((imgFull.offsetHeight || 300) * (lbScale - 1)) / 2 + 80;
    lbX = clamp(lbX, -maxX, maxX);
    lbY = clamp(lbY, -maxY, maxY);
  }

  function applyLightboxTransform(instant = false) {
    clampLightboxPan();
    imgFull.classList.toggle('is-zoomed', lbScale > 1.02);
    imgFull.classList.toggle('is-dragging', instant);
    imgFull.style.transform = `translate3d(${lbX.toFixed(1)}px, ${lbY.toFixed(1)}px, 0) scale(${lbScale.toFixed(3)})`;
    imgFull.dataset.zs = lbScale.toFixed(2);
    imgFull.dataset.zx = lbX.toFixed(1);
    imgFull.dataset.zy = lbY.toFixed(1);
    if (zoomResetBtn) zoomResetBtn.textContent = `${Math.round(lbScale * 100)}%`;
  }

  function setLightboxZoom(nextScale, focusClientX = null, focusClientY = null, instant = false) {
    const clampedScale = clamp(nextScale, 1, 4);
    if (clampedScale <= 1.01) {
      lbScale = 1;
      lbX = 0;
      lbY = 0;
      applyLightboxTransform(instant);
      return;
    }
    if (focusClientX !== null && focusClientY !== null && fullImgStage) {
      const rect = fullImgStage.getBoundingClientRect();
      const cx = focusClientX - (rect.left + rect.width / 2);
      const cy = focusClientY - (rect.top + rect.height / 2);
      const ratio = clampedScale / lbScale;
      lbX = cx - (cx - lbX) * ratio;
      lbY = cy - (cy - lbY) * ratio;
    }
    lbScale = clampedScale;
    applyLightboxTransform(instant);
  }

  function openFull(src, caption = '') {
    lbSavedScrollY = window.scrollY || window.pageYOffset || 0;
    imgFull.src = src;
    captionFull.textContent = caption;
    downloadBtn.href = src;
    lbScale = 1;
    lbX = 0;
    lbY = 0;
    lightboxOpen = true;
    fullView.classList.add('open');
    fullView.setAttribute('aria-hidden', 'false');
    syncBodyModalLock();
    applyLightboxTransform(true);
  }

  function closeFull() {
    if (!lightboxOpen) return;
    lightboxOpen = false;
    lbScale = 1;
    lbX = 0;
    lbY = 0;
    applyLightboxTransform(true);
    fullView.classList.remove('open');
    fullView.setAttribute('aria-hidden', 'true');
    syncBodyModalLock();
    window.scrollTo(0, lbSavedScrollY);
  }

  window.openFull = openFull;
  window.closeFull = closeFull;
  closeFullBtn.addEventListener('click', closeFull);
  if (zoomInBtn) zoomInBtn.addEventListener('click', () => setLightboxZoom(lbScale + 0.5));
  if (zoomOutBtn) zoomOutBtn.addEventListener('click', () => setLightboxZoom(lbScale - 0.5));
  if (zoomResetBtn) zoomResetBtn.addEventListener('click', () => setLightboxZoom(1));

  fullView.addEventListener('click', (e) => {
    if (e.target === fullView || e.target === fullImgStage) closeFull();
  });

  if (fullImgStage) {
    fullImgStage.addEventListener('wheel', (e) => {
      if (!lightboxOpen) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.35 : -0.35;
      setLightboxZoom(lbScale + delta, e.clientX, e.clientY, true);
    }, { passive: false });

    // Click to toggle zoom on mouse/desktop (skip after touch tap or drag)
    let lbLastTouchMs = 0;
    imgFull.addEventListener('click', (e) => {
      e.stopPropagation();
      if (Date.now() - lbLastTouchMs < 450 || lbMoved) {
        lbMoved = false;
        return;
      }
      if (lbScale > 1.05) setLightboxZoom(1);
      else setLightboxZoom(2.25, e.clientX, e.clientY);
    });

    imgFull.addEventListener('mousedown', (e) => {
      if (lbScale <= 1.02) return;
      e.preventDefault();
      lbPointerDown = true;
      lbMoved = false;
      lbStartX = e.clientX;
      lbStartY = e.clientY;
      lbOriginX = lbX;
      lbOriginY = lbY;
    });
    window.addEventListener('mousemove', (e) => {
      if (!lbPointerDown || !lightboxOpen) return;
      const dx = e.clientX - lbStartX;
      const dy = e.clientY - lbStartY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) lbMoved = true;
      lbX = lbOriginX + dx;
      lbY = lbOriginY + dy;
      applyLightboxTransform(true);
    });
    window.addEventListener('mouseup', () => {
      if (!lbPointerDown) return;
      lbPointerDown = false;
      imgFull.classList.remove('is-dragging');
    });

    // Touch: 2-finger pinch zoom + 1-finger pan when zoomed + double-tap zoom + swipe-down close at 1x
    fullImgStage.addEventListener('touchstart', (e) => {
      if (!lightboxOpen) return;
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        lbPinchStartDist = Math.hypot(dx, dy) || 1;
        lbPinchStartScale = lbScale;
      } else if (e.touches.length === 1) {
        lbTouchStartY = e.touches[0].clientY;
        lbStartX = e.touches[0].clientX;
        lbStartY = e.touches[0].clientY;
        lbOriginX = lbX;
        lbOriginY = lbY;
        lbMoved = false;
      }
    }, { passive: true });

    fullImgStage.addEventListener('touchmove', (e) => {
      if (!lightboxOpen) return;
      e.preventDefault();
      if (e.touches.length === 2 && lbPinchStartDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const my = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        setLightboxZoom(lbPinchStartScale * (dist / lbPinchStartDist), mx, my, true);
        lbMoved = true;
      } else if (e.touches.length === 1 && lbScale > 1.02) {
        const dx = e.touches[0].clientX - lbStartX;
        const dy = e.touches[0].clientY - lbStartY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) lbMoved = true;
        lbX = lbOriginX + dx;
        lbY = lbOriginY + dy;
        applyLightboxTransform(true);
      }
    }, { passive: false });

    fullImgStage.addEventListener('touchend', (e) => {
      if (!lightboxOpen) return;
      if (e.touches.length < 2) lbPinchStartDist = 0;
      if (e.touches.length === 0 && e.changedTouches.length) {
        lbLastTouchMs = Date.now();
        imgFull.classList.remove('is-dragging');
        const ct = e.changedTouches[0];
        if (!lbMoved) {
          const now = Date.now();
          if (now - lbLastTapTime < 280) {
            lbLastTapTime = 0;
            if (lbScale > 1.05) setLightboxZoom(1);
            else setLightboxZoom(2.25, ct.clientX, ct.clientY);
            return;
          }
          lbLastTapTime = now;
        } else if (lbScale <= 1.02 && ct.clientY - lbTouchStartY > 75) {
          closeFull();
        }
      }
    }, { passive: true });
  }

  // Allow clicking active Polaroid photo in Chapter 01 cover to zoom as well
  const polaroidPhotoWrap = document.querySelector('.polaroid-photo-wrap');
  if (polaroidPhotoWrap) {
    polaroidPhotoWrap.addEventListener('click', () => {
      if (bookCoverLayer && bookCoverLayer.style.pointerEvents === 'none') {
        const activeImg = polaroidPhotoWrap.querySelector('.stack-frame.active');
        if (activeImg) {
          openFull(activeImg.getAttribute('src') || activeImg.src, stackLabel ? stackLabel.textContent : '');
        }
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (videoFullOpen) closeVideoFullscreen();
      else if (lightboxOpen) closeFull();
      else if (playlistPopupOpen) setPlaylistPopupOpen(false);
      else if (letterState === 'open') closeLetter();
    }
  });

  function smoothScrollToY(targetTop) {
    window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  }

  function stepMemoryChapter(chapterId, delta) {
    const ref = memorySceneRefs.find((r) => r.config.id === chapterId);
    if (!ref || ref.config.items.length <= 1) return;
    const count = ref.config.items.length;
    const baseIdx = ref.pendingIndex !== null ? ref.pendingIndex : ref.activeIndex;
    const nextIdx = clamp(baseIdx + delta, 0, count - 1);
    ref.pendingIndex = nextIdx;
    clearTimeout(ref.pendingTimer);
    ref.pendingTimer = setTimeout(() => { ref.pendingIndex = null; }, 720);

    const m = getSceneMetrics(ref.section);
    const scrollable = Math.max(1, m.height - stableVh);
    const targetP = count === 1 ? 0.5 : 0.22 + (nextIdx / (count - 1)) * 0.68;
    smoothScrollToY(m.top + targetP * scrollable);
  }

  /* Subtle Synthesized Tactile Paper & Wax Foley SFX (Web Audio, Zero External Files) */
  let sfxCtx = null;
  let noiseBuffer = null;
  let lastPaperSfxAt = 0;

  function ensureSfxAudio() {
    if (!experienceStarted || musicManuallyPaused || isAnyVideoPlaying()) return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!sfxCtx) {
      sfxCtx = new Ctx();
      const len = Math.floor(sfxCtx.sampleRate * 0.6);
      noiseBuffer = sfxCtx.createBuffer(1, len, sfxCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.12) * 1.4;
      }
    }
    if (sfxCtx.state === 'suspended') sfxCtx.resume().catch(() => {});
    return sfxCtx;
  }

  function playPaperTurnSfx(gainPeak = 0.065) {
    const nowMs = performance.now();
    if (nowMs - lastPaperSfxAt < 650) return;
    const ctx = ensureSfxAudio();
    if (!ctx || !noiseBuffer) return;
    lastPaperSfxAt = nowMs;

    const t0 = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(680, t0);
    filter.frequency.exponentialRampToValueAtTime(1650, t0 + 0.22);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + 0.26);
  }

  function playWaxCrackSfx() {
    const ctx = ensureSfxAudio();
    if (!ctx || !noiseBuffer) return;
    const t0 = ctx.currentTime;

    // Crisp wax snap
    const snap = ctx.createBufferSource();
    snap.buffer = noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1950, t0);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t0);
    sg.gain.linearRampToValueAtTime(0.095, t0 + 0.008);
    sg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
    snap.connect(hp).connect(sg).connect(ctx.destination);
    snap.start(t0);
    snap.stop(t0 + 0.065);

    // Follow-up soft envelope flap rustle
    const flap = ctx.createBufferSource();
    flap.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(880, t0 + 0.12);
    bp.frequency.exponentialRampToValueAtTime(1450, t0 + 0.34);
    bp.Q.value = 1.2;
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.0001, t0 + 0.12);
    fg.gain.linearRampToValueAtTime(0.06, t0 + 0.18);
    fg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.38);
    flap.connect(bp).connect(fg).connect(ctx.destination);
    flap.start(t0 + 0.12);
    flap.stop(t0 + 0.40);
  }

  function playPaperUnfoldSfx() {
    const ctx = ensureSfxAudio();
    if (!ctx || !noiseBuffer) return;
    const t0 = ctx.currentTime;

    [0, 0.17].forEach((offset, i) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 740 : 620, t0 + offset);
      bp.frequency.exponentialRampToValueAtTime(i === 0 ? 1320 : 1100, t0 + offset + 0.18);
      bp.Q.value = 1.1;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + offset);
      g.gain.linearRampToValueAtTime(0.068, t0 + offset + 0.045);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.21);

      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(t0 + offset);
      src.stop(t0 + offset + 0.23);
    });
  }

  const waxSealBtn = document.getElementById('wax-seal');
  const waxHalfLeft = document.getElementById('wax-half-left');
  const waxHalfRight = document.getElementById('wax-half-right');
  const waxCrackGlow = document.getElementById('wax-crack-glow');
  const waxCrumbs = Array.from(document.querySelectorAll('.wax-crumb'));
  const envelopeOpenHit = document.getElementById('envelope-open-hit');
  const closeLetterBtn = document.getElementById('close-letter-btn');
  const closeLetterBackBtn = document.getElementById('close-letter-back-btn');
  const letterFlipper = document.getElementById('letter-flipper');
  const letterSideBack = document.getElementById('letter-side-back');
  const letterFlipHint = document.getElementById('letter-flip-hint');
  const letterDogear = document.getElementById('letter-dogear');
  const flipLetterBackBtn = document.getElementById('flip-letter-back-btn');
  const flipLetterFrontBtn = document.getElementById('flip-letter-front-btn');
  const openSecretBookBtn = document.getElementById('open-secret-book-btn');
  const pageFadeVeil = document.getElementById('page-fade-veil');
  const sceneLetterEl = document.getElementById('scene-letter');

  document.getElementById('replay-btn').addEventListener('click', () => {
    if (letterState !== 'closed') { nudgeCloseButton(); return; }
    hasClosedLetterOnce = false;
    letterStageHint.textContent = 'Klik amplop atau segel lilinnya untuk membuka surat';
    smoothScrollToY(0);
  });

  /* Scene Element References */
  const allScenes = Array.from(document.querySelectorAll('.scene-track'));
  const ephemeraField = document.getElementById('ephemera-field');
  const ephemeraItems = Array.from(document.querySelectorAll('.ephemera-item, .paper-scrap'));

  const sceneCover = document.getElementById('scene-cover');
  const bookCoverLayer = document.getElementById('book-cover-layer');
  const coverSticker = document.getElementById('cover-sticker');
  const scrollCue = document.getElementById('scroll-cue');
  const introPolaroidStage = document.getElementById('intro-polaroid-stage');
  const stackFrames = Array.from(document.querySelectorAll('.stack-frame'));
  const stackLabel = document.getElementById('stack-label');

  const sceneVellum = document.getElementById('scene-vellum');
  const vellumSheet = document.getElementById('vellum-sheet');
  const vellumUnder = document.getElementById('vellum-underneath');

  const sceneStats = document.getElementById('scene-stats');
  const statCard1 = document.getElementById('stat-card-1');
  const statCard2 = document.getElementById('stat-card-2');
  const statCard3 = document.getElementById('stat-card-3');
  const statNum1 = document.getElementById('stat-num-1');
  const statNum2 = document.getElementById('stat-num-2');
  const moodBar1 = document.getElementById('mood-bar-1');
  const moodBar2 = document.getElementById('mood-bar-2');
  const moodBar3 = document.getElementById('mood-bar-3');
  const moodPills = [
    document.getElementById('mood-pill-1'),
    document.getElementById('mood-pill-2'),
    document.getElementById('mood-pill-3')
  ];
  const happyGifImg = document.getElementById('happy-gif-img');
  const happyStamp = document.getElementById('happy-stamp');
  const happyWhisper = document.getElementById('happy-whisper');
  const prankSticky = document.getElementById('prank-sticky');
  const statsFooterNote = document.getElementById('stats-footer-note');

  const sceneReflection = document.getElementById('scene-reflection');
  const reflectionSheet = document.getElementById('reflection-sheet');

  const letterStageHeader = document.getElementById('letter-stage-header');
  const letterStageHint = document.getElementById('letter-stage-hint');
  const envRig = document.getElementById('env3d-rig');
  const envFlapWrap = document.getElementById('env3d-flap-wrap');
  const envFlapFaces = Array.from(envFlapWrap.querySelectorAll('.env3d-flap-outer, .env3d-flap-inner'));
  const envBodyParts = Array.from(envRig.querySelectorAll('.env-part')).filter((el) => el !== envFlapWrap);
  const fullLetterPaper = document.getElementById('full-letter-paper');
  const foldTop = document.getElementById('fold-top');
  const foldBottom = document.getElementById('fold-bottom');
  const shadeTop = document.getElementById('shade-top');
  const shadeBottom = document.getElementById('shade-bottom');

  const sceneClosing = document.getElementById('scene-closing');
  const closingCard = document.getElementById('closing-card');

  /* Zero-Thrash Cached Scene Layout Metrics (immune to Android Chrome URL-bar jitter) */
  const sceneMetrics = new Map();
  let stableVh = window.innerHeight || 800;
  let lastViewportWidth = window.innerWidth || 390;
  let fwReady = false;
  let letterState = 'closed';
  let lockedLetterY = 0;

  function measureLayout(forceVh = false) {
    if (isVideoFullscreenActive()) return;
    const curW = window.innerWidth || 390;
    let vhChanged = false;
    if (forceVh || !isTouchDevice || Math.abs(curW - lastViewportWidth) > 20) {
      stableVh = window.innerHeight || 800;
      lastViewportWidth = curW;
      vhChanged = true;
    }
    allScenes.forEach((el) => {
      sceneMetrics.set(el, { top: el.offsetTop, height: el.offsetHeight });
    });
    if (letterState !== 'closed' && sceneLetterEl) {
      const lm = getSceneMetrics(sceneLetterEl);
      lockedLetterY = lm.top + Math.max(1, lm.height - stableVh) * 0.45;
      window.scrollTo(0, lockedLetterY);
    }
    if (vhChanged && fwReady) {
      resizeFireworks();
    }
  }

  function getSceneMetrics(el) {
    const cached = sceneMetrics.get(el);
    if (cached) return cached;
    return { top: el.offsetTop, height: el.offsetHeight };
  }

  function isSceneNearViewport(el, scrollY) {
    const m = getSceneMetrics(el);
    return (m.top + m.height >= scrollY - stableVh * 1.15) && (m.top <= scrollY + stableVh * 2.15);
  }

  measureLayout(true);
  window.addEventListener('load', () => measureLayout(true));
  window.addEventListener('orientationchange', () => setTimeout(() => { measureLayout(true); resizeFireworks(); }, 220));
  window.addEventListener('resize', () => measureLayout(false));

  function getSceneProgress(el, scrollY) {
    const m = getSceneMetrics(el);
    const scrollable = Math.max(1, m.height - stableVh);
    return clamp01((scrollY - m.top) / scrollable);
  }

  let coverWasOpenedSfx = false;

  function renderSceneCover(p) {
    const openT = easeInOutCubic(seg(p, 0.0, 0.42));
    if (openT > 0.16 && !coverWasOpenedSfx) {
      coverWasOpenedSfx = true;
      playPaperTurnSfx(0.07);
    } else if (openT < 0.05) {
      coverWasOpenedSfx = false;
    }
    bookCoverLayer.style.transform = `translate3d(${-108 * openT}%, 0, 0) perspective(1600px) rotateY(${-16 * openT}deg)`;
    bookCoverLayer.style.opacity = `${1 - seg(p, 0.34, 0.44)}`;
    bookCoverLayer.style.pointerEvents = openT > 0.7 ? 'none' : 'auto';

    coverSticker.style.transform = `rotate(${lerp(-11, -18, openT)}deg) translate3d(${lerp(0, -45, openT)}px, ${lerp(0, 18, openT)}px, 0)`;
    scrollCue.style.opacity = `${1 - seg(p, 0.0, 0.14)}`;

    const stackT = seg(p, 0.35, 0.84);
    const frameIdx = Math.min(stackFrames.length - 1, Math.floor(stackT * stackFrames.length));
    stackFrames.forEach((img, i) => img.classList.toggle('active', i === frameIdx));
    if (stackLabel) stackLabel.textContent = STACK_LABELS[frameIdx] || '';

    const exitT = easeInOutCubic(seg(p, 0.84, 1.0));
    const introScale = lerp(0.92, 1.0, easeOutCubic(seg(p, 0.18, 0.42)));
    introPolaroidStage.style.transform = `translate3d(0, ${-120 * exitT}px, 0) rotate(${lerp(0, -5, exitT)}deg) scale(${lerp(introScale, 0.94, exitT)})`;
    introPolaroidStage.style.opacity = `${1 - exitT * 0.85}`;
  }

  function renderSceneVellum(p) {
    const slideT = easeInOutCubic(seg(p, 0.12, 0.62));
    vellumSheet.style.transform = `translate3d(${108 * slideT}%, 0, 0) rotate(${lerp(0, 2.5, slideT)}deg)`;
    vellumSheet.style.opacity = `${1 - seg(p, 0.54, 0.66)}`;
    vellumSheet.style.pointerEvents = slideT > 0.7 ? 'none' : 'auto';

    const revealT = easeOutCubic(seg(p, 0.15, 0.55));
    vellumUnder.style.transform = `scale(${lerp(0.93, 1.0, revealT)}) translate3d(0, ${lerp(18, 0, revealT)}px, 0)`;

    setPathProgress(drawPaths.get('vellum-oval'), easeOutCubic(seg(p, 0.46, 0.68)));
    setPathProgress(drawPaths.get('vellum-frame'), easeOutCubic(seg(p, 0.56, 0.82)));
    setPathProgress(drawPaths.get('vellum-sig'), easeOutCubic(seg(p, 0.74, 0.92)));
  }

  function renderSceneStats(p) {
    setPathProgress(drawPaths.get('stats-oval'), easeOutCubic(seg(p, 0.02, 0.16)));
    const isMobile = window.innerWidth <= 760;

    // Active progress pill tab
    const activeMoodIdx = p < 0.32 ? 0 : (p < 0.56 ? 1 : 2);
    moodPills.forEach((pill, i) => {
      if (pill) pill.classList.toggle('active', i === activeMoodIdx);
    });

    // Card 01: Sedih (on mobile tucks smoothly behind as a tilted index card)
    const t1 = easeOutCubic(seg(p, 0.03, 0.20));
    const c1Out = isMobile ? easeInOutCubic(seg(p, 0.28, 0.40)) : 0;
    const c1Back = isMobile ? easeInOutCubic(seg(p, 0.52, 0.64)) : 0;
    statCard1.style.opacity = `${t1 * lerp(1, 0.42, c1Out) * lerp(1, 0.45, c1Back)}`;
    statCard1.style.zIndex = isMobile ? '1' : '';
    statCard1.style.transform = isMobile
      ? `translate3d(${lerp(0, -14, c1Out)}px, ${lerp(46, 0, t1) - 10 * c1Out}px, 0) rotate(${lerp(-5, -1.8, t1) - 4.8 * c1Out}deg) scale(${lerp(1, 0.93, c1Out)})`
      : `translate3d(0, ${lerp(48, 0, t1)}px, 0) rotate(${lerp(-5, -2.2, t1)}deg)`;
    const p1 = seg(p, 0.06, 0.24);
    const n1 = Math.round(lerp(0, 15, p1));
    statNum1.textContent = n1 >= 15 ? '15+' : `${n1}`;
    if (moodBar1) moodBar1.style.width = `${(easeOutCubic(p1) * 64).toFixed(1)}%`;

    // Card 02: Pusing / Stress
    const t2 = easeOutCubic(seg(p, 0.26, 0.42));
    const c2Out = isMobile ? easeInOutCubic(seg(p, 0.52, 0.64)) : 0;
    statCard2.style.opacity = `${t2 * lerp(1, 0.46, c2Out)}`;
    statCard2.style.zIndex = isMobile ? '2' : '';
    statCard2.style.transform = isMobile
      ? `translate3d(${lerp(0, 14, c2Out)}px, ${lerp(56, 0, t2) - 8 * c2Out}px, 0) rotate(${lerp(5, 1.4, t2) + 4.4 * c2Out}deg) scale(${lerp(1, 0.94, c2Out)})`
      : `translate3d(0, ${lerp(54, 0, t2)}px, 0) rotate(${lerp(4.5, 1.4, t2)}deg)`;
    const p2 = seg(p, 0.30, 0.48);
    const n2 = Math.round(lerp(0, 999, p2));
    statNum2.textContent = n2 >= 999 ? '999+' : `${n2}`;
    if (moodBar2) moodBar2.style.width = `${(easeOutCubic(p2) * 100).toFixed(1)}%`;

    // Card 03: Bahagia + Prank Strikethrough Reveal
    const t3 = easeOutCubic(seg(p, 0.50, 0.64));
    statCard3.style.opacity = `${t3}`;
    statCard3.style.zIndex = isMobile ? '4' : '';
    statCard3.style.transform = `translate3d(0, ${lerp(56, 0, t3)}px, 0) rotate(${lerp(-4, -1.2, t3)}deg)`;

    const stickyIn = easeOutCubic(seg(p, 0.66, 0.74));
    const stickyOut = easeInOutCubic(seg(p, 0.78, 0.86));
    const stickyVis = stickyIn * (1 - stickyOut);
    prankSticky.style.opacity = `${stickyVis}`;
    prankSticky.style.transform = `translate3d(${lerp(0, 96, stickyOut)}px, ${lerp(24, -44, stickyOut)}px, 0) rotate(${lerp(-8, 20, stickyOut)}deg) scale(${lerp(0.84, 1, stickyIn)})`;

    const isRevealed = p >= 0.80;
    statCard3.classList.toggle('is-revealed', isRevealed);
    const targetSrc = isRevealed ? happyGifImg.dataset.happy : happyGifImg.dataset.scared;
    if (happyGifImg.getAttribute('src') !== targetSrc) {
      happyGifImg.setAttribute('src', targetSrc);
    }
    if (happyStamp) happyStamp.textContent = isRevealed ? 'FAVORITE ★' : 'PLOT TWIST';
    if (happyWhisper) {
      happyWhisper.textContent = isRevealed
        ? '“Bercanda lah, bahagianya gak kehitung!”'
        : '“Loh masa cuma segitu doang…?”';
    }
    if (moodBar3) {
      const bar3Pct = isRevealed ? lerp(18, 100, easeOutCubic(seg(p, 0.80, 0.92))) : lerp(0, 18, seg(p, 0.54, 0.66));
      moodBar3.style.width = `${bar3Pct.toFixed(1)}%`;
    }

    const footT = easeOutCubic(seg(p, 0.86, 0.96));
    statsFooterNote.style.opacity = `${footT}`;
    statsFooterNote.style.transform = `translate3d(0, ${lerp(24, 0, footT)}px, 0)`;
  }

  function renderMemoryChapter(ref, p, scrollY) {
    const { config, section, curtain, ovalPath, crossFramePath, featuredFrame, cards, captionEl, counterEl } = ref;

    const m = getSceneMetrics(section);
    const vh = stableVh;
    const wipeEntry = clamp01((scrollY - (m.top - vh * 0.55)) / (vh * 1.08));
    const wipeT = easeInOutCubic(wipeEntry);
    if (config.wipeDir === 'wipe-left') {
      curtain.style.transform = `translate3d(${-108 * wipeT}%, 0, 0)`;
    } else if (config.wipeDir === 'wipe-right') {
      curtain.style.transform = `translate3d(${108 * wipeT}%, 0, 0)`;
    } else {
      curtain.style.transform = `translate3d(0, ${-108 * wipeT}%, 0)`;
    }

    setPathProgress(ovalPath, easeOutCubic(seg(p, 0.01, 0.16)));
    if (crossFramePath) setPathProgress(crossFramePath, easeOutCubic(seg(p, 0.04, 0.22)));

    if (config.featuredVideo && featuredFrame) {
      const fT = easeOutCubic(seg(p, 0.12, 0.42));
      featuredFrame.style.opacity = `${fT}`;
      featuredFrame.style.transform = `translate3d(0, ${lerp(36, 0, fT)}px, 0) rotate(${lerp(-4, -1, fT)}deg) scale(${lerp(0.92, 1, fT)})`;
      return;
    }

    const count = cards.length;
    const scrubT = seg(p, 0.22, 0.90);
    const floatIdx = count > 1 ? scrubT * (count - 1) : 0;
    const nearest = Math.round(floatIdx);
    const cardSpacing = window.innerWidth < 560 ? Math.round(window.innerWidth * 0.72) : 340;

    cards.forEach((card, i) => {
      const dist = i - floatIdx;
      const absD = Math.abs(dist);
      if (absD > 2.6) {
        card.style.opacity = '0';
        card.style.pointerEvents = 'none';
        return;
      }

      const x = dist * cardSpacing;
      const y = absD * 14;
      const scale = clamp(1 - absD * 0.12, 0.76, 1.0);
      const rot = dist * 3.8;
      const opacity = clamp(1 - absD * 0.38, 0, 1);
      const gray = clamp((absD - 0.15) * 1.15, 0, 0.92);

      card.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg) scale(${scale})`;
      card.style.opacity = `${opacity}`;
      card.style.zIndex = `${Math.round(20 - absD * 5)}`;
      card.style.pointerEvents = absD < 0.65 ? 'auto' : 'none';
      card.style.filter = gray > 0.05 ? `grayscale(${gray.toFixed(2)}) brightness(0.95)` : 'none';
    });

    if (nearest !== ref.activeIndex && !isVideoFullscreenActive()) {
      ref.activeIndex = nearest;
      cards.forEach((c, idx) => {
        if (idx !== nearest) {
          const v = c.querySelector('video');
          if (v && !v.paused && v.dataset.fsActive !== '1') v.pause();
        }
      });
      if (captionEl) {
        captionEl.textContent = config.items[nearest].caption || '';
        captionEl.classList.remove('reveal-ink');
        void captionEl.offsetWidth;
        captionEl.classList.add('reveal-ink');
      }
      if (ref.scribbleEl) {
        ref.scribbleEl.classList.remove('draw-again');
        void ref.scribbleEl.offsetWidth;
        ref.scribbleEl.classList.add('draw-again');
      }
      if (counterEl) counterEl.textContent = `${String(nearest + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}`;
    }
  }

  function renderSceneReflection(p) {
    const enterT = easeOutCubic(seg(p, 0.08, 0.48));
    const exitT = easeInOutCubic(seg(p, 0.72, 1.0));
    reflectionSheet.style.opacity = `${enterT * (1 - exitT * 0.85)}`;
    reflectionSheet.style.transform = `translate3d(0, ${lerp(48, 0, enterT) - 70 * exitT}px, 0) rotate(${lerp(-3, 0.6, enterT)}deg) scale(${lerp(0.94, 1, enterT)})`;
  }

  /* Single-Object 3D Envelope + Tri-Fold Letter State Machine & Scroll Lock */
  let letterAnimT = 0;
  let letterAnimStart = 0;
  let letterAnimFrom = 0;
  let letterAnimTo = 0;
  let letterAnimDur = 1800;
  let hasClosedLetterOnce = false;
  let unfoldSfxPlayed = false;
  let letterFlipped = false;
  let flipHintTimer = null;
  let flipCloseTimer = null;
  let nudgeTimer = null;

  const CRUMB_VECTORS = [
    { x: -34, y: -28, r: -40 },
    { x:  32, y: -32, r:  55 },
    { x: -42, y:  14, r: -70 },
    { x:  44, y:  10, r:  65 },
    { x: -16, y: -42, r: -25 },
    { x:  18, y:  28, r:  48 }
  ];

  function nudgeCloseButton() {
    const btn = letterFlipped && closeLetterBackBtn ? closeLetterBackBtn : closeLetterBtn;
    btn.classList.remove('nudge');
    void btn.offsetWidth;
    btn.classList.add('nudge');
    clearTimeout(nudgeTimer);
    nudgeTimer = setTimeout(() => btn.classList.remove('nudge'), 520);
  }

  function resetFlipHint() {
    clearTimeout(flipHintTimer);
    if (letterFlipHint) letterFlipHint.classList.remove('is-hint-visible');
    if (letterDogear) letterDogear.classList.remove('is-curled');
  }

  function scheduleFlipHint() {
    resetFlipHint();
    // Muncul halus ~6 detik setelah surat utama terbuka penuh
    flipHintTimer = setTimeout(() => {
      if (letterState === 'open' && !letterFlipped) {
        if (letterFlipHint) letterFlipHint.classList.add('is-hint-visible');
        if (letterDogear) letterDogear.classList.add('is-curled');
      }
    }, 6000);
  }

  function setLetterFlipped(flipped) {
    if (letterState !== 'open' || letterFlipped === flipped) return;
    letterFlipped = flipped;
    if (letterFlipper) letterFlipper.classList.toggle('is-flipped', flipped);
    if (letterSideBack) letterSideBack.setAttribute('aria-hidden', flipped ? 'false' : 'true');
    playPaperTurnSfx(0.075);
    if (flipped) {
      window.dispatchEvent(new CustomEvent('secret-letter-flipped', { detail: { ts: Date.now() } }));
    }
  }

  function openLetter() {
    if (letterState === 'opening' || letterState === 'open') return;
    clearTimeout(flipCloseTimer);
    letterFlipped = false;
    if (letterFlipper) letterFlipper.classList.remove('is-flipped');
    if (letterSideBack) letterSideBack.setAttribute('aria-hidden', 'true');
    resetFlipHint();

    const m = getSceneMetrics(sceneLetterEl);
    const scrollable = Math.max(1, m.height - stableVh);
    lockedLetterY = m.top + scrollable * 0.45;
    window.scrollTo(0, lockedLetterY);
    smoothedY = lockedLetterY;

    fullLetterPaper.classList.remove('is-blooming');
    unfoldSfxPlayed = false;
    playWaxCrackSfx();

    letterState = 'opening';
    letterAnimFrom = letterAnimT;
    letterAnimTo = 1;
    letterAnimDur = 1950;
    letterAnimStart = performance.now();
  }

  function beginFoldClose() {
    letterState = 'closing';
    closeLetterBtn.classList.remove('is-visible');
    fullLetterPaper.classList.remove('is-blooming');
    playPaperUnfoldSfx();
    letterAnimFrom = letterAnimT;
    letterAnimTo = 0;
    letterAnimDur = 1520;
    letterAnimStart = performance.now();
  }

  function closeLetter() {
    if (letterState === 'closing' || letterState === 'closed') return;
    resetFlipHint();
    // Jika masih di sisi belakang, balik dulu ke depan sebelum melipat masuk amplop
    if (letterFlipped) {
      letterFlipped = false;
      if (letterFlipper) letterFlipper.classList.remove('is-flipped');
      if (letterSideBack) letterSideBack.setAttribute('aria-hidden', 'true');
      playPaperTurnSfx(0.065);
      clearTimeout(flipCloseTimer);
      flipCloseTimer = setTimeout(beginFoldClose, 560);
      return;
    }
    beginFoldClose();
  }

  waxSealBtn.addEventListener('click', openLetter);
  envelopeOpenHit.addEventListener('click', openLetter);
  closeLetterBtn.addEventListener('click', closeLetter);
  if (closeLetterBackBtn) closeLetterBackBtn.addEventListener('click', closeLetter);
  if (flipLetterBackBtn) flipLetterBackBtn.addEventListener('click', () => setLetterFlipped(true));
  if (flipLetterFrontBtn) flipLetterFrontBtn.addEventListener('click', () => setLetterFlipped(false));
  if (openSecretBookBtn) {
    openSecretBookBtn.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('secret-book-opened', { detail: { ts: Date.now() } }));
      playPaperTurnSfx(0.085);
      Object.values(audioPool).forEach((ch) => { if (!ch.paused) ch.pause(); });
      if (pageFadeVeil) pageFadeVeil.classList.add('is-active');
      setTimeout(() => {
        window.location.href = 'halaman-terakhir.html';
      }, 520);
    });
  }

  window.addEventListener('wheel', (e) => {
    if (videoFullOpen || lightboxOpen) {
      if (lightboxOpen && fullImgStage && fullImgStage.contains(e.target)) return;
      e.preventDefault();
      return;
    }
    if (playlistPopupOpen && musicPopup && musicPopup.contains(e.target)) return;
    if (letterState === 'closed') return;
    if (fullLetterPaper.contains(e.target) && fullLetterPaper.scrollHeight > fullLetterPaper.clientHeight + 2) return;
    e.preventDefault();
    if (letterState === 'open') nudgeCloseButton();
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    if (videoFullOpen) {
      e.preventDefault();
      return;
    }
    if (lightboxOpen) {
      if (fullImgStage && fullImgStage.contains(e.target)) return;
      e.preventDefault();
      return;
    }
    if (playlistPopupOpen && musicPopup && musicPopup.contains(e.target)) return;
    if (letterState === 'closed') return;
    if (fullLetterPaper.contains(e.target) && fullLetterPaper.scrollHeight > fullLetterPaper.clientHeight + 2) return;
    e.preventDefault();
    if (letterState === 'open') nudgeCloseButton();
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (letterState === 'closed' && !videoFullOpen && !lightboxOpen) return;
    const blockKeys = ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Space', ' ', 'Home', 'End'];
    if (blockKeys.includes(e.key) || blockKeys.includes(e.code)) {
      if (videoFullOpen && (e.key === ' ' || e.code === 'Space')) return;
      e.preventDefault();
      if (letterState === 'open' && !videoFullOpen && !lightboxOpen) nudgeCloseButton();
    }
  });

  function stepLetterAnimation(now) {
    if (letterState === 'opening' || letterState === 'closing') {
      const elapsed = now - letterAnimStart;
      const u = clamp01(elapsed / letterAnimDur);
      letterAnimT = lerp(letterAnimFrom, letterAnimTo, u);

      if (letterState === 'opening' && letterAnimT >= 0.58 && !unfoldSfxPlayed) {
        unfoldSfxPlayed = true;
        playPaperUnfoldSfx();
      }

      if (u >= 1) {
        letterAnimT = letterAnimTo;
        if (letterState === 'opening') {
          letterState = 'open';
          closeLetterBtn.classList.add('is-visible');
          fullLetterPaper.classList.add('is-blooming');
          scheduleFlipHint();
        } else {
          letterState = 'closed';
          hasClosedLetterOnce = true;
          window.scrollTo(0, lockedLetterY);
          smoothedY = lockedLetterY;
          letterStageHint.textContent = 'Amplop sudah ditutup — scroll ke bawah untuk penutup ↓';
        }
      }
    }
  }

  function renderSceneLetter() {
    const isSmall = window.innerWidth <= 600;
    const vh = stableVh;
    const t = letterAnimT;
    const m = getSceneMetrics(sceneLetterEl);

    const envEnter = letterState === 'closed' && replayLetterMode === null
      ? easeOutCubic(clamp01((smoothedY - (m.top - vh * 0.95)) / (vh * 0.75)))
      : 1;
    const enterY = lerp(64, 0, envEnter);
    const enterScale = lerp(0.92, 1.0, envEnter);

    const headFade = easeInOutCubic(seg(t, 0.02, 0.22));
    letterStageHeader.style.opacity = `${envEnter * (1 - headFade)}`;
    letterStageHeader.style.transform = `translate3d(-50%, ${lerp(18, 0, envEnter) - 24 * headFade}px, 0)`;

    if (letterState === 'closed' && !hasClosedLetterOnce) {
      letterStageHint.textContent = isTouchDevice
        ? 'Ketuk amplop atau segel lilinnya untuk membuka surat'
        : 'Klik amplop atau segel lilinnya untuk membuka surat';
    }

    if (replayLetterMode !== null) {
      envRig.style.opacity = '1';
      envRig.style.transform = 'translate3d(0, 0, 0) scale(1)';
    } else {
      envRig.style.opacity = `${envEnter}`;
      envRig.style.transform = `translate3d(0, ${enterY}px, 0) scale(${enterScale})`;
    }

    const isClosedInteractive = letterState === 'closed' && t < 0.02;
    envelopeOpenHit.style.pointerEvents = isClosedInteractive ? 'auto' : 'none';
    waxSealBtn.style.pointerEvents = isClosedInteractive ? 'auto' : 'none';

    // Phase 1 (t: 0.00 -> 0.26): Crimson Wax Seal Cracks, Splits into 2 Halves + Wax Crumbs Burst!
    const crackFlash = Math.sin(clamp01(seg(t, 0.00, 0.11)) * Math.PI);
    const splitT = easeInOutCubic(seg(t, 0.05, 0.26));
    const crumbT = easeOutCubic(seg(t, 0.04, 0.27));
    const sealFade = 1 - seg(t, 0.16, 0.26);

    waxCrackGlow.style.opacity = `${(crackFlash * 0.96).toFixed(3)}`;
    waxCrackGlow.style.transform = `scaleY(${lerp(0.6, 1.2, crackFlash).toFixed(2)})`;

    waxHalfLeft.style.opacity = `${sealFade}`;
    waxHalfLeft.style.transform = `translate3d(${-42 * splitT}px, ${-24 * splitT}px, 0) rotate(${-30 * splitT}deg) scale(${lerp(1, 0.92, splitT)})`;

    waxHalfRight.style.opacity = `${sealFade}`;
    waxHalfRight.style.transform = `translate3d(${44 * splitT}px, ${-20 * splitT}px, 0) rotate(${33 * splitT}deg) scale(${lerp(1, 0.92, splitT)})`;

    waxCrumbs.forEach((crumb, i) => {
      const vec = CRUMB_VECTORS[i % CRUMB_VECTORS.length];
      const crumbAlpha = Math.sin(crumbT * Math.PI) * 0.96;
      crumb.style.opacity = `${crumbAlpha.toFixed(3)}`;
      crumb.style.transform = `translate3d(${(vec.x * crumbT).toFixed(1)}px, ${(vec.y * crumbT + 14 * crumbT * crumbT).toFixed(1)}px, 0) rotate(${(vec.r * crumbT).toFixed(1)}deg) scale(${lerp(0.75, 1.2, crumbT).toFixed(2)})`;
    });

    const flapT = easeInOutCubic(seg(t, 0.17, 0.41));
    const flapDeg = 180 * flapT;
    const settleT = easeInOutCubic(seg(t, 0.60, 0.92));
    const envDropY = (isSmall ? Math.min(196, Math.round(vh * 0.255)) : 235) * settleT;
    const envDim = lerp(1, 0.24, settleT);

    envBodyParts.forEach((part) => {
      part.style.transform = `translate3d(0, ${envDropY}px, 0)`;
      part.style.opacity = `${envDim}`;
    });
    envFlapWrap.style.transform = `translate3d(0, ${envDropY}px, 0) perspective(1400px) rotateX(${flapDeg}deg)`;
    envFlapWrap.style.zIndex = flapDeg > 88 ? '2' : '9';
    envFlapFaces.forEach((face) => {
      face.style.opacity = `${envDim}`;
    });

    const pullT = easeInOutCubic(seg(t, 0.37, 0.60));
    const closedScale = isSmall ? 0.52 : 0.60;
    const closedOffsetY = isSmall ? 18 : 8;
    const pullPeakY = isSmall ? -Math.min(184, Math.round(vh * 0.245)) : -218;
    const restCenterY = isSmall ? (vh < 780 ? 22 : 6) : -16;

    const letterY = lerp(closedOffsetY, pullPeakY, pullT) + lerp(0, restCenterY - pullPeakY, settleT);
    const letterScale = lerp(closedScale, 1.0, settleT);
    const letterRevealOpacity = clamp01(seg(t, 0.16, 0.26));

    fullLetterPaper.style.opacity = `${letterRevealOpacity}`;
    fullLetterPaper.style.zIndex = t >= 0.59 ? '20' : '3';
    fullLetterPaper.style.transform = `translate3d(-50%, calc(-50% + ${letterY}px), 0) scale(${letterScale})`;
    fullLetterPaper.classList.toggle('is-readable', t >= 0.95);

    const topUnfold = easeInOutCubic(seg(t, 0.62, 0.87));
    const botUnfold = easeInOutCubic(seg(t, 0.72, 0.97));

    const topDeg = lerp(-179.5, 0, topUnfold);
    foldTop.style.transform = `translateZ(${lerp(2.5, 0, topUnfold)}px) rotateX(${topDeg}deg)`;
    shadeTop.style.opacity = `${(Math.sin(Math.abs(topDeg) * (Math.PI / 180)) * 0.62).toFixed(3)}`;

    const botDeg = lerp(179.5, 0, botUnfold);
    foldBottom.style.transform = `translateZ(${lerp(1.2, 0, botUnfold)}px) rotateX(${botDeg}deg)`;
    shadeBottom.style.opacity = `${(Math.sin(Math.abs(botDeg) * (Math.PI / 180)) * 0.62).toFixed(3)}`;
  }

  function renderSceneClosing(p) {
    const enterT = easeOutCubic(seg(p, 0.08, 0.55));
    closingCard.style.opacity = `${enterT}`;
    closingCard.style.transform = `translate3d(0, ${lerp(54, 0, enterT)}px, 0) scale(${lerp(0.92, 1, enterT)})`;
  }

  let visibleEphemera = ephemeraItems;
  function refreshVisibleEphemera() {
    visibleEphemera = ephemeraItems.filter((el) => window.getComputedStyle(el).display !== 'none');
  }
  refreshVisibleEphemera();
  window.addEventListener('resize', refreshVisibleEphemera);

  function renderEphemera(scrollY, timeMs) {
    const t = timeMs * 0.001;
    visibleEphemera.forEach((el, idx) => {
      const speed = parseFloat(el.dataset.speed || '0.2');
      const baseRot = parseFloat(el.dataset.rot || '0');
      const parallaxWave = Math.sin(scrollY * 0.0012 * Math.sign(speed) + idx * 1.15) * (58 * Math.abs(speed) * 3.2);
      const floatY = Math.sin(t * 0.85 + idx * 0.9) * 8;
      const floatX = Math.cos(t * 0.65 + idx * 1.3) * 5;
      const rot = baseRot + Math.sin(t * 0.5 + idx) * 4 + (scrollY * speed * 0.012) % 18;
      el.style.transform = `translate3d(${floatX.toFixed(1)}px, ${(parallaxWave + floatY).toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
    });
  }

  /* Cinematic 2-Stage Fireworks Canvas (Rising Rockets + Spark Trails + Twinkling Glitter) */
  const fwCanvas = document.getElementById('fireworks-canvas');
  const fwCtx = fwCanvas.getContext('2d');
  let fwActive = false;
  let fwRockets = [];
  let fwSparks = [];
  let fwGlitter = [];
  let fwLastLaunch = 0;

  function resizeFireworks() {
    const dpr = Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.5 : 2);
    const w = window.innerWidth;
    const h = stableVh;
    fwCanvas.width = Math.floor(w * dpr);
    fwCanvas.height = Math.floor(h * dpr);
    fwCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  fwReady = true;
  resizeFireworks();

  const FW_COLORS = ['#f8d96b', '#ffab73', '#f57ba4', '#94ccff', '#fff4d2', '#cab0ff'];

  function launchRocket() {
    const startX = lerp(window.innerWidth * 0.14, window.innerWidth * 0.86, Math.random());
    const targetY = lerp(stableVh * 0.14, stableVh * 0.42, Math.random());
    const color = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
    const startY = stableVh + 8;
    const gravity = 0.14;
    const climbDist = Math.max(180, startY - targetY);
    const vy = -Math.sqrt(2 * gravity * climbDist + 1.8);
    fwRockets.push({
      x: startX,
      y: startY,
      prevX: startX,
      prevY: startY,
      vx: (Math.random() - 0.5) * 1.8,
      vy,
      gravity,
      targetY,
      color
    });
  }

  function burstRocket(x, y, color) {
    const sparkCount = isTouchDevice ? 28 : 42;
    for (let i = 0; i < sparkCount; i++) {
      const angle = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.16;
      const speed = 2.2 + Math.random() * (isTouchDevice ? 4.2 : 5.0);
      fwSparks.push({
        x, y, prevX: x, prevY: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.013 + Math.random() * 0.009,
        width: 1.5 + Math.random() * 1.3,
        color
      });
    }
    // Secondary ring of twinkling gold/champagne falling glitter
    const glitterCount = isTouchDevice ? 14 : 24;
    for (let j = 0; j < glitterCount; j++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.9 + Math.random() * 3.0;
      fwGlitter.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        alpha: 1,
        decay: 0.007 + Math.random() * 0.006,
        phase: Math.random() * Math.PI * 2,
        radius: 1.2 + Math.random() * 1.2,
        color: j % 2 === 0 ? '#ffe599' : '#fff9e6'
      });
    }
  }

  function stepFireworks(now) {
    if (!fwActive) return;
    fwCtx.save();
    fwCtx.globalCompositeOperation = 'destination-out';
    fwCtx.fillStyle = 'rgba(0, 0, 0, 0.20)';
    fwCtx.fillRect(0, 0, window.innerWidth, window.innerHeight);
    fwCtx.restore();

    if (now - fwLastLaunch > 680) {
      launchRocket();
      fwLastLaunch = now;
    }

    // 1. Update & draw rising rockets with glowing trails
    for (let i = fwRockets.length - 1; i >= 0; i--) {
      const r = fwRockets[i];
      r.prevX = r.x;
      r.prevY = r.y;
      r.x += r.vx;
      r.y += r.vy;
      r.vy += r.gravity;

      fwCtx.save();
      fwCtx.strokeStyle = r.color;
      fwCtx.lineWidth = 2.4;
      fwCtx.lineCap = 'round';
      fwCtx.beginPath();
      fwCtx.moveTo(r.prevX, r.prevY);
      fwCtx.lineTo(r.x, r.y);
      fwCtx.stroke();

      fwCtx.fillStyle = '#fff9e6';
      fwCtx.beginPath();
      fwCtx.arc(r.x, r.y, 2.5, 0, Math.PI * 2);
      fwCtx.fill();
      fwCtx.restore();

      if (r.y <= r.targetY || r.vy >= -0.9) {
        burstRocket(r.x, r.y, r.color);
        fwRockets.splice(i, 1);
      }
    }

    // 2. Update & draw velocity-streaked burst sparks
    for (let i = fwSparks.length - 1; i >= 0; i--) {
      const sp = fwSparks[i];
      sp.prevX = sp.x;
      sp.prevY = sp.y;
      sp.vx *= 0.962;
      sp.vy = sp.vy * 0.962 + 0.055;
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.alpha -= sp.decay;

      if (sp.alpha <= 0) {
        fwSparks.splice(i, 1);
        continue;
      }

      fwCtx.save();
      fwCtx.globalAlpha = sp.alpha;
      fwCtx.strokeStyle = sp.color;
      fwCtx.lineWidth = sp.width;
      fwCtx.lineCap = 'round';
      fwCtx.beginPath();
      fwCtx.moveTo(sp.prevX, sp.prevY);
      fwCtx.lineTo(sp.x, sp.y);
      fwCtx.stroke();
      fwCtx.restore();
    }

    // 3. Update & draw twinkling falling glitter
    for (let i = fwGlitter.length - 1; i >= 0; i--) {
      const gl = fwGlitter[i];
      gl.vx *= 0.975;
      gl.vy = gl.vy * 0.975 + 0.032;
      gl.x += gl.vx;
      gl.y += gl.vy;
      gl.alpha -= gl.decay;

      if (gl.alpha <= 0) {
        fwGlitter.splice(i, 1);
        continue;
      }

      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(now * 0.018 + gl.phase));
      fwCtx.save();
      fwCtx.globalAlpha = gl.alpha * twinkle;
      fwCtx.fillStyle = gl.color;
      fwCtx.beginPath();
      fwCtx.arc(gl.x, gl.y, gl.radius, 0, Math.PI * 2);
      fwCtx.fill();
      fwCtx.restore();
    }
  }

  /* Master Scroll-Scrubbing Loop + Boiling-Line Clock + Viewport Culling */
  let smoothedY = window.scrollY || 0;
  let lastActiveSceneId = '';
  let lastBoilSwap = 0;
  let boilFrame = 0;
  let didInitialRender = false;
  const boilIntervalMs = isTouchDevice ? 185 : 145;
  const smoothFactor = isTouchDevice ? 0.28 : 0.14;

  const THEME_COLOR_BY_CLASS = {
    'paper-cream': '#ece7df',
    'paper-lavender': '#b8a8dc',
    'paper-yellow': '#ebd036',
    'paper-blue': '#5295f2',
    'paper-dark-desk': '#151311'
  };

  function updateBrowserThemeColor(sceneEl) {
    if (!themeColorMeta || !sceneEl) return;
    const stage = sceneEl.querySelector('.scene-stage');
    if (!stage) return;
    for (const [cls, hex] of Object.entries(THEME_COLOR_BY_CLASS)) {
      if (stage.classList.contains(cls)) {
        themeColorMeta.setAttribute('content', hex);
        return;
      }
    }
  }

  window.addEventListener('scroll', () => {
    if (isVideoFullscreenActive()) return;
    if (letterState !== 'closed' && Math.abs(window.scrollY - lockedLetterY) > 2) {
      window.scrollTo(0, lockedLetterY);
      if (letterState === 'open') nudgeCloseButton();
    }
  }, { passive: true });

  function tick(now) {
    if (document.hidden) {
      requestAnimationFrame(tick);
      return;
    }

    // Bekukan seluruh scroll-scrub & perpindahan slide saat video fullscreen agar tidak pernah auto-skip
    if (isVideoFullscreenActive()) {
      if (lockedVideoState) smoothedY = lockedVideoState.scrollY;
      requestAnimationFrame(tick);
      return;
    }

    // Stop-motion line boil for hand-drawn marker doodles & subtle paper grain
    if (experienceStarted && now - lastBoilSwap >= boilIntervalMs) {
      lastBoilSwap = now;
      boilFrame = (boilFrame + 1) % 3;
      document.body.classList.remove('boil-0', 'boil-1', 'boil-2');
      document.body.classList.add(`boil-${boilFrame}`);
    }

    if (replayLetterMode === null) {
      stepLetterAnimation(now);
    }

    if (letterState !== 'closed' && replayLetterMode === null) {
      if (Math.abs(window.scrollY - lockedLetterY) > 1) {
        window.scrollTo(0, lockedLetterY);
      }
      smoothedY = lockedLetterY;
    } else {
      const targetY = window.scrollY || window.pageYOffset || 0;
      smoothedY += (targetY - smoothedY) * smoothFactor;
      if (Math.abs(targetY - smoothedY) < 0.35) smoothedY = targetY;
    }

    let activeScene = allScenes[0];
    const probeY = smoothedY + stableVh * 0.35;
    for (let i = 0; i < allScenes.length; i++) {
      if (probeY >= getSceneMetrics(allScenes[i]).top) {
        activeScene = allScenes[i];
      }
    }

    if (activeScene && activeScene.id !== lastActiveSceneId) {
      const hadPrev = lastActiveSceneId !== '';
      lastActiveSceneId = activeScene.id;
      switchMusicTrack(activeScene.dataset.music || 'default', activeScene.id);
      if (experienceStarted) updateBrowserThemeColor(activeScene);
      if (hadPrev && activeScene.classList.contains('memory-scene')) {
        playPaperTurnSfx(0.055);
      }

      document.querySelectorAll('video').forEach((v) => {
        if (!activeScene.contains(v) && !v.paused && v.dataset.fsActive !== '1') v.pause();
      });

      const isDarkScene = activeScene.id === 'scene-letter' || activeScene.id === 'scene-closing';
      musicBtn.classList.toggle('dark-hud', isDarkScene);
      if (musicPillGroup) musicPillGroup.classList.toggle('dark-hud', isDarkScene);
      if (musicPopup) musicPopup.classList.toggle('dark-hud', isDarkScene);
      ephemeraField.classList.toggle('dark-mode', isDarkScene);
      fwActive = activeScene.id === 'scene-closing';
      if (fwActive) fwLastLaunch = 0;
    }

    const forceAll = !didInitialRender;
    if (forceAll || isSceneNearViewport(sceneCover, smoothedY)) {
      renderSceneCover(getSceneProgress(sceneCover, smoothedY));
    }
    if (forceAll || isSceneNearViewport(sceneVellum, smoothedY)) {
      renderSceneVellum(getSceneProgress(sceneVellum, smoothedY));
    }
    if (forceAll || isSceneNearViewport(sceneStats, smoothedY)) {
      renderSceneStats(getSceneProgress(sceneStats, smoothedY));
    }
    memorySceneRefs.forEach((ref) => {
      if (forceAll || isSceneNearViewport(ref.section, smoothedY)) {
        renderMemoryChapter(ref, getSceneProgress(ref.section, smoothedY), smoothedY);
      }
    });
    if (forceAll || isSceneNearViewport(sceneReflection, smoothedY)) {
      renderSceneReflection(getSceneProgress(sceneReflection, smoothedY));
    }
    if (forceAll || letterState !== 'closed' || isSceneNearViewport(sceneLetterEl, smoothedY)) {
      renderSceneLetter();
    }
    if (forceAll || isSceneNearViewport(sceneClosing, smoothedY)) {
      renderSceneClosing(getSceneProgress(sceneClosing, smoothedY));
    }
    didInitialRender = true;

    renderEphemera(smoothedY, now);
    stepFireworks(now);

    requestAnimationFrame(tick);
  }

  // Jika kembali dari buku tersembunyi (halaman-terakhir.html), langsung mendarat rapi di meja amplop
  if (window.location.hash === '#from-book') {
    experienceStarted = true;
    introOverlay.classList.add('is-hidden');
    document.body.classList.remove('locked-scroll');
    musicBtn.classList.add('visible');
    if (musicPillGroup) musicPillGroup.classList.add('visible');
    musicManuallyPaused = true;
    updateMusicUI(true);
    measureLayout(true);
    const m = getSceneMetrics(sceneLetterEl);
    const targetLetterY = m.top + Math.max(1, m.height - stableVh) * 0.45;
    window.scrollTo(0, targetLetterY);
    smoothedY = targetLetterY;
    if (themeColorMeta) themeColorMeta.setAttribute('content', '#151311');
    try {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (err) {}
  }

  // Replay sync hooks (hanya dipanggil saat diputar ulang di iframe admin)
  let replayLetterMode = null;

  window.__applyLetterReplay = function (ltVal, lsVal) {
    const lt = Number(ltVal) || 0;
    replayLetterMode = lt;
    clearTimeout(flipHintTimer);
    clearTimeout(flipCloseTimer);

    if (lt >= 1) {
      letterState = 'open';
      letterAnimT = 1;
      letterFlipped = lt === 2;
      if (closeLetterBtn) closeLetterBtn.classList.add('is-visible');
      if (fullLetterPaper) {
        fullLetterPaper.classList.add('is-readable', 'is-blooming');
        fullLetterPaper.style.pointerEvents = 'auto';
      }
      if (letterFlipper) letterFlipper.classList.toggle('is-flipped', letterFlipped);
      if (letterSideBack) letterSideBack.setAttribute('aria-hidden', letterFlipped ? 'false' : 'true');
      renderSceneLetter();
      if (fullLetterPaper && fullLetterPaper.scrollHeight > fullLetterPaper.clientHeight && lsVal !== undefined) {
        const targetScroll =
          (Math.max(0, Math.min(10000, Number(lsVal) || 0)) / 10000) *
          (fullLetterPaper.scrollHeight - fullLetterPaper.clientHeight);
        if (Math.abs(fullLetterPaper.scrollTop - targetScroll) > 1) {
          fullLetterPaper.scrollTop = targetScroll;
        }
      }
    } else {
      letterState = 'closed';
      letterAnimT = 0;
      letterFlipped = false;
      if (closeLetterBtn) closeLetterBtn.classList.remove('is-visible');
      if (fullLetterPaper) fullLetterPaper.classList.remove('is-readable', 'is-blooming');
      if (letterFlipper) letterFlipper.classList.remove('is-flipped');
      if (letterSideBack) letterSideBack.setAttribute('aria-hidden', 'true');
      renderSceneLetter();
    }
  };

  window.__applyMusicReplay = function (opts = {}) {
    const mc = Number(opts.mc ?? 0);
    const pl = Number(opts.pl ?? 0);
    const mt = String(opts.mt ?? '');
    const isDarkScene = lastActiveSceneId === 'scene-letter' || lastActiveSceneId === 'scene-closing';

    if (musicPillGroup) {
      musicPillGroup.classList.toggle('visible', mc > 0);
      musicPillGroup.classList.toggle('dark-hud', isDarkScene);
    }
    if (musicBtn) {
      musicBtn.classList.toggle('visible', mc > 0);
      musicBtn.classList.toggle('is-paused', mc === 2);
      musicBtn.classList.toggle('dark-hud', isDarkScene);
      musicLabel.textContent = mc === 2 ? 'Paused' : 'Playing';
    }
    if (mt === 'letter' || mt === 'closing') {
      currentTrackKey = mt;
    } else if (/^\d+$/.test(mt)) {
      const idx = Math.max(0, Math.min(MAIN_PLAYLIST.length - 1, Number(mt)));
      currentTrackKey = 'default';
      if (playlistIndex !== idx || !(audioPool.default.getAttribute('src') || '').includes(MAIN_PLAYLIST[idx].src)) {
        playlistIndex = idx;
        audioPool.default.src = MAIN_PLAYLIST[idx].src;
        audioPool.default.load();
      }
    }
    if (musicPopup) {
      musicPopup.classList.toggle('dark-hud', isDarkScene);
      musicPopup.classList.toggle('open', pl === 1 && mc > 0);
      musicPopup.setAttribute('aria-hidden', pl === 1 && mc > 0 ? 'false' : 'true');
    }
    if (musicListBtn) {
      musicListBtn.setAttribute('aria-expanded', pl === 1 && mc > 0 ? 'true' : 'false');
    }
    renderPlaylistUI();
    if (mpToggleBtn) mpToggleBtn.textContent = mc === 2 ? '▶' : '⏸';

    const wantSound = Boolean(opts.soundOn) && Boolean(opts.isPlaying) && mc === 1 && !opts.videoPlaying;
    const active = getActiveAudio();
    Object.values(audioPool).forEach((ch) => {
      if (ch !== active) {
        ch.muted = true;
        if (!ch.paused) ch.pause();
      }
    });
    if (active) {
      active.muted = !wantSound;
      if (wantSound) {
        if (active.paused) active.play().catch(() => {});
      } else if (!active.paused) {
        active.pause();
      }
    }
  };

  requestAnimationFrame(tick);
})();
