/* ==========================================================================
   CBT 3R — Frontend Application (Duolingo-Style, Zero-Login for Kids)
   ========================================================================== */
(() => {
  'use strict';

  const API = 'api.php';
  const appEl = document.getElementById('app');
  const modalRoot = document.getElementById('modal-root');
  const confettiLayer = document.getElementById('confetti-layer');
  const APP_META = {
    version: appEl?.dataset?.version || '',
    updated: appEl?.dataset?.updated || '',
  };

  const state = {
    soundAllowed: false, // controlled by Parent Mode (default DISABLED)
    soundOn: localStorage.getItem('cbt3r_sound') !== '0',
    parentToken: sessionStorage.getItem('cbt3r_parent_token') || '',
    categoryFilter: 'ALL',
    statusFilter: 'ALL',
    gradeSearch: '',
    parentSearch: '',
    quiz: null,
    timerInterval: null,
    livePollInterval: null,
    liveAutoPlay: true,
    liveCountdown: 5,
    parentTab: 'overview',
    parentChildFilter: 'ALL',
    competencySubjectFilter: 'ALL',
    homeGradeFilter: 'all',
    activeChild: (() => {
      try { return JSON.parse(sessionStorage.getItem('cbt3r_active_child') || 'null'); } catch(e) { return null; }
    })(),
  };

  const CHILD_EMOJIS = ['🦁', '🦊', '🐰', '🐯', '🐼', '🐨', '🦄', '🚀', '🌟', '🎨', '⚽', '📚', '🦖', '🐬', '🐱', '🐶', '🐻', '🦉', '🐮', '🐸'];
  const CHILD_COLORS = [
    { name: 'Hijau Dino', hex: '#58CC02' },
    { name: 'Biru Ceria', hex: '#1CB0F6' },
    { name: 'Kuning Bintang', hex: '#FFC800' },
    { name: 'Oranye Senja', hex: '#FF9600' },
    { name: 'Merah Berani', hex: '#FF4B4B' },
    { name: 'Ungu Ajaib', hex: '#CE82FF' },
    { name: 'Toska Samudra', hex: '#2B70C9' },
    { name: 'Pink Manis', hex: '#FF66B2' },
  ];

  // ---------- Audio (Web Audio API Chimes, Zero External Assets) ----------
  let audioCtx = null;
  function playTone(type) {
    if (!state.soundAllowed || !state.soundOn) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const beep = (freq, start, dur, wave = 'sine', gainVal = 0.14) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(gainVal, now + start);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur);
      };
      if (type === 'tap') beep(520, 0, 0.06, 'sine', 0.08);
      if (type === 'correct') {
        beep(587.33, 0, 0.12, 'triangle', 0.16);
        beep(880, 0.1, 0.22, 'triangle', 0.18);
      }
      if (type === 'wrong') {
        beep(260, 0, 0.14, 'sawtooth', 0.08);
        beep(200, 0.12, 0.2, 'sawtooth', 0.07);
      }
      if (type === 'finish') {
        beep(523.25, 0, 0.14, 'triangle', 0.16);
        beep(659.25, 0.12, 0.14, 'triangle', 0.16);
        beep(783.99, 0.24, 0.14, 'triangle', 0.16);
        beep(1046.5, 0.36, 0.36, 'triangle', 0.18);
      }
    } catch (_) {}
  }

  function speakText(raw) {
    if (!state.soundAllowed) return;
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const clean = String(raw || '')
      .replace(/\[\[frac:([^|]+)\|([^\]]+)\]\]/g, '$1 per $2')
      .replace(/[\u0600-\u06FF]+/g, '')
      .replace(/\.\.\.\./g, 'titik titik')
      .trim();
    if (!clean) return;
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'id-ID';
    u.rate = 0.92;
    window.speechSynthesis.speak(u);
  }

  function launchConfetti() {
    confettiLayer.innerHTML = '';
    const colors = ['#58CC02', '#1CB0F6', '#FFC800', '#FF6EB4', '#CE82FF', '#FF9600'];
    for (let i = 0; i < 42; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = Math.random() * 100 + 'vw';
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = (Math.random() * 0.7) + 's';
      piece.style.animationDuration = (2.1 + Math.random() * 1.1) + 's';
      confettiLayer.appendChild(piece);
    }
    setTimeout(() => { confettiLayer.innerHTML = ''; }, 3500);
  }

  // ---------- Helpers ----------
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatRichText(str) {
    let s = esc(str || '');
    // Vertical math fractions [[frac:a|b]]
    s = s.replace(/\[\[frac:([^|]+)\|([^\]]+)\]\]/g, '<span class="frac"><span class="num">$1</span><span class="den">$2</span></span>');
    // Wrap Arabic unicode segments for RTL Noto Naskh Arabic
    s = s.replace(/([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+(?:\s+[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF،؛؟ـ]+)*)/g,
      '<span class="rtl-text" dir="rtl">$1</span>');
    return s;
  }

  function renderVisual(v) {
    if (!v) return '';
    const s = String(v).trim();
    if (s.startsWith('<svg')) return s;
    if (/^(assets\/|https?:\/\/|\/)/i.test(s)) {
      return `<img src="${esc(s)}" alt="Gambar soal" loading="lazy">`;
    }
    return '';
  }

  function formatDateID(iso) {
    if (!iso) return '-';
    const parts = String(iso).slice(0, 10).split('-');
    if (parts.length !== 3) return iso;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const m = parseInt(parts[1], 10) - 1;
    return `${parseInt(parts[2], 10)} ${months[m] || parts[1]} ${parts[0]}`;
  }

  function renderScheduleBadge(isoDate) {
    if (!isoDate) return '';
    const dStr = String(isoDate).slice(0, 10);
    // Compute today in WIB (UTC+7)
    const nowWib = new Date(Date.now() + 7 * 3600 * 1000);
    const todayStr = nowWib.toISOString().slice(0, 10);
    const tomWib = new Date(nowWib.getTime() + 86400 * 1000);
    const tomStr = tomWib.toISOString().slice(0, 10);

    if (dStr === todayStr) return '<span class="sched-badge sched-today">🔥 HARI INI</span>';
    if (dStr === tomStr) return '<span class="sched-badge sched-tomorrow">⏰ BESOK</span>';

    const parts = dStr.split('-');
    if (parts.length !== 3) return `<span class="sched-badge sched-past">📅 ${esc(dStr)}</span>`;
    const dt = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
    const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const label = `${days[dt.getUTCDay()]}, ${Number(parts[2])} ${months[Number(parts[1]) - 1]}`;
    if (dStr > tomStr) return `<span class="sched-badge sched-upcoming">📅 ${label}</span>`;
    return `<span class="sched-badge sched-past">🗂️ ${label}</span>`;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}m ${r}d` : `${r} detik`;
  }

  function renderStars(count) {
    const n = Math.max(0, Math.min(3, Number(count) || 0));
    return '⭐'.repeat(n) + '☆'.repeat(3 - n);
  }

  function renderDiffBadge(diff) {
    const d = String(diff || '').toLowerCase();
    if (d === 'ringan') return '<span class="diff-badge diff-ringan">🟢 Ringan</span>';
    if (d === 'sedang') return '<span class="diff-badge diff-sedang">🟡 Sedang</span>';
    if (d === 'menengah') return '<span class="diff-badge diff-menengah">🟠 Menengah</span>';
    return '';
  }

  function diffLabel(diff) {
    const d = String(diff || 'all').toLowerCase();
    if (d === 'ringan') return '🟢 Ringan';
    if (d === 'sedang') return '🟡 Sedang';
    if (d === 'menengah') return '🟠 Menengah';
    return 'Semua Level';
  }

  async function apiGet(action, params = {}, withParent = false) {
    const q = new URLSearchParams({ action, ...params });
    const headers = {};
    if (withParent && state.parentToken) headers['X-Parent-Token'] = state.parentToken;
    const res = await fetch(`${API}?${q.toString()}`, { headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal memuat data');
    return data;
  }

  async function apiPost(action, body = {}, withParent = false) {
    const headers = { 'Content-Type': 'application/json' };
    if (withParent && state.parentToken) headers['X-Parent-Token'] = state.parentToken;
    const res = await fetch(`${API}?action=${encodeURIComponent(action)}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Permintaan gagal');
    return data;
  }

  async function apiUploadImage(file) {
    const fd = new FormData();
    fd.append('image', file);
    const headers = {};
    if (state.parentToken) headers['X-Parent-Token'] = state.parentToken;
    const res = await fetch(`${API}?action=parent_upload_image`, {
      method: 'POST',
      headers,
      body: fd,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal mengunggah gambar');
    return data.url;
  }

  function renderVisualField(visualVal, scopeAttr) {
    const vis = String(visualVal || '').trim();
    const previewHtml = vis ? renderVisual(vis) : '';
    return `
      <div class="qb-vis-box" ${scopeAttr}>
        <div class="qb-vis-head">
          <span>🖼️ Gambar / Ilustrasi SVG (Opsional)</span>
          <div class="qb-vis-btns">
            <label class="btn btn-blue btn-sm qb-vis-upbtn">
              <span class="qb-vis-uplabel">📤 Upload Gambar</span>
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="qb-vis-file" ${scopeAttr} hidden>
            </label>
            ${vis ? `<button type="button" class="btn btn-red btn-sm qb-vis-clear" ${scopeAttr}>🗑️ Hapus</button>` : ''}
          </div>
        </div>
        <div class="question-bank-visual qb-vis-preview" ${previewHtml ? '' : 'style="display:none;"'}>${previewHtml}</div>
        <textarea class="input qb-vis-input" ${scopeAttr} rows="2" placeholder="Otomatis terisi saat upload gambar, atau tempel URL gambar / kode &lt;svg&gt;...&lt;/svg&gt; ala soal TK...">${esc(vis)}</textarea>
      </div>
    `;
  }

  function bindVisualControls(rootEl, syncBefore, setValForScope, redraw) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.qb-vis-box[data-vis-scope]').forEach(box => {
      const scope = box.dataset.visScope;
      const inp = box.querySelector('.qb-vis-input');
      const prev = box.querySelector('.qb-vis-preview');
      const clr = box.querySelector('.qb-vis-clear');
      const fileInp = box.querySelector('.qb-vis-file');
      const upLabel = box.querySelector('.qb-vis-uplabel');
      if (inp) {
        inp.oninput = () => {
          const val = inp.value;
          setValForScope(scope, val);
          if (prev) {
            const html = val.trim() ? renderVisual(val.trim()) : '';
            prev.innerHTML = html;
            prev.style.display = html ? '' : 'none';
          }
        };
      }
      if (clr) {
        clr.onclick = () => {
          if (syncBefore) syncBefore();
          setValForScope(scope, '');
          redraw();
        };
      }
      if (fileInp) {
        fileInp.onchange = async () => {
          const file = fileInp.files?.[0];
          if (!file) return;
          if (syncBefore) syncBefore();
          if (upLabel) upLabel.textContent = '⏳ Upload...';
          fileInp.disabled = true;
          try {
            const url = await apiUploadImage(file);
            setValForScope(scope, url);
            redraw();
          } catch (err) {
            alert(err.message);
            if (upLabel) upLabel.textContent = '📤 Upload Gambar';
            fileInp.disabled = false;
          }
        };
      }
    });
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    if (state.livePollInterval) {
      clearInterval(state.livePollInterval);
      state.livePollInterval = null;
    }
  }

  function navigate(hash) {
    stopTimer();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    if (/\/daftarnama\/?$/i.test(window.location.pathname) && hash !== '#/daftarnama') {
      const basePath = window.location.pathname.replace(/\/daftarnama\/?$/i, '/');
      window.history.replaceState(null, '', basePath + hash);
      route();
      return;
    }
    if (window.location.hash === hash) {
      route();
    } else {
      window.location.hash = hash;
    }
  }

  function renderBuildMetaFooter() {
    const parts = [];
    if (APP_META.version) parts.push(`Versi ${esc(APP_META.version)}`);
    if (APP_META.updated) parts.push(`Pembaruan terakhir: ${esc(APP_META.updated)}`);
    return `
      <footer class="app-build-footer" aria-label="Informasi versi dan pengelola aplikasi">
        ${parts.length ? `<div>${parts.join(' · ')}</div>` : ''}
        <div>Managed by <a href="https://hosterbyte.com" target="_blank" rel="noopener noreferrer">hosterbyte.com</a></div>
      </footer>
    `;
  }

  function renderTopbar(showHomeBtn = false, parentMode = false) {
    return `
      <header class="topbar">
        <div class="topbar-inner">
          <div class="brand" onclick="window.__cbt.go('#/')">
            <div class="brand-badge">🦉</div>
            <div>
              <div class="brand-title">CBT 3R</div>
              <div class="brand-sub">soal.masbek.id</div>
            </div>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            ${showHomeBtn ? `<button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/')">🏠 Beranda</button>` : ''}
            ${parentMode ? '' : '<button class="btn btn-ghost btn-sm" onclick="window.__cbt.openParent()">👨‍👩‍👧‍👦 Orang Tua</button>'}
          </div>
        </div>
      </header>
    `;
  }

  // ---------- 1. HOME SCREEN (Choose Child — Zero Login, Grouped by Jenjang) ----------
  async function renderHome() {
    appEl.innerHTML = `${renderTopbar(false)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat profil anak...</p></div></div>`;
    try {
      const homeData = await apiGet('home');
      const { children, grades = [] } = homeData;
      state.soundAllowed = !!homeData.sound_enabled;

      // Group children per jenjang/grade
      const gradeMap = new Map();
      grades.forEach(g => {
        gradeMap.set(Number(g.id), {
          id: Number(g.id),
          name: g.name,
          academic_year: g.academic_year || 'TP 2026/2027',
          exam_count: Number(g.exam_count || 0),
          children: []
        });
      });

      const unassigned = [];
      children.forEach(c => {
        const gid = Number(c.grade_id);
        if (gid && gradeMap.has(gid)) {
          gradeMap.get(gid).children.push(c);
        } else {
          let found = false;
          for (const g of gradeMap.values()) {
            if (g.name.toLowerCase() === (c.active_grade_label || '').toLowerCase()) {
              g.children.push(c);
              found = true;
              break;
            }
          }
          if (!found) unassigned.push(c);
        }
      });

      const sections = [];
      for (const g of gradeMap.values()) {
        if (g.children.length > 0) {
          sections.push(g);
        }
      }
      if (unassigned.length > 0) {
        sections.push({
          id: 0,
          name: 'Lainnya',
          academic_year: '',
          exam_count: 0,
          children: unassigned
        });
      }

      const homeCards = sections.flatMap(sec => sec.children.map(child => ({ child, gradeId: String(sec.id) })));
      if (!sections.some(sec => String(sec.id) === state.homeGradeFilter)) state.homeGradeFilter = 'all';
      const selectedGrade = sections.find(sec => String(sec.id) === state.homeGradeFilter);

      const renderCard = ({ child: c, gradeId }) => `
        <button type="button" class="child-card" data-child-slug="${esc(c.slug)}" data-home-grade="${gradeId}"
          aria-label="Pilih profil ${esc(c.name)}, ${esc(c.active_grade_label || c.grade_name || '')}"
          ${state.homeGradeFilter !== 'all' && state.homeGradeFilter !== gradeId ? 'hidden' : ''}>
          <div class="child-card-banner" style="background:${esc(c.theme_color)}"></div>
          <div class="child-avatar" aria-hidden="true" style="background:${esc(c.theme_color)}22; border: 3px solid ${esc(c.theme_color)};">
            ${esc(c.avatar_emoji)}
          </div>
          <div class="child-card-body">
            <div class="child-card-title-row">
              <span class="child-name">${esc(c.name)}</span>
              <span class="child-grade-pill" style="background:${esc(c.theme_color)};">${esc(c.active_grade_label || c.grade_name || '')}</span>
            </div>
            <span class="child-card-cta">Pilih profil <span aria-hidden="true">→</span></span>
          </div>
        </button>
      `;

      appEl.innerHTML = `
        ${renderTopbar(false)}
        <main class="container home-screen">
          <div class="hero-box">
            <h1>Siapa yang mau latihan? ✨</h1>
            <p>Pilih kelas, lalu pilih namamu.</p>
          </div>
          ${homeCards.length ? `
            <div class="home-picker-heading">Pilih kelas</div>
            <div class="home-grade-filters" role="group" aria-label="Saring profil menurut kelas">
              <button type="button" class="home-grade-filter" data-home-filter="all" aria-pressed="${state.homeGradeFilter === 'all'}">Semua</button>
              ${sections.map(sec => `<button type="button" class="home-grade-filter" data-home-filter="${sec.id}" aria-pressed="${state.homeGradeFilter === String(sec.id)}">${esc(sec.name)}</button>`).join('')}
            </div>
            <div class="home-results-heading" id="home-results-heading" role="status">${selectedGrade ? `Profil ${esc(selectedGrade.name)}` : 'Semua profil'}</div>
            <div class="children-grid">${homeCards.map(renderCard).join('')}</div>
          ` : '<p class="home-empty">Belum ada profil anak. Daftarkan nama untuk mulai latihan.</p>'}
          <div class="home-register-row">
            <span>Belum ada namamu?</span>
            <button type="button" class="home-register-link" onclick="window.__cbt.go('#/daftarnama')">📝 Daftar Nama Baru</button>
          </div>
          ${renderBuildMetaFooter()}
        </main>
      `;
      const homeMain = appEl.querySelector('.home-screen');
      const filters = [...homeMain.querySelectorAll('[data-home-filter]')];
      const cards = [...homeMain.querySelectorAll('[data-child-slug]')];
      filters.forEach(button => button.addEventListener('click', () => {
        state.homeGradeFilter = button.dataset.homeFilter;
        filters.forEach(filter => filter.setAttribute('aria-pressed', String(filter === button)));
        cards.forEach(card => { card.hidden = state.homeGradeFilter !== 'all' && card.dataset.homeGrade !== state.homeGradeFilter; });
        const grade = sections.find(sec => String(sec.id) === state.homeGradeFilter);
        homeMain.querySelector('#home-results-heading').textContent = grade ? `Profil ${grade.name}` : 'Semua profil';
      }));
      cards.forEach(card => card.addEventListener('click', () => window.__cbt.pickChild(card.dataset.childSlug)));

    } catch (e) {
      renderError(e.message);
    }
  }

  // ---------- 2. CHILD SCREEN (Choose Grade + Accumulation) ----------
  async function renderChild(slug) {
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat kelas...</p></div></div>`;
    try {
      const { child, grades, stats, recent_attempts } = await apiGet('child', { slug });
      state.activeChild = child;
      sessionStorage.setItem('cbt3r_active_child', JSON.stringify(child));
      appEl.innerHTML = `
        ${renderTopbar(true)}
        <main class="container ${Number(child.is_tk) ? 'tk-mode' : ''}">
          <div class="back-row">
            <button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/')">⬅️ Ganti Nama</button>
          </div>
          <div class="profile-banner" style="background:${esc(child.theme_color)}; border-bottom-color:${esc(child.theme_dark)}">
            <div class="profile-banner-emoji">${esc(child.avatar_emoji)}</div>
            <div>
              <h2>Halo, ${esc(child.name)}! 👋</h2>
              <p>Ayo pilih kelas dan mulai latihan!</p>
            </div>
          </div>

          <div class="stats-strip">
            <div class="stat-box">
              <div class="val" style="color:var(--duo-amber-dark)">⭐ ${stats.total_stars}</div>
              <div class="lbl">Total Bintang</div>
            </div>
            <div class="stat-box">
              <div class="val" style="color:var(--duo-green-dark)">${stats.total_attempts}x</div>
              <div class="lbl">Latihan Selesai</div>
            </div>
            <div class="stat-box">
              <div class="val" style="color:var(--duo-blue-dark)">${stats.avg_score || 0}</div>
              <div class="lbl">Rata-rata Nilai</div>
            </div>
          </div>

          <h3 class="section-title">🏫 Pilih Kelas</h3>
          <div class="grade-list">
            ${grades.length ? grades.map(g => {
              const isMulti = grades.length > 1;
              const isPrimary = Number(g.is_primary) === 1;
              const roleBadge = isMulti
                ? (isPrimary
                    ? `<span style="display:inline-block;margin-left:6px;background:#E6FCF5;color:#0CA678;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">⭐ Kelas Utama</span>`
                    : `<span style="display:inline-block;margin-left:6px;background:#EEF8FF;color:#1899D6;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;">🔗 Kelas Tambahan</span>`)
                : '';
              return `
                <div class="grade-card" onclick="window.__cbt.pickGrade(${g.id})">
                  <div>
                    <div class="grade-title">${esc(g.name)}${roleBadge}</div>
                    <div class="grade-meta">${esc(g.academic_year)} • ${g.exam_count} paket soal</div>
                  </div>
                  <div class="btn btn-green btn-sm">Buka ➡️</div>
                </div>
              `;
            }).join('') : '<div class="empty-box">Belum ada kelas terdaftar.</div>'}
          </div>

          ${recent_attempts.length ? `
            <div class="history-heading">
              <h3 class="section-title">🏆 Riwayat Latihan Terakhir</h3>
              <button type="button" class="btn btn-blue btn-sm" id="child-history-all">Lihat semua riwayat ➡️</button>
            </div>
            <div class="exam-list">
              ${recent_attempts.slice(0, 5).map(a => `
                <div class="exam-card" style="cursor:default; padding:14px 16px;">
                  <div class="exam-card-top">
                    <div>
                      <span class="subject-badge">${esc(a.subject)} • ${esc(a.grade_name)}</span>
                      <div style="font-size:17px;font-weight:900;">${esc(a.exam_title)}</div>
                      <div class="exam-meta-row">
                        <span>📅 ${formatDateID(a.finished_at)}</span>
                        <span>✅ ${a.correct_count}/${a.total_questions} benar</span>
                      </div>
                    </div>
                    <div class="score-pill ${a.score >= 80 ? 'high' : ''}">
                      ${renderStars(a.stars)} ${a.score}
                    </div>
                  </div>
                  <button type="button" class="btn btn-blue btn-sm history-answer-btn" data-child-attempt="${a.id}">📖 Lihat jawaban</button>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </main>
      `;
      document.getElementById('child-history-all')?.addEventListener('click', () => {
        navigate(`#/history/${encodeURIComponent(child.slug)}`);
      });
      appEl.querySelectorAll('[data-child-attempt]').forEach(btn => {
        btn.addEventListener('click', () => openAttemptSnapshotModal(Number(btn.dataset.childAttempt), child.slug));
      });
    } catch (e) {
      renderError(e.message);
    }
  }

  // ---------- Completed attempts and their saved answers ----------
  async function renderChildHistory(slug) {
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat riwayat jawaban...</p></div></div>`;
    let child = null;
    let total = 0;
    let attempts = [];
    let hasMore = false;
    const draw = () => {
      appEl.innerHTML = `
        ${renderTopbar(true)}
        <main class="container ${Number(child.is_tk) ? 'tk-mode' : ''}">
          <div class="back-row"><button class="btn btn-ghost btn-sm" id="history-back">⬅️ Kembali ke ${esc(child.name)}</button></div>
          <div class="history-heading">
            <h2 class="section-title">📖 Riwayat Jawaban ${esc(child.name)}</h2>
            <span class="history-count">${attempts.length} dari ${total} latihan</span>
          </div>
          <p class="history-intro">Buka latihan yang sudah selesai untuk melihat jawaban, kunci, dan pembahasannya.</p>
          <div class="exam-list">
            ${attempts.length ? attempts.map(a => `
              <div class="exam-card history-card">
                <div class="exam-card-top">
                  <div>
                    <span class="subject-badge">${esc(a.subject)} • ${esc(a.grade_name)}</span>
                    <h3 class="exam-title">${esc(a.exam_title)}</h3>
                  </div>
                  <span class="score-pill ${a.score >= 80 ? 'high' : ''}">${renderStars(a.stars)} ${a.score}</span>
                </div>
                <div class="exam-meta-row">
                  <span>📅 ${formatDateID(a.finished_at)} ${esc(String(a.finished_at).slice(11, 16))}</span>
                  <span>✅ ${a.correct_count}/${a.total_questions} benar</span>
                  <span>❌ ${a.wrong_count} salah</span>
                </div>
                <button type="button" class="btn btn-blue btn-sm history-answer-btn" data-child-attempt="${a.id}">📖 Lihat jawaban &amp; pembahasan</button>
              </div>
            `).join('') : '<div class="empty-box">Belum ada latihan yang selesai.</div>'}
          </div>
          ${hasMore ? '<button type="button" class="btn btn-ghost btn-block" id="history-more">Muat riwayat berikutnya</button>' : ''}
        </main>
      `;
      document.getElementById('history-back').onclick = () => navigate(`#/child/${encodeURIComponent(slug)}`);
      appEl.querySelectorAll('[data-child-attempt]').forEach(btn => {
        btn.onclick = () => openAttemptSnapshotModal(Number(btn.dataset.childAttempt), slug);
      });
      document.getElementById('history-more')?.addEventListener('click', async (event) => {
        const btn = event.currentTarget;
        btn.disabled = true;
        btn.textContent = 'Memuat...';
        try { await loadMore(); } catch (e) { btn.disabled = false; btn.textContent = 'Coba lagi'; alert(e.message); }
      });
    };
    const loadMore = async () => {
      const beforeId = attempts.length ? Number(attempts[attempts.length - 1].id) : 0;
      const page = await apiGet('child_attempts', { slug, before_id: beforeId });
      if (!child) total = Number(page.total) || 0;
      child = page.child;
      attempts = attempts.concat(page.attempts || []);
      hasMore = !!page.has_more;
      draw();
    };
    try { await loadMore(); } catch (e) { renderError(e.message); }
  }

  // ---------- 3. GRADE SCREEN (List Exams with Status Filter, Progress Bar & Schedule Badges) ----------
  async function renderGrade(gradeId) {
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat paket soal...</p></div></div>`;
    try {
      if (!state.activeChild) {
        try { state.activeChild = JSON.parse(sessionStorage.getItem('cbt3r_active_child') || 'null'); } catch(e){}
      }
      const childParams = state.activeChild ? { child_id: state.activeChild.id, child_slug: state.activeChild.slug } : {};
      const { grade, child, exams } = await apiGet('grade_exams', { grade_id: gradeId, ...childParams });
      const currentChild = child || state.activeChild || {
        name: grade.child_name || 'Anak',
        slug: grade.child_slug || '',
        avatar_emoji: grade.avatar_emoji || '🌟',
        theme_color: grade.theme_color || '#1CB0F6',
        theme_dark: grade.theme_dark || '#1899D6',
        is_tk: grade.is_tk || 0,
      };
      if (child) {
        state.activeChild = child;
        sessionStorage.setItem('cbt3r_active_child', JSON.stringify(child));
      }
      const categories = ['ALL', ...Array.from(new Set(exams.map(e => e.category)))];
      if (!categories.includes(state.categoryFilter)) state.categoryFilter = 'ALL';

      const completedCount = exams.filter(e => Number(e.attempt_count) > 0).length;
      const todoCount = exams.length - completedCount;
      const pctDone = exams.length ? Math.round((completedCount / exams.length) * 100) : 0;

      const examPriority = (ex) => {
        if (Number(ex.draft_total) > 0) return 0; // Sedang dikerjakan paling atas
        if (Number(ex.attempt_count) === 0) return 1; // Belum dikerjakan berikutnya
        return 2; // Sudah selesai di bawah
      };

      const draw = () => {
        const q = (state.gradeSearch || '').trim().toLowerCase();
        let filtered = state.categoryFilter === 'ALL'
          ? exams.slice()
          : exams.filter(e => e.category === state.categoryFilter);

        if (q) {
          filtered = filtered.filter(e =>
            `${e.subject} ${e.title} ${e.category} ${e.description} ${e.exam_date}`.toLowerCase().includes(q)
          );
        }

        const catBase = filtered.length;
        const catTodo = filtered.filter(e => Number(e.attempt_count) === 0 || Number(e.draft_total) > 0).length;
        const catDone = filtered.filter(e => Number(e.attempt_count) > 0).length;

        if (state.statusFilter === 'TODO') {
          filtered = filtered.filter(e => Number(e.attempt_count) === 0 || Number(e.draft_total) > 0);
        } else if (state.statusFilter === 'DONE') {
          filtered = filtered.filter(e => Number(e.attempt_count) > 0);
        }

        // Smart sort: In-progress -> Todo -> Done, then chronological (Bab 1 -> 5, Senin -> Jumat)
        filtered.sort((a, b) => {
          const pa = examPriority(a);
          const pb = examPriority(b);
          if (pa !== pb) return pa - pb;
          const da = String(a.exam_date || '');
          const db = String(b.exam_date || '');
          if (da !== db) return da.localeCompare(db);
          return Number(a.id) - Number(b.id);
        });

        const listContainer = document.getElementById('grade-dynamic-area');
        if (!listContainer) return;

        listContainer.innerHTML = `
          <div class="filter-tabs" style="margin-bottom:10px;">
            <button class="filter-pill ${state.statusFilter === 'ALL' ? 'active' : ''}" data-st="ALL">📋 Semua (${catBase})</button>
            <button class="filter-pill ${state.statusFilter === 'TODO' ? 'active' : ''}" data-st="TODO">🔥 Belum Selesai (${catTodo})</button>
            <button class="filter-pill ${state.statusFilter === 'DONE' ? 'active' : ''}" data-st="DONE">✅ Sudah Selesai (${catDone})</button>
          </div>

          ${categories.length > 2 ? `
            <div class="filter-tabs">
              ${categories.map(cat => `
                <button class="filter-pill ${state.categoryFilter === cat ? 'active' : ''}" data-cat="${esc(cat)}">
                  ${cat === 'ALL' ? '🏷️ Semua Kategori' : esc(cat)}
                </button>
              `).join('')}
            </div>
          ` : ''}

          <div class="exam-list">
            ${filtered.length ? filtered.map(ex => {
              const hasDraft = Number(ex.draft_total) > 0;
              const isDone = Number(ex.attempt_count) > 0;
              const isHigh = Number(ex.best_score) >= 80;
              const statusCls = hasDraft ? 'status-progress' : (!isDone ? 'status-todo' : (isHigh ? 'status-done' : 'status-retry'));
              const draftPct = hasDraft ? Math.round((Number(ex.draft_answered) / Number(ex.draft_total)) * 100) : 0;

              return `
              <div class="exam-card ${statusCls}" onclick="window.__cbt.go('#/exam/${ex.id}')">
                <div class="exam-card-top">
                  <div>
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                      <span class="subject-badge" style="margin:0;">${esc(ex.subject)}</span>
                      ${renderScheduleBadge(ex.exam_date)}
                    </div>
                    <h3 class="exam-title">${esc(ex.title)}</h3>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
                    ${hasDraft
                      ? `<div class="resume-pill">⏸️ Lanjut (${ex.draft_answered}/${ex.draft_total})</div>`
                      : ''
                    }
                    ${isDone
                      ? `<div class="score-pill ${isHigh ? 'high' : ''}">${isHigh ? '✅' : '🔁'} ⭐ ${ex.best_score}</div>`
                      : (hasDraft ? '' : `<div class="score-pill" style="background:var(--duo-blue-soft);color:var(--duo-blue-dark);">🆕 Mulai</div>`)
                    }
                  </div>
                </div>
                ${hasDraft ? `
                  <div class="progress-track" style="height:10px;">
                    <div class="progress-fill" style="width:${Math.max(6, draftPct)}%;background:var(--duo-amber);"></div>
                  </div>
                ` : ''}
                ${ex.description ? `<div style="font-size:15px;font-weight:700;color:var(--text-muted);">${esc(ex.description)}</div>` : ''}
                <div class="exam-meta-row">
                  <span>📝 ${ex.question_count} Soal</span>
                  <span>🏷️ ${esc(ex.category)}</span>
                  ${isDone ? `<span>🔁 ${ex.attempt_count}x (Terakhir: ${ex.last_score}${!isHigh ? ' • Yuk ulangi!' : ''})</span>` : ''}
                </div>
              </div>
            `;
            }).join('') : `<div class="empty-box">${q ? `🔍 Tidak ditemukan paket soal untuk "${esc(state.gradeSearch)}"` : '🎉 Tidak ada paket soal di filter ini!'}</div>`}
          </div>
        `;

        listContainer.querySelectorAll('.filter-pill[data-st]').forEach(btn => {
          btn.addEventListener('click', () => {
            playTone('tap');
            state.statusFilter = btn.dataset.st;
            draw();
          });
        });
        listContainer.querySelectorAll('.filter-pill[data-cat]').forEach(btn => {
          btn.addEventListener('click', () => {
            playTone('tap');
            state.categoryFilter = btn.dataset.cat;
            draw();
          });
        });
      };

      appEl.innerHTML = `
        ${renderTopbar(true)}
        <main class="container ${Number(currentChild.is_tk) ? 'tk-mode' : ''}">
          <div class="back-row">
            <button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/child/${esc(currentChild.slug)}')">⬅️ Kembali ke ${esc(currentChild.name)}</button>
          </div>

          <div class="profile-banner" style="background:${esc(currentChild.theme_color)}; border-bottom-color:${esc(currentChild.theme_dark)}">
            <div class="profile-banner-emoji">${esc(currentChild.avatar_emoji)}</div>
            <div>
              <h2>${esc(currentChild.name)} — ${esc(grade.name)}</h2>
              <p>${esc(grade.academic_year)} • ${exams.length} Paket Soal Tersedia</p>
            </div>
          </div>

          <div class="grade-progress-box">
            <div class="grade-progress-top">
              <span>🎯 Progres ${esc(currentChild.name)}: ${completedCount} dari ${exams.length} paket soal selesai</span>
              <span style="color:var(--duo-green-dark);">${pctDone}%</span>
            </div>
            <div class="progress-track" style="height:14px;">
              <div class="progress-fill" style="width:${Math.max(pctDone > 0 ? 6 : 0, pctDone)}%"></div>
            </div>
          </div>

          <div class="search-bar">
            <span class="search-icon">🔍</span>
            <input type="search" id="grade-search-input" placeholder="Cari mapel, bab, atau judul soal..." value="${esc(state.gradeSearch)}" autocomplete="off">
            <button type="button" class="search-clear" id="grade-search-clear" style="display:${state.gradeSearch ? 'inline-flex' : 'none'};" title="Hapus pencarian">✕</button>
          </div>

          <div id="grade-dynamic-area"></div>
        </main>
      `;

      const sInput = document.getElementById('grade-search-input');
      const sClear = document.getElementById('grade-search-clear');
      sInput.addEventListener('input', () => {
        state.gradeSearch = sInput.value;
        sClear.style.display = sInput.value ? 'inline-flex' : 'none';
        draw();
      });
      sClear.addEventListener('click', () => {
        state.gradeSearch = '';
        sInput.value = '';
        sClear.style.display = 'none';
        sInput.focus();
        draw();
      });

      draw();
    } catch (e) {
      renderError(e.message);
    }
  }

  // ---------- 4. EXAM PRE-START SCREEN ----------
  async function renderExamIntro(examId) {
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Menyiapkan soal...</p></div></div>`;
    try {
      if (!state.activeChild) {
        try { state.activeChild = JSON.parse(sessionStorage.getItem('cbt3r_active_child') || 'null'); } catch(e){}
      }
      const childParams = state.activeChild ? { child_id: state.activeChild.id, child_slug: state.activeChild.slug } : {};
      const data = await apiGet('exam', { exam_id: examId, ...childParams });
      const { exam, child, questions, history } = data;
      state.soundAllowed = !!data.sound_enabled;
      let draft = data.draft || null;
      if (child) {
        state.activeChild = child;
        sessionStorage.setItem('cbt3r_active_child', JSON.stringify(child));
      }
      const isTk = Number(exam.is_tk) === 1;
      let selectedMode = isTk ? (exam.default_mode || 'practice') : 'cbt';
      let shuffleQ = true;

      const resumeFromDraft = () => {
        if (!draft) return;
        const qById = new Map(questions.map(q => [Number(q.id), q]));
        let ordered = [];
        if (Array.isArray(draft.question_order) && draft.question_order.length) {
          ordered = draft.question_order.map(id => qById.get(Number(id))).filter(Boolean);
        }
        if (ordered.length !== questions.length) {
          ordered = questions.slice();
        }
        const modeToUse = isTk ? (draft.mode || selectedMode) : 'cbt';
        startQuiz(exam, ordered, modeToUse, 'all', draft);
      };

      const draw = () => {
        appEl.innerHTML = `
          ${renderTopbar(true)}
          <main class="container ${isTk ? 'tk-mode' : ''}">
            <div class="back-row">
              <button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/grade/${exam.grade_id}')">⬅️ Daftar Paket Soal</button>
            </div>

            ${draft ? `
              <div class="resume-card">
                <h3>⏸️ Ada latihan yang belum selesai!</h3>
                <div class="exam-meta-row" style="margin-bottom:14px;color:#5A4100;">
                  <span>✅ Terjawab: <strong>${draft.answered_count} / ${draft.total_questions} soal</strong></span>
                  <span>📍 Soal ke-${Math.min(draft.current_index + 1, Math.max(1, draft.total_questions))}</span>
                  <span>⏱️ ${formatDuration(draft.elapsed_seconds)}</span>
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:10px;">
                  <button class="btn btn-green" style="flex:1;min-width:220px;" id="btn-resume-draft">
                    ▶️ LANJUTKAN LATIHAN (SOAL KE-${Math.min(draft.current_index + 1, Math.max(1, draft.total_questions))})
                  </button>
                  <button class="btn btn-ghost btn-sm" id="btn-discard-draft">🔁 Mulai dari Awal</button>
                </div>
              </div>
            ` : ''}

            <div class="prestart-card">
              <span class="subject-badge">${esc(exam.subject)} • ${esc(exam.grade_name)}</span>
              <h1 style="margin:6px 0 8px;font-size:clamp(22px,5vw,28px);font-weight:900;">${esc(exam.title)}</h1>
              <div class="exam-meta-row" style="margin-bottom:14px;">
                <span>👤 ${esc(exam.child_name)}</span>
                <span>📅 ${formatDateID(exam.exam_date)}</span>
                <span>📝 ${questions.length} Soal</span>
              </div>
              ${exam.description ? `<p style="font-size:17px;font-weight:700;color:var(--text-muted);margin:0 0 14px;">${esc(exam.description)}</p>` : ''}

              ${isTk ? `
                <div style="font-size:17px;font-weight:900;margin-top:16px;">Pilih Cara Mengerjakan:</div>
                <div class="mode-grid">
                  <button type="button" class="mode-option ${selectedMode === 'practice' ? 'selected' : ''}" id="mode-practice">
                    <h4>🌟 Mode Latihan (Ala Duolingo)</h4>
                    <p>Jawab langsung dicek benar/salah + penjelasan tiap soal. Cocok untuk belajar!</p>
                  </button>
                  <button type="button" class="mode-option ${selectedMode === 'cbt' ? 'selected' : ''}" id="mode-cbt">
                    <h4>📝 Mode Ulangan (CBT)</h4>
                    <p>Jawab semua soal sampai akhir, bisa loncat nomor, nilai muncul di akhir.</p>
                  </button>
                </div>
              ` : `
                <div style="font-size:17px;font-weight:900;margin-top:16px;">Mode Pengerjaan:</div>
                <div class="mode-grid" style="grid-template-columns:1fr;">
                  <button type="button" class="mode-option selected" id="mode-cbt">
                    <h4>📝 Mode Ulangan (CBT) • Default SD</h4>
                    <p>Jawab semua soal sampai akhir, bisa loncat nomor, nilai &amp; pembahasan muncul setelah selesai.</p>
                  </button>
                </div>
              `}

              <label class="toggle-row">
                <span>🔀 Acak urutan soal saat latihan</span>
                <input type="checkbox" id="chk-shuffle" ${shuffleQ ? 'checked' : ''}>
              </label>

              <button class="btn btn-green btn-block" id="btn-start-quiz" style="font-size:21px;min-height:62px;" ${questions.length ? '' : 'disabled'}>
                🚀 MULAI LATIHAN (${questions.length} SOAL)
              </button>

              ${history.length ? `
                <div style="margin-top:22px;padding-top:16px;border-top:2px dashed var(--border);">
                  <div style="font-size:16px;font-weight:900;margin-bottom:8px;">📊 Riwayat Jawaban ${esc(exam.child_name)} di Paket Soal Ini:</div>
                  <div style="display:flex;flex-wrap:wrap;gap:8px;">
                    ${history.slice(0, 6).map((h, i) => `
                      <button type="button" class="score-pill history-score-btn ${h.score >= 80 ? 'high' : ''}" data-history-attempt="${h.id}">
                        ${formatDateID(h.finished_at)}: ${h.score} (${h.correct_count}/${h.total_questions}) · Lihat jawaban
                      </button>
                    `).join('')}
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm" id="exam-history-all" style="margin-top:10px;">Lihat semua riwayat ➡️</button>
                </div>
              ` : ''}
            </div>
          </main>
        `;

        const btnResume = document.getElementById('btn-resume-draft');
        if (btnResume) btnResume.onclick = () => { playTone('tap'); resumeFromDraft(); };
        const btnDiscard = document.getElementById('btn-discard-draft');
        if (btnDiscard) {
          btnDiscard.onclick = async () => {
            if (!confirm('Hapus progres latihan sebelumnya dan mulai dari awal?')) return;
            await apiPost('delete_draft', {
              exam_id: exam.id,
              child_id: state.activeChild ? state.activeChild.id : exam.child_id
            });
            draft = null;
            draw();
          };
        }
        const btnModePractice = document.getElementById('mode-practice');
        if (btnModePractice) btnModePractice.onclick = () => { if (!isTk) return; playTone('tap'); selectedMode = 'practice'; draw(); };
        const btnModeCbt = document.getElementById('mode-cbt');
        if (btnModeCbt) btnModeCbt.onclick = () => { playTone('tap'); selectedMode = 'cbt'; draw(); };
        const chk = document.getElementById('chk-shuffle');
        if (chk) chk.onchange = () => { shuffleQ = chk.checked; };
        document.getElementById('btn-start-quiz').onclick = () => {
          playTone('tap');
          let qList = questions.slice();
          if (shuffleQ) {
            for (let i = qList.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [qList[i], qList[j]] = [qList[j], qList[i]];
            }
          }
          startQuiz(exam, qList, selectedMode, 'all', null);
        };
        appEl.querySelectorAll('[data-history-attempt]').forEach(btn => {
          btn.onclick = () => openAttemptSnapshotModal(Number(btn.dataset.historyAttempt), exam.child_slug);
        });
        document.getElementById('exam-history-all')?.addEventListener('click', () => {
          navigate(`#/history/${encodeURIComponent(exam.child_slug)}`);
        });
      };

      draw();
    } catch (e) {
      renderError(e.message);
    }
  }

  // ---------- 5. DUOLINGO QUIZ PLAYER ----------
  function buildDraftPayload(qz, liveStatus = 'active') {
    const childId = state.activeChild ? state.activeChild.id : (qz.exam.child_id || null);
    const childSlug = state.activeChild ? state.activeChild.slug : (qz.exam.child_slug || null);
    return {
      exam_id: qz.exam.id,
      child_id: childId,
      child_slug: childSlug,
      mode: qz.mode,
      difficulty_filter: qz.difficultyFilter || 'all',
      current_index: qz.index,
      elapsed_seconds: qz.elapsedSec || 0,
      question_order: qz.questions.map(q => q.id),
      answers: qz.answers,
      checked: qz.checked,
      flagged: qz.flagged,
      total_questions: qz.questions.length,
      live_status: liveStatus,
    };
  }

  function saveDraft(useBeacon = false, liveStatus = 'active') {
    const qz = state.quiz;
    if (!qz || qz.submitting) return;
    const payload = JSON.stringify(buildDraftPayload(qz, liveStatus));
    const url = `${API}?action=save_draft`;
    if (useBeacon && navigator.sendBeacon) {
      try {
        navigator.sendBeacon(url, new Blob([payload], { type: 'application/json' }));
        return;
      } catch (_) {}
    }
    const statusEl = document.getElementById('save-status');
    if (statusEl && liveStatus === 'active') statusEl.textContent = '💾 Menyimpan...';
    const opts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    };
    if (useBeacon) opts.keepalive = true;
    fetch(url, opts).then((res) => {
      const el = document.getElementById('save-status');
      if (el) el.textContent = res.ok ? '💾 Tersimpan' : '⚠️ Mengulang simpan...';
    }).catch(() => {
      const el = document.getElementById('save-status');
      if (el) el.textContent = '⚠️ Offline/Ulang...';
    });
  }

  window.addEventListener('pagehide', () => saveDraft(true, 'paused'));
  document.addEventListener('visibilitychange', () => {
    if (!state.quiz) return;
    if (document.visibilityState === 'hidden') {
      saveDraft(true, 'paused');
    } else if (document.visibilityState === 'visible') {
      saveDraft(false, 'active');
    }
  });

  function startQuiz(exam, questions, mode, difficultyFilter = 'all', resumeDraft = null) {
    if (Number(exam.is_tk) !== 1 && mode === 'practice') {
      mode = 'cbt';
    }
    stopTimer();
    const baseElapsed = resumeDraft ? (Number(resumeDraft.elapsed_seconds) || 0) : 0;
    state.quiz = {
      exam,
      questions,
      mode,
      difficultyFilter,
      index: resumeDraft ? Math.min(Number(resumeDraft.current_index) || 0, Math.max(0, questions.length - 1)) : 0,
      answers: resumeDraft && resumeDraft.answers ? { ...resumeDraft.answers } : {},
      checked: resumeDraft && resumeDraft.checked ? { ...resumeDraft.checked } : {},
      flagged: resumeDraft && resumeDraft.flagged ? { ...resumeDraft.flagged } : {},
      startedAt: Date.now() - (baseElapsed * 1000),
      elapsedSec: baseElapsed,
      submitting: false,
      lastHeartbeat: Date.now(),
    };

    state.timerInterval = setInterval(() => {
      if (!state.quiz) return;
      state.quiz.elapsedSec = Math.floor((Date.now() - state.quiz.startedAt) / 1000);
      const tEl = document.getElementById('quiz-timer');
      if (tEl) {
        const m = String(Math.floor(state.quiz.elapsedSec / 60)).padStart(2, '0');
        const s = String(state.quiz.elapsedSec % 60).padStart(2, '0');
        tEl.textContent = `⏱️ ${m}:${s}`;
      }
      // Heartbeat every 10s while tab is visible so Live Monitor stays accurate
      if (document.visibilityState === 'visible' && Date.now() - state.quiz.lastHeartbeat >= 10000) {
        state.quiz.lastHeartbeat = Date.now();
        saveDraft(false, 'active');
      }
    }, 1000);

    saveDraft(false);
    fetch(`${API}?action=log_event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: resumeDraft ? 'resume_exam' : 'start_exam',
        exam_id: exam.id,
        detail: `${resumeDraft ? 'Melanjutkan' : 'Mulai'} (${mode === 'practice' ? 'Mode Latihan' : 'Mode Ulangan'}) • ${questions.length} soal`,
      }),
    }).catch(() => {});
    renderQuizQuestion();
  }

  function renderQuizQuestion() {
    const qz = state.quiz;
    if (!qz) return;
    const q = qz.questions[qz.index];
    const total = qz.questions.length;
    const isTk = Number(qz.exam.is_tk) === 1;
    const isPractice = qz.mode === 'practice';
    const userChoice = qz.answers[q.id] || '';
    const isChecked = isPractice && !!qz.checked[q.id];
    const isCorrect = isChecked && userChoice === q.correct_key;

    const answeredCount = Object.keys(qz.answers).length;
    const pct = isPractice
      ? Math.round(((qz.index + (isChecked ? 1 : 0)) / total) * 100)
      : Math.round((answeredCount / total) * 100);

    const hasOptionVisuals = q.options.some(op => op.visual && String(op.visual).trim() !== '');

    const m = String(Math.floor(qz.elapsedSec / 60)).padStart(2, '0');
    const s = String(qz.elapsedSec % 60).padStart(2, '0');

    let footerClass = '';
    if (isChecked) footerClass = isCorrect ? 'feedback-correct' : 'feedback-wrong';

    appEl.innerHTML = `
      <div class="quiz-shell ${isTk ? 'tk-mode' : ''}">
        <header class="quiz-header">
          <div class="quiz-header-inner">
            <button class="icon-btn" id="btn-exit-quiz" title="Keluar">✕</button>
            <div class="progress-track">
              <div class="progress-fill" style="width:${Math.max(4, pct)}%"></div>
            </div>
            <div class="quiz-counter">${qz.index + 1} / ${total}</div>
            ${state.soundAllowed ? `<button class="icon-btn" id="btn-toggle-sound" title="Suara">${state.soundOn ? '🔊' : '🔇'}</button>` : ''}
            ${!isPractice ? `<button class="icon-btn" id="btn-open-map" title="Daftar Soal">📋</button>` : ''}
          </div>
        </header>

        <main class="quiz-body">
          <div class="quiz-meta-bar">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              <span class="subject-badge" style="margin:0;">${esc(qz.exam.subject)} • Soal ${qz.index + 1}</span>
              ${renderDiffBadge(q.difficulty)}
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span id="save-status" class="save-status">💾 Tersimpan</span>
              ${state.soundAllowed ? `<button class="speak-btn" id="btn-speak">🔊 Bacakan</button>` : ''}
              <span id="quiz-timer" style="font-size:15px;font-weight:900;color:var(--text-muted);">⏱️ ${m}:${s}</span>
            </div>
          </div>

          <div class="question-prompt">${formatRichText(q.question_text)}</div>

          ${q.question_visual ? `<div class="question-visual-box">${renderVisual(q.question_visual)}</div>` : ''}

          <div class="options-list ${hasOptionVisuals ? 'visual-grid' : ''}">
            ${q.options.map(op => {
              let cls = '';
              if (isChecked) {
                if (op.key === q.correct_key) cls = 'correct';
                else if (op.key === userChoice) cls = 'wrong';
              } else if (op.key === userChoice) {
                cls = 'selected';
              }
              return `
                <button type="button" class="option-btn ${cls}" data-key="${esc(op.key)}" ${isChecked ? 'disabled' : ''}>
                  <span class="option-key">${esc(op.key)}</span>
                  <span class="option-content">
                    ${op.visual ? `<span class="option-visual">${renderVisual(op.visual)}</span>` : ''}
                    ${op.text ? `<span>${formatRichText(op.text)}</span>` : ''}
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        </main>

        <footer class="quiz-footer ${footerClass}">
          <div class="quiz-footer-inner">
            ${isChecked ? `
              <div class="feedback-banner">
                <div class="feedback-icon">${isCorrect ? '🎉' : '💡'}</div>
                <div>
                  <div class="feedback-title">${isCorrect ? `Hebat, ${esc(qz.exam.child_name)}! Jawabanmu Benar!` : `Belum tepat! Jawaban yang benar: ${esc(q.correct_key)}`}</div>
                  ${q.explanation ? `<p class="feedback-exp">${formatRichText(q.explanation)}</p>` : ''}
                </div>
              </div>
            ` : ''}

            <div class="footer-actions">
              ${isPractice ? `
                ${!isChecked ? `
                  <button class="btn btn-green btn-block" id="btn-check-practice" ${userChoice ? '' : 'disabled'}>
                    ✅ PERIKSA JAWABAN
                  </button>
                ` : `
                  <button class="btn ${isCorrect ? 'btn-green' : 'btn-red'} btn-block" id="btn-next-practice">
                    ${qz.index + 1 < total ? 'LANJUT SOAL BERIKUTNYA ➡️' : '🏆 LIHAT HASIL & NILAI'}
                  </button>
                `}
              ` : `
                <button class="btn btn-ghost btn-sm" id="btn-prev" ${qz.index === 0 ? 'disabled' : ''}>⬅️</button>
                <button class="btn ${qz.flagged[q.id] ? 'btn-amber' : 'btn-ghost'} btn-sm" id="btn-flag">
                  ${qz.flagged[q.id] ? '🚩 Ragu' : '🏳️ Ragu'}
                </button>
                ${qz.index + 1 < total ? `
                  <button class="btn btn-blue" style="flex:1;" id="btn-next">Lanjut ➡️</button>
                ` : `
                  <button class="btn btn-green" style="flex:1;" id="btn-finish-cbt">🏁 Selesai &amp; Lihat Nilai</button>
                `}
              `}
            </div>
          </div>
        </footer>
      </div>
    `;

    // Bind events
    document.getElementById('btn-exit-quiz').onclick = () => {
      if (confirm('Keluar sementara? Tenang, progres sudah tersimpan otomatis dan bisa dilanjutkan kapan saja!')) {
        saveDraft(true, 'paused');
        const gid = qz.exam.grade_id;
        state.quiz = null;
        navigate(`#/grade/${gid}`);
      }
    };

    const btnSound = document.getElementById('btn-toggle-sound');
    if (btnSound) {
      btnSound.onclick = () => {
        state.soundOn = !state.soundOn;
        localStorage.setItem('cbt3r_sound', state.soundOn ? '1' : '0');
        renderQuizQuestion();
      };
    }

    const btnSpeak = document.getElementById('btn-speak');
    if (btnSpeak) btnSpeak.onclick = () => speakText(q.question_text);

    appEl.querySelectorAll('.option-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (isChecked) return;
        playTone('tap');
        qz.answers[q.id] = btn.dataset.key;
        saveDraft(false);
        renderQuizQuestion();
      });
    });

    if (isPractice) {
      const btnCheck = document.getElementById('btn-check-practice');
      if (btnCheck) {
        btnCheck.onclick = () => {
          qz.checked[q.id] = true;
          playTone(qz.answers[q.id] === q.correct_key ? 'correct' : 'wrong');
          saveDraft(false);
          renderQuizQuestion();
        };
      }
      const btnNextP = document.getElementById('btn-next-practice');
      if (btnNextP) {
        btnNextP.onclick = () => {
          playTone('tap');
          if (qz.index + 1 < total) {
            qz.index++;
            saveDraft(false);
            renderQuizQuestion();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            submitQuiz();
          }
        };
      }
    } else {
      document.getElementById('btn-open-map').onclick = openQuestionMap;
      document.getElementById('btn-prev').onclick = () => {
        if (qz.index > 0) { qz.index--; saveDraft(false); renderQuizQuestion(); window.scrollTo(0, 0); }
      };
      document.getElementById('btn-flag').onclick = () => {
        qz.flagged[q.id] = !qz.flagged[q.id];
        saveDraft(false);
        renderQuizQuestion();
      };
      const btnNext = document.getElementById('btn-next');
      if (btnNext) {
        btnNext.onclick = () => { qz.index++; saveDraft(false); renderQuizQuestion(); window.scrollTo(0, 0); };
      }
      const btnFinish = document.getElementById('btn-finish-cbt');
      if (btnFinish) {
        btnFinish.onclick = () => {
          const unanswered = total - Object.keys(qz.answers).length;
          if (unanswered > 0 && !confirm(`Masih ada ${unanswered} soal belum dijawab. Tetap selesai dan lihat nilai?`)) {
            return;
          }
          submitQuiz();
        };
      }
    }
  }

  function openQuestionMap() {
    const qz = state.quiz;
    if (!qz) return;
    const total = qz.questions.length;
    const answered = Object.keys(qz.answers).length;
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="map-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <h3>📋 Peta Nomor Soal (${answered}/${total})</h3>
            <button class="icon-btn" id="close-map">✕</button>
          </div>
          <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:14px;font-weight:800;margin-bottom:8px;">
            <span>🟩 Sudah dijawab</span>
            <span>🟨 Ragu-ragu</span>
            <span>⬜ Belum</span>
          </div>
          <div class="qmap-grid">
            ${qz.questions.map((item, i) => {
              let c = '';
              if (i === qz.index) c = 'current';
              else if (qz.flagged[item.id]) c = 'flagged';
              else if (qz.answers[item.id]) c = 'answered';
              return `<button class="qmap-cell ${c}" data-i="${i}">${i + 1}</button>`;
            }).join('')}
          </div>
          <div style="margin-top:18px;">
            <button class="btn btn-green btn-block" id="map-finish">🏁 Selesai &amp; Kumpulkan Jawaban</button>
          </div>
        </div>
      </div>
    `;
    const close = () => { modalRoot.innerHTML = ''; };
    document.getElementById('close-map').onclick = close;
    document.getElementById('map-backdrop').onclick = (e) => { if (e.target.id === 'map-backdrop') close(); };
    modalRoot.querySelectorAll('.qmap-cell').forEach(btn => {
      btn.onclick = () => {
        qz.index = Number(btn.dataset.i);
        close();
        renderQuizQuestion();
        window.scrollTo(0, 0);
      };
    });
    document.getElementById('map-finish').onclick = () => {
      close();
      const unanswered = total - Object.keys(qz.answers).length;
      if (unanswered > 0 && !confirm(`Masih ada ${unanswered} soal belum dijawab. Tetap kumpulkan?`)) return;
      submitQuiz();
    };
  }

  async function submitQuiz() {
    const qz = state.quiz;
    if (!qz || qz.submitting) return;
    qz.submitting = true;
    stopTimer();
    const duration = Math.floor((Date.now() - qz.startedAt) / 1000);
    const childName = (state.activeChild ? state.activeChild.name : qz.exam.child_name) || 'Anak';
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Menghitung nilai ${esc(childName)}...</p></div></div>`;

    try {
      const res = await apiPost('submit', {
        exam_id: qz.exam.id,
        child_id: state.activeChild ? state.activeChild.id : qz.exam.child_id,
        child_slug: state.activeChild ? state.activeChild.slug : qz.exam.child_slug,
        mode: qz.mode,
        difficulty_filter: qz.difficultyFilter || 'all',
        duration_seconds: duration,
        answers: qz.answers,
      });
      playTone('finish');
      if (res.score >= 70) launchConfetti();
      renderResult(qz.exam, res);
      state.quiz = null;
    } catch (e) {
      qz.submitting = false;
      renderError(e.message);
    }
  }

  // ---------- 6. RESULT & ACCUMULATION SCREEN ----------
  function renderResult(exam, res) {
    let filterWrongOnly = false;
    const scoreCls = res.score >= 80 ? '' : (res.score >= 60 ? 'mid' : 'low');
    const praise = res.score >= 90
      ? `Luar Biasa, ${exam.child_name}! Kamu keren banget! 🌟`
      : res.score >= 70
        ? `Bagus sekali, ${exam.child_name}! Terus semangat ya! 💪`
        : `Semangat terus, ${exam.child_name}! Yuk cek pembahasannya biar makin jago! 🚀`;

    const draw = () => {
      const items = filterWrongOnly ? res.review.filter(r => !r.is_correct) : res.review;
      const exAcc = res.exam_accumulation || {};
      const chAcc = res.child_accumulation || {};

      appEl.innerHTML = `
        ${renderTopbar(true)}
        <main class="container">
          <div class="result-hero">
            <div class="stars-row">${renderStars(res.stars)}</div>
            <h2 style="margin:0 0 6px;font-size:24px;font-weight:900;">${esc(praise)}</h2>
            <p style="margin:0;color:var(--text-muted);font-weight:800;">
              ${esc(exam.subject)} — ${esc(exam.title)}
              ${res.difficulty_filter && res.difficulty_filter !== 'all' ? ` • Level: ${diffLabel(res.difficulty_filter)}` : ''}
            </p>
            <div class="big-score ${scoreCls}">${res.score}</div>
            <div style="font-size:15px;font-weight:800;color:var(--text-muted);">dari nilai maksimal 100</div>

            <div class="result-grid">
              <div class="res-tile">
                <div class="num" style="color:var(--duo-green-dark)">✅ ${res.correct_count}</div>
                <div class="cap">Benar</div>
              </div>
              <div class="res-tile">
                <div class="num" style="color:var(--duo-red-dark)">❌ ${res.wrong_count}</div>
                <div class="cap">Salah</div>
              </div>
              <div class="res-tile">
                <div class="num" style="color:var(--duo-blue-dark)">📝 ${res.total_questions}</div>
                <div class="cap">Total Soal</div>
              </div>
              <div class="res-tile">
                <div class="num" style="color:var(--duo-amber-dark)">⏱️ ${formatDuration(res.duration_seconds)}</div>
                <div class="cap">Waktu</div>
              </div>
            </div>

            <div class="acc-banner">
              <h4>📊 Akumulasi Belajar ${esc(exam.child_name)}</h4>
              <div class="acc-metrics">
                <span>🔁 Paket soal ini: ${exAcc.exam_attempts || 1}x (Tertinggi: ${exAcc.exam_best_score || res.score})</span>
                <span>📚 Total latihan: ${chAcc.total_attempts || 1}x</span>
                <span>⭐ Total bintang: ${chAcc.total_stars || res.stars}</span>
                <span>🎯 Akurasi total: ${chAcc.total_correct || res.correct_count}/${chAcc.total_questions_answered || res.total_questions} soal</span>
              </div>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;">
              <button class="btn btn-green" onclick="window.__cbt.go('#/exam/${exam.id}')">🔁 Latihan Lagi</button>
              <button class="btn btn-blue" onclick="window.__cbt.go('#/grade/${exam.grade_id}')">📚 Pilih Mapel Lain</button>
              <button class="btn btn-ghost" onclick="window.__cbt.go('#/')">🏠 Beranda</button>
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
            <h3 class="section-title" style="margin:0;">📖 Pembahasan Soal</h3>
            <div style="display:flex;gap:8px;">
              <button class="filter-pill ${!filterWrongOnly ? 'active' : ''}" id="rev-all">Semua (${res.review.length})</button>
              <button class="filter-pill ${filterWrongOnly ? 'active' : ''}" id="rev-wrong">Salah Saja (${res.wrong_count})</button>
            </div>
          </div>

          ${items.length ? items.map(r => {
            const optText = (k) => {
              const found = (r.options || []).find(o => o.key === k);
              return found ? `${k}. ${found.text || '(Gambar)'}` : (k || 'Tidak dijawab');
            };
            return `
              <div class="review-card ${r.is_correct ? '' : 'is-wrong'}">
                <div class="review-q" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span>${r.is_correct ? '✅' : '❌'} ${r.number}. ${formatRichText(r.question_text)}</span>
                  ${renderDiffBadge(r.difficulty)}
                </div>
                ${r.question_visual ? `<div class="question-visual-box" style="padding:10px;margin-bottom:10px;">${renderVisual(r.question_visual)}</div>` : ''}
                <div class="review-ans-row">
                  <span style="color:${r.is_correct ? 'var(--duo-green-dark)' : 'var(--duo-red-dark)'}">
                    Jawaban ${esc(exam.child_name)}: ${formatRichText(optText(r.user_key))}
                  </span>
                  ${!r.is_correct ? `<span style="color:var(--duo-green-dark)">Kunci Benar: ${formatRichText(optText(r.correct_key))}</span>` : ''}
                </div>
                ${r.explanation ? `<div class="review-exp">💡 ${formatRichText(r.explanation)}</div>` : ''}
              </div>
            `;
          }).join('') : '<div class="empty-box">🎉 Sempurna! Tidak ada jawaban yang salah!</div>'}
        </main>
      `;

      document.getElementById('rev-all').onclick = () => { filterWrongOnly = false; draw(); };
      document.getElementById('rev-wrong').onclick = () => { filterWrongOnly = true; draw(); };
    };

    draw();
  }

  // ---------- 7. PARENT MODE (PIN-Protected) ----------
  function openParentModal(onSuccess = null) {
    if (state.parentToken) {
      if (typeof onSuccess === 'function') {
        onSuccess();
      } else {
        navigate('#/parent');
      }
      return;
    }
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="pin-backdrop">
        <div class="modal-box" style="max-width:400px;">
          <div class="modal-header">
            <h3>🔐 Mode Orang Tua</h3>
            <button class="icon-btn" id="close-pin">✕</button>
          </div>
          <p style="font-size:16px;font-weight:700;color:var(--text-muted);margin:0 0 14px;">
            Masukkan PIN Orang Tua untuk melihat rekap nilai semua anak &amp; mengelola paket soal.
          </p>
          <div class="form-group">
            <label>PIN (4 digit)</label>
            <input type="password" inputmode="numeric" maxlength="8" id="parent-pin-input" class="input" placeholder="••••" autofocus>
          </div>
          <div id="pin-err" style="color:var(--duo-red-dark);font-weight:800;font-size:15px;margin-bottom:10px;"></div>
          <button class="btn btn-green btn-block" id="btn-pin-submit">Masuk Mode Orang Tua</button>
        </div>
      </div>
    `;
    const close = () => { modalRoot.innerHTML = ''; };
    document.getElementById('close-pin').onclick = close;
    document.getElementById('pin-backdrop').onclick = (e) => { if (e.target.id === 'pin-backdrop') close(); };
    const submitPin = async () => {
      const pin = document.getElementById('parent-pin-input').value.trim();
      try {
        const res = await apiPost('parent_login', { pin });
        state.parentToken = res.token;
        sessionStorage.setItem('cbt3r_parent_token', res.token);
        close();
        if (typeof onSuccess === 'function') {
          onSuccess();
        } else {
          navigate('#/parent');
        }
      } catch (e) {
        document.getElementById('pin-err').textContent = e.message;
      }
    };
    document.getElementById('btn-pin-submit').onclick = submitPin;
    document.getElementById('parent-pin-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitPin(); });
  }

  async function renderParentDashboard() {
    if (!state.parentToken) {
      openParentModal();
      return renderHome();
    }
    appEl.innerHTML = `${renderTopbar(true, true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat Panel Orang Tua...</p></div></div>`;
    try {
      const data = await apiGet('parent_overview', {}, true);
      const summary = await apiGet('parent_dashboard_summary', {}, true);
      const { children, grades, exams, attempts } = data;
      const logs = data.logs || [];
      state.soundAllowed = !!data.sound_enabled;

      appEl.innerHTML = `
        ${renderTopbar(true, true)}
        <main class="container parent-panel">
          <div class="parent-intro">
            <div>
              <p class="parent-eyebrow">Panel orang tua</p>
              <h1>Perkembangan belajar</h1>
              <p class="parent-subtitle">Ringkasan anak, hasil latihan, dan paket soal.</p>
            </div>
            <div class="parent-intro-actions">
              <button class="btn btn-blue btn-sm" id="btn-parent-add-child-top">＋ Anak</button>
              <button class="btn btn-green btn-sm parent-add" data-ptab="create">＋ Paket Soal</button>
              <details class="parent-tools">
                <summary aria-label="Menu lainnya">☰</summary>
                <div class="parent-tools-list">
                  <button data-ptab="logs">📋 Log aktivitas</button>
                  <button data-ptab="guide">📖 Panduan</button>
                  <button data-ptab="settings">⚙️ Pengaturan &amp; PIN</button>
                  <button id="btn-parent-logout">🔒 Keluar dari mode orang tua</button>
                </div>
              </details>
            </div>
          </div>

          <div class="parent-workspace">
            <nav class="parent-main-tabs" aria-label="Bagian panel orang tua">
              <button class="parent-main-tab ${state.parentTab === 'overview' ? 'active' : ''}" data-ptab="overview">▦ Ringkasan</button>
              <button class="parent-main-tab ${state.parentTab === 'children' ? 'active' : ''}" data-ptab="children">👦 Anak <span>${children.length}</span></button>
              <button class="parent-main-tab ${state.parentTab === 'attempts' ? 'active' : ''}" data-ptab="attempts">📊 Hasil <span>${summary.totals.attempts}</span></button>
              <button class="parent-main-tab ${state.parentTab === 'exams' ? 'active' : ''}" data-ptab="exams">📚 Paket <span>${exams.length}</span></button>
              <button class="parent-main-tab ${state.parentTab === 'live' ? 'active' : ''}" data-ptab="live">🔴 Live</button>
            </nav>
            <section class="parent-content" aria-label="Isi panel orang tua">

          ${['attempts', 'logs', 'exams', 'children'].includes(state.parentTab) ? `
            <div class="search-bar">
              <span class="search-icon">🔍</span>
              <input type="search" id="parent-search-input" placeholder="${state.parentTab === 'children' ? 'Cari nama anak, sekolah, atau jenjang' : (state.parentTab === 'logs' ? 'Cari anak, aktivitas, atau IP' : 'Cari anak, mapel, atau judul latihan')}" value="${esc(state.parentSearch)}" autocomplete="off" aria-label="Cari data panel orang tua">
              <button type="button" class="search-clear" id="parent-search-clear" style="display:${state.parentSearch ? 'inline-flex' : 'none'};" title="Hapus pencarian">✕</button>
            </div>
          ` : ''}

              <div id="parent-tab-body"></div>
            </section>
          </div>
          ${renderBuildMetaFooter()}
        </main>
      `;

      document.getElementById('btn-parent-logout').onclick = () => {
        state.parentToken = '';
        sessionStorage.removeItem('cbt3r_parent_token');
        navigate('#/');
      };

      const topAddChild = document.getElementById('btn-parent-add-child-top');
      if (topAddChild) {
        topAddChild.onclick = () => openChildModal(null, grades);
      }

      appEl.querySelectorAll('[data-ptab]').forEach(btn => {
        btn.onclick = () => {
          stopTimer();
          if (state.parentTab !== btn.dataset.ptab) state.parentSearch = '';
          state.parentTab = btn.dataset.ptab;
          renderParentDashboard();
        };
      });

      const body = document.getElementById('parent-tab-body');

      if (state.parentTab === 'overview') {
        const totals = summary.totals || {};
        const childStats = summary.children || {};
        const reviewItems = summary.review_items || [];
        const recentItems = summary.recent_attempts || [];
        body.innerHTML = `
          <div class="parent-section-head">
            <div><h2>Ringkasan belajar</h2><p>Mulai dari hasil terbaru, lalu buka detail anak atau jawaban yang perlu ditinjau.</p></div>
            <button class="btn btn-blue btn-sm" id="parent-summary-refresh">↻ Perbarui</button>
          </div>
          <div class="parent-metric-grid">
            <div class="parent-metric"><span>Anak</span><strong>${totals.children || 0}</strong><small>profil belajar</small></div>
            <div class="parent-metric"><span>Paket soal</span><strong>${totals.published_packages || 0}</strong><small>paket terbit</small></div>
            <div class="parent-metric"><span>Latihan selesai</span><strong>${totals.attempts || 0}</strong><small>semua percobaan</small></div>
            <div class="parent-metric"><span>Belum selesai</span><strong>${totals.drafts || 0}</strong><small>latihan tersimpan</small></div>
          </div>

          <div class="parent-dashboard-grid">
            <section class="parent-dashboard-section parent-dashboard-children">
              <div class="parent-section-head"><div><h2>Per anak</h2><p>Nilai terakhir dan progres paket ditampilkan terpisah.</p></div></div>
              <div class="parent-summary-children">
                ${children.map(c => {
                  const s = childStats[c.id] || {};
                  return `
                    <div class="parent-summary-child">
                      <div class="parent-summary-child-head">
                        <span class="parent-summary-avatar">${esc(c.avatar_emoji)}</span>
                        <div><strong>${esc(c.name)}</strong><small>${esc(c.grade_name || c.active_grade_label || 'Kelas belum diisi')}</small></div>
                        <span class="parent-summary-score">${s.last_score === null || s.last_score === undefined ? '—' : Number(s.last_score)}</span>
                      </div>
                      <div class="parent-summary-facts">
                        <span>📚 ${Number(s.completed_packages || 0)} / ${Number(c.exam_count || 0)} paket pernah dikerjakan</span>
                        <span>📝 ${Number(s.attempts_count || 0)} percobaan</span>
                        ${Number(s.draft_count || 0) ? `<span>⏸️ ${Number(s.draft_count)} belum selesai</span>` : ''}
                        ${Number(s.review_packages || 0) ? `<span class="parent-review-count">🔎 ${Number(s.review_packages)} paket bernilai terakhir di bawah 80</span>` : ''}
                      </div>
                      <button class="btn btn-blue btn-sm" data-summary-child="${c.id}">Lihat hasil ${esc(c.name)}</button>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>

            <div class="parent-dashboard-side">
              <section class="parent-dashboard-section">
                <div class="parent-section-head"><div><h2>Perlu ditinjau</h2><p>Nilai percobaan terakhir di bawah 80 pada paket ini.</p></div></div>
                ${reviewItems.length ? reviewItems.map(a => `
                  <div class="parent-summary-item">
                    <div><strong>${esc(a.avatar_emoji)} ${esc(a.child_name)}</strong><small>${esc(a.subject)} · ${esc(a.exam_title)}</small></div>
                    <span class="parent-summary-score is-review">${Number(a.score)}</span>
                    <button class="btn btn-ghost btn-sm" data-summary-attempt="${a.id}">Lihat jawaban</button>
                  </div>
                `).join('') : '<div class="parent-summary-empty">Belum ada paket dengan nilai terakhir di bawah 80.</div>'}
              </section>
              <section class="parent-dashboard-section">
                <div class="parent-section-head"><div><h2>Aktivitas terbaru</h2><p>Percobaan yang baru selesai.</p></div></div>
                ${recentItems.length ? recentItems.map(a => `
                  <div class="parent-summary-item">
                    <div><strong>${esc(a.avatar_emoji)} ${esc(a.child_name)} · ${Number(a.score)}</strong><small>${esc(a.subject)} · ${esc(a.exam_title)} · ${esc(String(a.finished_at).slice(0, 16))}</small></div>
                    <button class="btn btn-ghost btn-sm" data-summary-attempt="${a.id}">Detail</button>
                  </div>
                `).join('') : '<div class="parent-summary-empty">Belum ada latihan yang selesai.</div>'}
              </section>
            </div>
          </div>
        `;
        document.getElementById('parent-summary-refresh').onclick = () => renderParentDashboard();
        body.querySelectorAll('[data-summary-child]').forEach(btn => {
          btn.onclick = () => {
            state.parentChildFilter = btn.dataset.summaryChild;
            state.parentSearch = '';
            state.parentTab = 'attempts';
            renderParentDashboard();
          };
        });
        body.querySelectorAll('[data-summary-attempt]').forEach(btn => {
          btn.onclick = () => openAttemptSnapshotModal(Number(btn.dataset.summaryAttempt));
        });
      }

      if (state.parentTab === 'live') {
        const renderSessionCard = (s) => {
          const pct = s.total_questions ? Math.round((s.answered_count / s.total_questions) * 100) : 0;
          const liveScore = s.total_questions ? Math.round((s.correct_live / s.total_questions) * 100) : 0;
          const agoTxt = s.seconds_ago < 60 ? `${s.seconds_ago}d lalu`
            : (s.seconds_ago < 3600 ? `${Math.floor(s.seconds_ago / 60)}m lalu` : `${Math.floor(s.seconds_ago / 3600)}j lalu`);
          return `
            <div class="live-card ${s.is_active_now ? 'is-live' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <div style="min-width:0;flex:1;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                    <span style="font-size:19px;font-weight:900;">${esc(s.avatar_emoji)} ${esc(s.child_name)} (${esc(s.grade_name)})</span>
                    <span class="live-pill ${s.is_active_now ? '' : 'paused'}">
                      ${s.is_active_now ? '<span class="live-dot"></span> LIVE' : '⏸️ Dijeda'}
                    </span>
                  </div>
                  <div style="font-size:14.5px;font-weight:800;">
                    <span class="subject-badge" style="margin:0 6px 0 0;">${esc(s.subject)}</span>${esc(s.exam_title)}
                  </div>
                </div>
                <div style="text-align:right;">
                  <div style="font-size:28px;font-weight:900;line-height:1;color:${liveScore >= 80 ? 'var(--duo-green-dark)' : 'var(--duo-blue-dark)'};">${liveScore}</div>
                  <div style="font-size:11px;font-weight:800;color:var(--text-muted);">SKOR LIVE</div>
                </div>
              </div>

              <div class="progress-track" style="height:12px;margin-bottom:10px;">
                <div class="progress-fill" style="width:${Math.max(4, pct)}%"></div>
              </div>

              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                <div style="display:flex;flex-wrap:wrap;gap:6px 12px;font-size:14px;font-weight:900;">
                  <span>📍 Soal ${s.current_pos}/${s.total_questions}</span>
                  <span style="color:var(--duo-green-dark);">✅ ${s.correct_live}</span>
                  <span style="color:var(--duo-red-dark);">❌ ${s.wrong_live}</span>
                  <span style="color:var(--text-muted);">⏳ ${s.remaining_count}</span>
                  <span style="color:var(--duo-blue-dark);">⏱️ ${formatDuration(s.elapsed_seconds)}</span>
                </div>
                ${!s.is_active_now ? `<button class="btn btn-red btn-sm" data-del-draft="${s.draft_id}">🗑️ Hapus Draft</button>` : ''}
              </div>

              <div class="p-card-meta" style="margin-top:6px;">
                <span>${esc(s.device_info)}</span>
                <span style="font-family:monospace;">IP: ${esc(s.ip_address)}</span>
                <span>Update: ${agoTxt}</span>
              </div>

              <div class="slot-strip">
                ${(s.slots || []).map(sl => `
                  <span class="slot-dot ${sl.status} ${sl.pos === s.current_pos ? 'current' : ''}" title="Soal ${sl.pos}: ${sl.status}">${sl.pos}</span>
                `).join('')}
              </div>
            </div>
          `;
        };

        const renderLiveView = async () => {
          try {
            const liveData = await apiGet('parent_live', {}, true);
            const sessions = liveData.sessions || [];
            if (state.parentTab !== 'live') return;
            state.liveCountdown = 5;
            const activeList = sessions.filter(s => s.is_active_now);
            const pausedList = sessions.filter(s => !s.is_active_now);

            body.innerHTML = `
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
                <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                  <button class="btn ${state.liveAutoPlay ? 'btn-green' : 'btn-ghost'} btn-sm" id="btn-live-toggle">
                    ${state.liveAutoPlay ? '⏸️ Pause Auto (5d)' : '▶️ Play Auto (5d)'}
                  </button>
                  <button class="btn btn-blue btn-sm" id="btn-live-refresh">🔄 Cek Sekarang</button>
                </div>
                <div id="live-status-text" style="font-size:12.5px;font-weight:800;color:var(--text-muted);">
                  ${state.liveAutoPlay ? `🟢 Live • Refresh dlm ${state.liveCountdown}d` : '⏸️ Auto-refresh dijeda'} • ${esc(String(liveData.server_time || '').slice(11))}
                </div>
              </div>

              <h3 class="section-title" style="font-size:17px;">🟢 Sedang Aktif Sekarang (${activeList.length})</h3>
              ${activeList.length ? activeList.map(renderSessionCard).join('') : '<div class="empty-box" style="margin-bottom:16px;padding:20px;">😴 Saat ini belum ada anak yang sedang membuka/mengerjakan soal.</div>'}

              ${pausedList.length ? `
                <h3 class="section-title" style="font-size:17px;margin-top:16px;">⏸️ Latihan Dijeda / Belum Dilanjutkan (${pausedList.length})</h3>
                ${pausedList.map(renderSessionCard).join('')}
              ` : ''}
            `;
            const rf = document.getElementById('btn-live-refresh');
            if (rf) rf.onclick = renderLiveView;
            const tg = document.getElementById('btn-live-toggle');
            if (tg) {
              tg.onclick = () => {
                state.liveAutoPlay = !state.liveAutoPlay;
                state.liveCountdown = 5;
                renderLiveView();
              };
            }
            body.querySelectorAll('[data-del-draft]').forEach(b => {
              b.onclick = async () => {
                if (!confirm('Hapus draft latihan yang dijeda ini?')) return;
                await apiPost('parent_delete', { type: 'draft', id: Number(b.dataset.delDraft) }, true);
                renderLiveView();
              };
            });
          } catch (err) {
            body.innerHTML = `<div class="empty-box">Gagal memuat Live Monitor: ${esc(err.message)}</div>`;
          }
        };
        if (state.livePollInterval) {
          clearInterval(state.livePollInterval);
          state.livePollInterval = null;
        }
        body.innerHTML = '<div class="loading-screen"><div class="spinner"></div><p>Memuat Live Monitor...</p></div>';
        renderLiveView();
        state.livePollInterval = setInterval(() => {
          if (state.parentTab !== 'live') return;
          if (!state.liveAutoPlay) return;
          state.liveCountdown--;
          const stEl = document.getElementById('live-status-text');
          if (state.liveCountdown <= 0) {
            state.liveCountdown = 5;
            renderLiveView();
          } else if (stEl) {
            stEl.textContent = `🟢 Live • Refresh dlm ${state.liveCountdown}d`;
          }
        }, 1000);
      }

      let parentResultRows = [];
      let parentResultTotal = 0;
      let parentResultMore = false;
      let parentResultRequest = 0;
      let parentSearchTimer = null;
      const drawParentResults = () => {
        body.innerHTML = `
          <div class="filter-tabs parent-child-tabs">
            <button class="filter-pill ${state.parentChildFilter === 'ALL' ? 'active' : ''}" data-pchild="ALL">Semua (${summary.totals.attempts})</button>
            ${children.map(c => `
              <button class="filter-pill ${String(state.parentChildFilter) === String(c.id) ? 'active' : ''}" data-pchild="${c.id}">
                ${esc(c.avatar_emoji)} ${esc(c.name)}
              </button>
            `).join('')}
          </div>
          <div class="parent-results-head"><h2>Hasil &amp; jawaban</h2><span>${parentResultRows.length} dari ${parentResultTotal} hasil</span></div>
          ${parentResultRows.length ? `<div class="p-list">
            ${parentResultRows.map(a => `
              <div class="p-card parent-attempt-card">
                <div class="p-card-head">
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                      <strong>${esc(a.avatar_emoji)} ${esc(a.child_name)}</strong>
                      <span class="subject-badge" style="margin:0;">${esc(a.subject)}</span>
                    </div>
                    <div class="p-card-title">${esc(a.exam_title)}</div>
                  </div>
                  <span class="score-pill ${a.score >= 80 ? 'high' : ''}">⭐ ${a.score}</span>
                </div>
                <div class="p-card-meta">
                  <span style="color:var(--duo-green-dark)">✅ ${a.correct_count} benar</span>
                  <span style="color:var(--duo-red-dark)">❌ ${a.wrong_count} salah</span>
                  <span>⏱️ ${formatDuration(a.duration_seconds)}</span>
                  <span>📅 ${esc(String(a.finished_at).slice(0, 16))}</span>
                </div>
                <div class="p-card-actions">
                  <button class="btn btn-blue btn-sm" data-view-attempt="${a.id}">Lihat jawaban &amp; detail</button>
                  <details class="parent-card-more">
                    <summary aria-label="Opsi nilai ${esc(a.child_name)} ${esc(a.subject)}">⋮</summary>
                    <div><button class="btn btn-red btn-sm" data-del-attempt="${a.id}">🗑️ Hapus riwayat</button></div>
                  </details>
                </div>
              </div>
            `).join('')}
          </div>` : `<div class="empty-box">${state.parentSearch || state.parentChildFilter !== 'ALL' ? 'Tidak ada hasil yang cocok dengan filter.' : 'Belum ada riwayat pengerjaan anak.'}</div>`}
          ${parentResultMore ? '<button type="button" class="btn btn-ghost btn-block parent-results-more" id="parent-results-more">Muat hasil berikutnya</button>' : ''}
        `;
        body.querySelectorAll('[data-pchild]').forEach(btn => {
          btn.onclick = () => { state.parentChildFilter = btn.dataset.pchild; loadParentResults(true); };
        });
        body.querySelectorAll('[data-view-attempt]').forEach(btn => {
          btn.onclick = () => openAttemptSnapshotModal(Number(btn.dataset.viewAttempt));
        });
        body.querySelectorAll('[data-del-attempt]').forEach(btn => {
          btn.onclick = async () => {
            if (!confirm('Hapus riwayat percobaan ini?')) return;
            await apiPost('parent_delete', { type: 'attempt', id: Number(btn.dataset.delAttempt) }, true);
            renderParentDashboard();
          };
        });
        document.getElementById('parent-results-more')?.addEventListener('click', async (event) => {
          const btn = event.currentTarget;
          btn.disabled = true;
          btn.textContent = 'Memuat...';
          try { await loadParentResults(false); }
          catch (e) { btn.disabled = false; btn.textContent = 'Coba lagi'; alert(e.message); }
        });
      };
      const loadParentResults = async (reset) => {
        const request = ++parentResultRequest;
        if (reset) {
          parentResultRows = [];
          body.innerHTML = '<div class="loading-screen"><div class="spinner"></div><p>Memuat hasil...</p></div>';
        }
        const beforeId = reset || !parentResultRows.length ? 0 : Number(parentResultRows[parentResultRows.length - 1].id);
        const page = await apiGet('parent_attempts', {
          child_id: state.parentChildFilter === 'ALL' ? 0 : Number(state.parentChildFilter),
          q: state.parentSearch.trim(), before_id: beforeId,
        }, true);
        if (request !== parentResultRequest || !body.isConnected || state.parentTab !== 'attempts') return;
        if (reset) parentResultTotal = Number(page.total) || 0;
        parentResultRows = parentResultRows.concat(page.attempts || []);
        parentResultMore = !!page.has_more;
        drawParentResults();
      };

      const renderSearchableParentTab = () => {
        const pq = (state.parentSearch || '').trim().toLowerCase();

        if (state.parentTab === 'attempts') {
          loadParentResults(true).catch(e => { body.textContent = e.message; });
          return;
        }

      if (state.parentTab === 'logs') {
        const evMeta = {
          open_child: '👤 Buka Profil',
          start_exam: '▶️ Mulai Latihan',
          resume_exam: '⏯️ Lanjut Latihan',
          finish_exam: '🏁 Selesai Latihan',
          parent_login: '🔓 Login Orang Tua',
          parent_login_fail: '🚫 Gagal Login PIN',
          parent_view_questions: '👁️ Lihat Soal',
          parent_add_question: '➕ Tambah Soal',
          parent_edit_question: '✏️ Edit Soal',
          parent_delete_question: '🗑️ Hapus Soal',
          parent_create_exam: '📦 Buat Paket Soal',
            parent_upload_image: '🖼️ Upload Gambar',
          parent_create_grade: '🏫 Tambah Kelas',
          parent_delete: '🗑️ Hapus Data',
          parent_reset: '🔄 Reset Skor',
          parent_setting: '🔊 Ubah Suara',
          parent_change_pin: '🔑 Ganti PIN',
          parent_change_reg_pin: '🔑 Ganti PIN Daftar',
          parent_competency_tag: '🏷️ Kelola Tag',
          public_register_child: '📝 Daftar Nama Umum',
          public_register_fail: '🚫 Gagal PIN Daftar',
        };
        let filteredLogs = state.parentChildFilter === 'ALL'
          ? logs
          : logs.filter(l => {
              const target = children.find(c => String(c.id) === String(state.parentChildFilter));
              return target && l.child_name === target.name;
            });
        if (pq) {
          filteredLogs = filteredLogs.filter(l =>
            `${l.child_name} ${l.event_type} ${l.subject} ${l.exam_title} ${l.detail} ${l.ip_address} ${l.device_info}`.toLowerCase().includes(pq)
          );
        }

        body.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
            <div class="filter-tabs" style="margin:0;">
              <button class="filter-pill ${state.parentChildFilter === 'ALL' ? 'active' : ''}" data-pchild="ALL">Semua (${logs.length})</button>
              ${children.map(c => `
                <button class="filter-pill ${String(state.parentChildFilter) === String(c.id) ? 'active' : ''}" data-pchild="${c.id}">
                  ${esc(c.avatar_emoji)} ${esc(c.name)}
                </button>
              `).join('')}
            </div>
            <button class="btn btn-blue btn-sm" id="btn-refresh-logs">🔄 Refresh</button>
          </div>
          ${filteredLogs.length ? `
            <div class="p-list">
              ${filteredLogs.map(l => `
                <div class="p-card">
                  <div class="p-card-head">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <strong>${esc(l.child_name || 'Orang Tua')}</strong>
                      <span class="subject-badge" style="margin:0;">${evMeta[l.event_type] || esc(l.event_type)}</span>
                    </div>
                    <span style="font-size:12px;font-weight:800;color:var(--text-muted);">${esc(String(l.created_at).slice(0, 16))}</span>
                  </div>
                  <div class="p-card-title" style="font-size:14px;">
                    ${l.subject ? `${esc(l.subject)} — ` : ''}${esc(l.exam_title || l.detail)}
                  </div>
                  ${l.exam_title && l.detail ? `<div style="font-size:13px;font-weight:700;color:#444;">${esc(l.detail)}</div>` : ''}
                  <div class="p-card-meta">
                    <span>${esc(l.device_info)}</span>
                    <span style="font-family:monospace;">IP: ${esc(l.ip_address)}</span>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<div class="empty-box">Belum ada log aktivitas tercatat.</div>'}
        `;
        body.querySelectorAll('[data-pchild]').forEach(b => {
          b.onclick = () => { state.parentChildFilter = b.dataset.pchild; renderParentDashboard(); };
        });
        document.getElementById('btn-refresh-logs').onclick = () => renderParentDashboard();
      }

      if (state.parentTab === 'exams') {
        const targetChild = state.parentChildFilter === 'ALL'
          ? null
          : children.find(c => String(c.id) === String(state.parentChildFilter));
        let filteredExams = state.parentChildFilter === 'ALL'
          ? exams
          : exams.filter(e =>
              (targetChild && String(e.grade_id) === String(targetChild.grade_id)) ||
              String(e.child_id) === String(state.parentChildFilter)
            );
        if (pq) {
          filteredExams = filteredExams.filter(e =>
            `${e.child_name} ${e.grade_name} ${e.subject} ${e.title} ${e.category} ${e.exam_date}`.toLowerCase().includes(pq)
          );
        }

        body.innerHTML = `
          <div class="filter-tabs">
            <button class="filter-pill ${state.parentChildFilter === 'ALL' ? 'active' : ''}" data-pchild="ALL">Semua (${exams.length})</button>
            ${children.map(c => `
              <button class="filter-pill ${String(state.parentChildFilter) === String(c.id) ? 'active' : ''}" data-pchild="${c.id}">
                ${esc(c.avatar_emoji)} ${esc(c.name)}
              </button>
            `).join('')}
          </div>
          <div class="p-list">
            ${filteredExams.map(e => {
              const hasProgress = (Number(e.attempt_count) > 0 || Number(e.draft_count) > 0);
              return `
              <div class="p-card">
                <div class="p-card-head">
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
                      <strong>${esc(e.child_name)}</strong>
                      <small style="color:var(--text-muted);font-weight:800;">(${esc(e.grade_name)})</small>
                      <span class="subject-badge" style="margin:0;">${esc(e.subject)}</span>
                    </div>
                    <div class="p-card-title">${esc(e.title)}</div>
                  </div>
                  <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
                    ${Number(e.attempt_count) > 0 ? `<span class="score-pill ${e.best_score >= 80 ? 'high' : ''}">⭐ ${e.best_score} (${e.attempt_count}x)</span>` : '<small style="color:var(--text-muted);font-weight:800;">Belum ada nilai</small>'}
                    ${Number(e.draft_count) > 0 ? '<span class="resume-pill">⏸️ Ada draft</span>' : ''}
                  </div>
                </div>
                <div class="p-card-meta">
                  <span>📅 ${formatDateID(e.exam_date)}</span>
                  <span>📝 ${e.question_count} soal</span>
                  <span>🏷️ ${esc(e.category)}</span>
                </div>
                <div class="p-card-actions">
                  <button class="btn btn-blue btn-sm" onclick="window.__cbt.go('#/exam/${e.id}')">▶️ Buka</button>
                  <button class="btn btn-green btn-sm" data-view-questions="${e.id}">📖 Lihat Soal</button>
                  <details class="parent-card-more"><summary aria-label="Aksi paket soal lainnya">⋯</summary><div>
                    <button class="btn btn-amber btn-sm" data-reset-exam="${e.id}" data-reset-label="${esc(e.child_name + ' — ' + e.subject)}" ${hasProgress ? '' : 'disabled'}>🔄 Reset Skor</button>
                    <button class="btn btn-red btn-sm" data-del-exam="${e.id}">🗑️ Hapus Paket Soal</button>
                  </div></details>
                </div>
              </div>
            `;
            }).join('')}
          </div>
        `;
        body.querySelectorAll('[data-pchild]').forEach(b => {
          b.onclick = () => { state.parentChildFilter = b.dataset.pchild; renderParentDashboard(); };
        });
        body.querySelectorAll('[data-reset-exam]').forEach(b => {
          b.onclick = async () => {
            const label = b.dataset.resetLabel || 'mapel ini';
            if (!confirm(`Reset semua skor & progres belum selesai untuk ${label}?\n(Soal-soal tetap aman dan tidak dihapus.)`)) return;
            await apiPost('parent_reset_exam_scores', { exam_id: Number(b.dataset.resetExam) }, true);
            alert(`Skor ${label} berhasil di-reset!`);
            renderParentDashboard();
          };
        });
        body.querySelectorAll('[data-view-questions]').forEach(b => {
          b.onclick = () => openQuestionBankModal(Number(b.dataset.viewQuestions));
        });
        body.querySelectorAll('[data-del-exam]').forEach(b => {
          b.onclick = async () => {
            if (!confirm('Hapus paket soal ini beserta seluruh soal & riwayatnya?')) return;
            await apiPost('parent_delete', { type: 'exam', id: Number(b.dataset.delExam) }, true);
            renderParentDashboard();
          };
        });
      }

      if (state.parentTab === 'children') {
        let filteredChildren = children;
        if (pq) {
          filteredChildren = children.filter(c =>
            `${c.name} ${c.full_name} ${c.school} ${c.active_grade_label} ${c.grade_name}`.toLowerCase().includes(pq)
          );
        }

        body.innerHTML = `
          <div class="parent-child-header">
            <div>
              <h2>Profil Anak &amp; Jenjang Belajar</h2>
              <p>Kelola anak dan hubungkan ke bank soal jenjang yang sudah ada.</p>
            </div>
            <button class="btn btn-green btn-sm" id="btn-parent-add-child">➕ Tambah Anak Baru</button>
          </div>

          ${filteredChildren.length ? `
            <div class="parent-child-grid">
              ${filteredChildren.map(c => `
                <div class="p-card parent-child-card">
                  <div class="parent-child-card-top">
                    <div class="parent-child-avatar" style="background:${esc(c.theme_color)}22; border: 3px solid ${esc(c.theme_color)};">
                      ${esc(c.avatar_emoji)}
                    </div>
                    <div class="parent-child-info">
                      <div class="parent-child-name-row">
                        <span class="parent-child-name">${esc(c.name)}</span>
                        <span class="child-grade-pill" style="background:${esc(c.theme_color)};">${esc(c.grade_name || c.active_grade_label || 'Umum')}</span>
                        ${(c.extra_grade_names || []).map(gn => `<span class="mode-badge" style="background:#EEF8FF;color:#1899D6;padding:2px 7px;border-radius:6px;font-size:11px;font-weight:800;">+${esc(gn)}</span>`).join('')}
                        ${Number(c.is_tk) ? '<span class="mode-badge" style="background:#FFF3BF;color:#8F6B00;padding:2px 7px;border-radius:6px;font-size:11px;font-weight:800;">Mode TK</span>' : ''}
                      </div>
                      <div class="parent-child-fullname">${esc(c.full_name || c.name)}</div>
                      <div class="parent-child-school">🏫 ${esc(c.school || 'Belum diisi')}</div>
                    </div>
                  </div>

                  <div class="child-mini-stats" style="margin: 12px 0 10px;">
                    <span class="stat-chip">📚 <strong>${c.exam_count || 0}</strong> Paket Soal</span>
                    <span class="stat-chip">⭐ <strong>${c.total_stars || 0}</strong> Bintang</span>
                    <span class="stat-chip">✅ <strong>${c.attempts_count || 0}</strong>x Latihan</span>
                    <span class="stat-chip">🎯 Rata-rata <strong>${c.avg_score || 0}</strong></span>
                  </div>

                  <div class="p-card-actions" style="margin-top: 8px;">
                    <button class="btn btn-blue btn-sm" onclick="window.__cbt.pickChild('${esc(c.slug)}')">👀 Buka Profil</button>
                    <button class="btn btn-ghost btn-sm" data-edit-child="${c.id}">✏️ Edit</button>
                    <button class="btn btn-red btn-sm" data-del-child="${c.id}" data-child-name="${esc(c.name)}">🗑️ Hapus</button>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="empty-box">
              ${pq ? 'Tidak ada anak yang cocok dengan pencarian.' : 'Belum ada data anak. Klik tombol "➕ Tambah Anak Baru" di atas!'}
            </div>
          `}
        `;

        const btnAdd = document.getElementById('btn-parent-add-child');
        if (btnAdd) btnAdd.onclick = () => openChildModal(null, grades);
        body.querySelectorAll('[data-edit-child]').forEach(btn => {
          btn.onclick = () => {
            const cid = Number(btn.dataset.editChild);
            const targetChild = children.find(c => Number(c.id) === cid);
            if (targetChild) openChildModal(targetChild, grades);
          };
        });
        body.querySelectorAll('[data-del-child]').forEach(btn => {
          btn.onclick = async () => {
            const cid = Number(btn.dataset.delChild);
            const cname = btn.dataset.childName || 'anak ini';
            if (!confirm(`Hapus profil "${cname}"?\n(Perhatian: Seluruh riwayat nilai dan draft latihan anak ini akan ikut terhapus. Paket soal jenjang tetap aman.)`)) return;
            try {
              await apiPost('parent_delete_child', { id: cid }, true);
              alert(`Profil anak "${cname}" berhasil dihapus.`);
              renderParentDashboard();
            } catch (err) {
              alert('Gagal menghapus anak: ' + err.message);
            }
          };
        });
      }
      }; // end renderSearchableParentTab

      if (['attempts', 'logs', 'exams', 'children'].includes(state.parentTab)) {
        renderSearchableParentTab();
        const pInput = document.getElementById('parent-search-input');
        const pClear = document.getElementById('parent-search-clear');
        if (pInput) {
          pInput.addEventListener('input', () => {
            state.parentSearch = pInput.value;
            if (pClear) pClear.style.display = pInput.value ? 'inline-flex' : 'none';
            if (state.parentTab === 'attempts') {
              parentResultRequest++;
              clearTimeout(parentSearchTimer);
              parentSearchTimer = setTimeout(() => loadParentResults(true).catch(e => { body.textContent = e.message; }), 250);
            } else {
              renderSearchableParentTab();
            }
          });
        }
        if (pClear) {
          pClear.addEventListener('click', () => {
            state.parentSearch = '';
            if (pInput) { pInput.value = ''; pInput.focus(); }
            pClear.style.display = 'none';
            if (state.parentTab === 'attempts') {
              clearTimeout(parentSearchTimer);
              loadParentResults(true).catch(e => { body.textContent = e.message; });
            } else {
              renderSearchableParentTab();
            }
          });
        }
      }

      if (state.parentTab === 'create') {
        const copyTextSafe = async (txt, btn, okLabel) => {
          const orig = btn.innerHTML;
          try {
            if (navigator.clipboard && window.isSecureContext) {
              await navigator.clipboard.writeText(txt);
            } else {
              const ta = document.createElement('textarea');
              ta.value = txt;
              ta.style.position = 'fixed';
              ta.style.opacity = '0';
              document.body.appendChild(ta);
              ta.select();
              document.execCommand('copy');
              ta.remove();
            }
            btn.innerHTML = okLabel || '✅ Tersalin!';
            setTimeout(() => { btn.innerHTML = orig; }, 2200);
          } catch (_) {
            alert('Gagal copy otomatis. Silakan buka "Lihat isi prompt" lalu copy manual ya.');
          }
        };

        const parseKeyList = (rawKeys, total) => {
          const s = String(rawKeys || '').trim();
          if (!s) return [];
          const allMatch = s.match(/^([a-e])\s*semua$/i);
          if (allMatch) {
            return Array.from({ length: Math.max(total, 1) }, () => allMatch[1].toUpperCase());
          }
          const tokens = [];
          const lines = s.split(/[\r\n,;]+/);
          for (const ln of lines) {
            const cleaned = ln.trim();
            if (!cleaned) continue;
            const numbered = cleaned.match(/^\s*(?:no\.?\s*)?\d+\s*[.):\-]\s*([a-e])\b/i);
            if (numbered) {
              tokens.push(numbered[1].toUpperCase());
              continue;
            }
            const parts = cleaned.split(/\s+/);
            for (const p of parts) {
              const m = p.match(/^(?:\d+[.):\-])?([a-e])[.)]?$/i);
              if (m) tokens.push(m[1].toUpperCase());
            }
          }
          return tokens;
        };

        const parseSmartQuestions = (rawText, rawKeys) => {
          const text = String(rawText || '').trim();
          if (!text) return { questions: [], errors: ['Belum ada teks soal yang dimasukkan.'] };

          const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
          const maybeJson = fenceMatch ? fenceMatch[1].trim() : text;
          if (maybeJson.startsWith('[') && maybeJson.endsWith(']')) {
            try {
              const arr = JSON.parse(maybeJson);
              if (Array.isArray(arr)) {
                const norm = arr.map((q, idx) => ({
                  number: Number(q.number || idx + 1),
                  question_text: String(q.question_text || q.question || '').trim(),
                  question_visual: String(q.question_visual || q.visual || '').trim(),
                  options: Array.isArray(q.options) ? q.options.map((o, oi) => ({
                    key: String(o.key || String.fromCharCode(65 + oi)).toUpperCase(),
                    text: String(o.text || '').trim(),
                    visual: String(o.visual || '').trim(),
                  })).filter(o => o.text || o.visual) : [],
                  correct_key: String(q.correct_key || q.answer || '').trim().toUpperCase(),
                  explanation: String(q.explanation || '').trim(),
                }));
                const errs = [];
                norm.forEach((q, i) => {
                  if (!q.question_text) errs.push(`Soal #${i + 1}: teks pertanyaan kosong.`);
                  if (q.options.length < 2) errs.push(`Soal #${i + 1}: minimal 2 pilihan jawaban.`);
                  if (!q.correct_key || !q.options.some(o => o.key === q.correct_key)) errs.push(`Soal #${i + 1}: kunci jawaban "${q.correct_key || '-'}" tidak cocok dengan opsi.`);
                });
                return { questions: norm, errors: errs, mode: 'json' };
              }
            } catch (_) { /* fallback to smart text parser */ }
          }

          const lines = text.replace(/\r\n/g, '\n').split('\n');
          const questions = [];
          let cur = null;

          const pushCur = () => {
            if (!cur) return;
            cur.question_text = cur.question_text.trim();
            const seen = new Set();
            cur.options = cur.options.map((o, idx) => {
              let k = o.key;
              if (seen.has(k)) k = String.fromCharCode(65 + idx);
              seen.add(k);
              return { key: k, text: o.text.trim() };
            });
            if (cur.question_text || cur.options.length) questions.push(cur);
            cur = null;
          };

          for (const rawLine of lines) {
            const line = rawLine
              .replace(/^\s*[-*•]\s+/, '')
              .replace(/\*\*/g, '')
              .replace(/__/g, '')
              .trim();
            if (!line) continue;

            const keyLine = line.match(/^(?:kunci(?:\s+jawaban)?|jawaban(?:\s+benar)?)\s*[:=\-]\s*([a-e])\b(?:\s*[|•\-–]?\s*(?:penjelasan|pembahasan)\s*[:=\-]\s*(.*))?$/i);
            if (keyLine && cur) {
              cur.correct_key = keyLine[1].toUpperCase();
              if (keyLine[2] && keyLine[2].trim()) cur.explanation = keyLine[2].trim();
              continue;
            }

            const expLine = line.match(/^(?:penjelasan|pembahasan|keterangan)\s*[:=\-]\s*(.+)$/i);
            if (expLine && cur) {
              cur.explanation = expLine[1].trim();
              continue;
            }

            const qMatch = line.match(/^(?:soal\s*)?(\d+)\s*[.):]\s*(.+)$/i);
            if (qMatch) {
              pushCur();
              cur = {
                number: questions.length + 1,
                question_text: qMatch[2].trim(),
                options: [],
                correct_key: '',
                explanation: '',
              };
              continue;
            }

            const optMatch = line.match(/^([a-e])\s*[.):\-]\s*(.+)$/i);
            if (optMatch && cur) {
              cur.options.push({
                key: optMatch[1].toUpperCase(),
                text: optMatch[2].trim(),
              });
              continue;
            }

            if (cur) {
              if (cur.options.length === 0) {
                cur.question_text += (cur.question_text ? '\n' : '') + line;
              } else if (!cur.correct_key) {
                cur.options[cur.options.length - 1].text += ' ' + line;
              } else if (cur.explanation) {
                cur.explanation += ' ' + line;
              }
            }
          }
          pushCur();

          const extKeys = parseKeyList(rawKeys, questions.length);
          questions.forEach((q, idx) => {
            if (!q.correct_key && extKeys[idx]) {
              q.correct_key = extKeys[idx];
            }
          });

          const errors = [];
          if (!questions.length) {
            errors.push('Tidak ada soal yang terbaca. Pastikan setiap soal diawali nomor (contoh: 1. Pertanyaan...) dan pilihan diawali a. / b. / c.');
          } else {
            questions.forEach((q, i) => {
              if (!q.question_text) errors.push(`Soal #${i + 1}: teks pertanyaan kosong.`);
              if (q.options.length < 2) errors.push(`Soal #${i + 1}: pilihan jawaban kurang dari 2 (terbaca ${q.options.length}).`);
              if (!q.correct_key) {
                errors.push(`Soal #${i + 1}: belum ada kunci jawaban (tambahkan "Kunci: A" di bawah soal atau isi kotak Kunci Jawaban).`);
              } else if (!q.options.some(o => o.key === q.correct_key)) {
                errors.push(`Soal #${i + 1}: kunci "${q.correct_key}" tidak ada di pilihan (${q.options.map(o => o.key).join('/')}).`);
              }
            });
          }

          return { questions, errors, mode: 'text' };
        };

        const buildPrompt = (kind) => {
          const grSel = document.getElementById('new-grade-id');
          const grLabel = grSel ? grSel.options[grSel.selectedIndex]?.text || 'SD' : 'SD';
          const titleVal = (document.getElementById('new-title')?.value || '').trim();
          const topic = (document.getElementById('new-subject')?.value || '').trim() || 'Matematika / IPAS / PAI';
          const notes = (document.getElementById('ai-extra-notes')?.value || '').trim();
          const count = Number(document.getElementById('ai-q-count')?.value || 10);
          const optCount = Number(document.getElementById('ai-opt-count')?.value || 4);
          const optLetters = optCount === 4 ? 'A, B, C, D' : 'A, B, C';
          const optSample = optCount === 4
            ? 'a. Pilihan pertama\nb. Pilihan kedua\nc. Pilihan ketiga\nd. Pilihan keempat'
            : 'a. Pilihan pertama\nb. Pilihan kedua\nc. Pilihan ketiga';

          if (kind === 'photo') {
            return `Tolong ketik ulang seluruh soal dari foto/dokumen ini ke format teks rapi untuk aplikasi latihan CBT 3R (${grLabel}).
${titleVal ? `Judul Latihan: ${titleVal}\n` : ''}Mata Pelajaran: ${topic}${notes ? `\nCatatan Tambahan: ${notes}` : ''}

Aturan format WAJIB (jangan pakai tabel atau tanda bintang bold **):
1. Teks pertanyaan nomor 1
${optSample}
Kunci: A
Penjelasan: Penjelasan singkat 1 kalimat yang ramah anak.

Ketentuan:
- Pastikan tiap soal punya pilihan (${optLetters}), baris "Kunci: <huruf>", dan baris "Penjelasan: <1 kalimat>".
- Jika kunci belum ada di foto, tolong tentukan kunci jawaban yang benar sesuai kurikulum.
- Langsung tulis daftar soal mulai dari nomor 1 tanpa kata pengantar/penutup.`;
          }

          return `Buatkan ${count} soal pilihan ganda (${optLetters}) untuk latihan belajar ${grLabel}.
${titleVal ? `Judul Latihan / Tes: ${titleVal}\n` : ''}Mata Pelajaran / Materi: ${topic}${notes ? `\nFokus / Catatan Materi: ${notes}` : ''}

Aturan format WAJIB (jangan pakai tabel atau tanda bintang bold **):
1. Teks pertanyaan yang jelas dan sesuai usia
${optSample}
Kunci: A
Penjelasan: Penjelasan singkat 1 kalimat yang mudah dipahami anak.

Ketentuan:
- Acak posisi kunci jawaban (${optLetters}) secara merata.
- Setiap soal WAJIB ada baris "Kunci: <huruf>" dan "Penjelasan: <1 kalimat>".
- Langsung tulis daftar soal mulai dari nomor 1 sampai ${count} tanpa kata pengantar/penutup.`;
        };

        body.innerHTML = `
          <div class="prestart-card" style="margin-bottom:10px;border-color:#93C5FD;background:linear-gradient(135deg,#EFF6FF,#FFFFFF);">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
              <span style="background:#1D4ED8;color:#fff;font-size:11px;font-weight:900;padding:3px 9px;border-radius:999px;">LANGKAH 1</span>
              <h3 style="margin:0;color:#1E3A8A;">📝 Isi Detail Latihan &amp; Materi Soal</h3>
            </div>
            <div class="p-form-grid">
              <div class="form-group">
                <label>Pilih Jenjang / Kelas Target</label>
                <select class="select" id="new-grade-id">
                  ${grades.map(g => `<option value="${g.id}">🎯 ${esc(g.name)} (${esc(g.academic_year || 'TP 2026/2027')})</option>`).join('')}
                </select>
              </div>
              <div class="form-group">
                <label>Judul Latihan / Tes</label>
                <input class="input" id="new-title" placeholder="Contoh: PH Bab 4 Pecahan / Evaluasi Harian">
              </div>
            </div>
            <div class="p-form-grid">
              <div class="form-group">
                <label>Mata Pelajaran / Materi</label>
                <input class="input" id="new-subject" placeholder="Matematika / PAI / IPAS / Berhitung">
              </div>
              <div class="form-group">
                <label>Fokus Materi / Catatan ke AI (Opsional)</label>
                <input class="input" id="ai-extra-notes" placeholder="Contoh: Fokus pecahan senilai &amp; soal cerita">
              </div>
            </div>
            <div class="p-form-grid">
              <div class="form-group">
                <label>Jumlah Soal (untuk AI)</label>
                <select class="select" id="ai-q-count">
                  <option value="5">5 soal</option>
                  <option value="10" selected>10 soal</option>
                  <option value="15">15 soal</option>
                  <option value="20">20 soal</option>
                </select>
              </div>
              <div class="form-group">
                <label>Jumlah Pilihan</label>
                <select class="select" id="ai-opt-count">
                  <option value="3">3 Pilihan (A - C)</option>
                  <option value="4" selected>4 Pilihan (A - D)</option>
                </select>
              </div>
            </div>
            <div class="p-form-grid">
              <div class="form-group" style="margin-bottom:0;"><label>Tanggal</label><input class="input" type="date" id="new-date" value="${new Date().toISOString().slice(0, 10)}"></div>
              <div class="form-group" style="margin-bottom:0;"><label>Kategori</label><input class="input" id="new-cat" value="Latihan Harian"></div>
            </div>
            <div class="form-group" style="margin:9px 0 0;">
              <label>Mode Default</label>
              <select class="select" id="new-mode">
                <option value="practice">Mode Latihan (Duolingo)</option>
                <option value="cbt">Mode Ulangan (CBT)</option>
              </select>
            </div>
          </div>

          <div class="prestart-card" style="margin-bottom:10px;background:linear-gradient(135deg,#F0FDF4,#FFFFFF);border-color:#86EFAC;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="background:#166534;color:#fff;font-size:11px;font-weight:900;padding:3px 9px;border-radius:999px;">LANGKAH 2</span>
                <h3 style="margin:0;color:#166534;">🤖 Copy Prompt &amp; Minta ChatGPT / Gemini Buatkan Soal</h3>
              </div>
              <span class="subject-badge" style="margin:0;">Lewati jika sudah punya soal WA</span>
            </div>
            <p style="margin:0 0 8px;color:var(--text-muted);font-weight:700;">
              Klik salah satu tombol di bawah → buka <strong>ChatGPT / Gemini</strong> → <strong>Paste</strong> &amp; kirim → lalu <strong>Copy jawabannya</strong> dan tempel di <strong>LANGKAH 3</strong> di bawah.
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <button class="btn btn-green btn-sm" id="btn-copy-prompt-new">📋 Copy Prompt AI (Buat Soal Baru)</button>
              <button class="btn btn-blue btn-sm" id="btn-copy-prompt-photo">📸 Copy Prompt AI (Dari Foto / Dokumen)</button>
            </div>
            <div id="prompt-copy-banner" style="display:none;margin-top:8px;background:#DCFCE7;border:1.5px solid #86EFAC;border-radius:10px;padding:8px 10px;font-size:12px;font-weight:800;color:#166534;">
              ✅ Prompt berhasil disalin! Silakan paste ke ChatGPT / Gemini, lalu <strong>copy hasilnya dan tempel di LANGKAH 3 di bawah ↓</strong>
            </div>
            <details style="margin-top:8px;">
              <summary style="cursor:pointer;font-size:12px;font-weight:800;color:#166534;">👁️ Lihat / Copy Manual Isi Prompt</summary>
              <textarea class="textarea" id="ai-prompt-preview" readonly style="margin-top:6px;min-height:115px;font-size:11.5px;font-family:monospace;background:#fff;"></textarea>
            </details>
          </div>

          <div class="prestart-card" id="step-3-paste-card" style="border-color:#FCD34D;background:linear-gradient(135deg,#FFFBEB,#FFFFFF);">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
              <span style="background:#D97706;color:#fff;font-size:11px;font-weight:900;padding:3px 9px;border-radius:999px;">LANGKAH 3</span>
              <h3 style="margin:0;color:#92400E;">⬇️ Paste Hasil Jawaban ChatGPT / Gemini (atau Soal WA) di Sini</h3>
            </div>

            <div class="filter-tabs" style="margin:6px 0 8px;">
              <button type="button" class="filter-pill active" id="mode-tab-text">📋 Smart Paste Teks / Hasil AI / WA</button>
              <button type="button" class="filter-pill" id="mode-tab-manual">✍️ Input Manual (+ Gambar)</button>
              <button type="button" class="filter-pill" id="mode-tab-json">{} Mode JSON</button>
            </div>

            <div id="pane-smart-text">
              <div class="form-group">
                <label>Kotak Paste Soal (otomatis membaca soal, pilihan A-D, Kunci &amp; Penjelasan)</label>
                <textarea class="textarea" id="new-q-smart" style="min-height:150px;line-height:1.45;" placeholder="Tempel (Paste) langsung hasil dari ChatGPT / Gemini atau teks soal dari WA di sini...&#10;&#10;Contoh:&#10;1. Berapa hasil 12 + 8?&#10;a. 18&#10;b. 20&#10;c. 22&#10;d. 24&#10;Kunci: B&#10;Penjelasan: 12 ditambah 8 sama dengan 20."></textarea>
              </div>
              <div class="form-group">
                <label>Kunci Jawaban Terpisah (Opsional — isi jika soal dari WA belum ada baris "Kunci: A")</label>
                <input class="input" id="new-q-keys" placeholder="Contoh: a b c d   atau   a semua   atau   1.a 2.b 3.c">
              </div>
            </div>

            <div id="pane-manual-builder" style="display:none;">
              <div id="manual-builder-list" class="manual-q-list"></div>
              <div style="margin:8px 0 12px;">
                <button type="button" class="btn btn-blue btn-sm" id="btn-manual-add-q">➕ Tambah Soal Berikutnya</button>
              </div>
            </div>

            <div id="pane-raw-json" style="display:none;">
              <div class="form-group">
                <label>Daftar Soal (Format JSON Array — mendukung <code>question_visual</code> gambar/SVG)</label>
                <textarea class="textarea" id="new-questions-json" style="min-height:140px;font-family:monospace;" placeholder='[{"number":1,"question_text":"Berapa 2 + 3?","question_visual":"","options":[{"key":"A","text":"4"},{"key":"B","text":"5"},{"key":"C","text":"6"},{"key":"D","text":"7"}],"correct_key":"B","explanation":"2 + 3 = 5"}]'></textarea>
              </div>
            </div>

            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <button type="button" class="btn btn-blue btn-sm" id="btn-preview-q">👁️ Cek &amp; Preview Soal</button>
              <button type="button" class="btn btn-ghost btn-sm" id="btn-clear-q">🧹 Bersihkan</button>
            </div>
            <div id="q-preview-box" style="margin-bottom:10px;"></div>

            <button class="btn btn-green btn-block" id="btn-create-exam">💾 Simpan Paket Soal</button>
          </div>
        `;

        const MANUAL_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
        const blankManualQ = () => ({
          question_text: '',
          question_visual: '',
          options: [
            { key: 'A', text: '' },
            { key: 'B', text: '' },
            { key: 'C', text: '' },
            { key: 'D', text: '' },
          ],
          correct_key: 'A',
          explanation: '',
        });
        let inputMode = 'text';
        let manualQuestions = [blankManualQ()];

        const syncManualFromDom = () => {
          const listEl = document.getElementById('manual-builder-list');
          if (!listEl) return;
          const cards = listEl.querySelectorAll('.manual-q-card');
          if (!cards.length) return;
          cards.forEach((card, qi) => {
            const q = manualQuestions[qi];
            if (!q) return;
            q.question_text = card.querySelector('.manual-q-text')?.value || '';
            q.question_visual = card.querySelector('.qb-vis-input')?.value || '';
            q.correct_key = card.querySelector('.manual-q-key')?.value || 'A';
            q.explanation = card.querySelector('.manual-q-exp')?.value || '';
            card.querySelectorAll('.manual-q-opt').forEach((inp, oi) => {
              if (q.options[oi]) q.options[oi].text = inp.value;
            });
          });
        };

        const renderManualBuilder = () => {
          const listEl = document.getElementById('manual-builder-list');
          const addQBtn = document.getElementById('btn-manual-add-q');
          if (!listEl) return;
          if (addQBtn) addQBtn.textContent = `➕ Tambah Soal Berikutnya (#${manualQuestions.length + 1})`;
          listEl.innerHTML = manualQuestions.map((q, qi) => `
            <div class="question-bank-item manual-q-card" data-manual-idx="${qi}">
              <div class="question-bank-head">
                <div class="qb-num-group">
                  <span class="qb-num-pill">Soal #${qi + 1}</span>
                </div>
                ${manualQuestions.length > 1 ? `<button type="button" class="btn btn-red btn-sm qb-icon-act" data-manual-del-q="${qi}">🗑️ Hapus</button>` : ''}
              </div>
              <label class="question-bank-label">Pertanyaan
                <textarea class="input manual-q-text" rows="2" placeholder="Tulis pertanyaan soal #${qi + 1}...">${esc(q.question_text)}</textarea>
              </label>
              ${renderVisualField(q.question_visual, `data-vis-scope="manual-${qi}"`)}
              <div class="qb-form-opts">
                ${q.options.map((o, oi) => `
                  <div class="qb-form-opt-row">
                    <div class="qb-form-opt-head">
                      <strong>Pilihan ${esc(o.key)}</strong>
                      ${q.options.length > 2 ? `<button type="button" class="qb-mini-del" data-manual-del-opt="${qi}:${oi}" title="Hapus pilihan ${esc(o.key)}">✕</button>` : ''}
                    </div>
                    <textarea class="input manual-q-opt" rows="1" placeholder="Isi pilihan ${esc(o.key)}...">${esc(o.text)}</textarea>
                  </div>
                `).join('')}
              </div>
              ${q.options.length < 6 ? `<button type="button" class="btn btn-ghost btn-sm qb-add-opt-btn" data-manual-add-opt="${qi}">+ Tambah Pilihan ${MANUAL_LETTERS[q.options.length]}</button>` : ''}
              <div class="qb-form-foot">
                <label class="question-bank-label qb-key-field">Kunci Jawaban
                  <select class="select manual-q-key">
                    ${q.options.map(o => `<option value="${esc(o.key)}" ${o.key === q.correct_key ? 'selected' : ''}>${esc(o.key)}</option>`).join('')}
                  </select>
                </label>
                <label class="question-bank-label qb-exp-field">Pembahasan (opsional)
                  <input type="text" class="input manual-q-exp" placeholder="Penjelasan singkat jawaban benar..." value="${esc(q.explanation)}">
                </label>
              </div>
            </div>
          `).join('');

          bindVisualControls(
            listEl,
            syncManualFromDom,
            (scope, val) => {
              const idx = Number(String(scope).replace('manual-', ''));
              if (manualQuestions[idx]) manualQuestions[idx].question_visual = val;
            },
            renderManualBuilder
          );

          listEl.querySelectorAll('[data-manual-del-q]').forEach(btn => {
            btn.onclick = () => {
              syncManualFromDom();
              const qi = Number(btn.dataset.manualDelQ);
              if (manualQuestions.length > 1) {
                manualQuestions.splice(qi, 1);
                renderManualBuilder();
              }
            };
          });
          listEl.querySelectorAll('[data-manual-add-opt]').forEach(btn => {
            btn.onclick = () => {
              syncManualFromDom();
              const qi = Number(btn.dataset.manualAddOpt);
              const q = manualQuestions[qi];
              if (q && q.options.length < 6) {
                q.options.push({ key: MANUAL_LETTERS[q.options.length], text: '' });
                renderManualBuilder();
              }
            };
          });
          listEl.querySelectorAll('[data-manual-del-opt]').forEach(btn => {
            btn.onclick = () => {
              syncManualFromDom();
              const [qi, oi] = btn.dataset.manualDelOpt.split(':').map(Number);
              const q = manualQuestions[qi];
              if (q && q.options.length > 2) {
                q.options.splice(oi, 1);
                q.options = q.options.map((o, idx) => ({ key: MANUAL_LETTERS[idx], text: o.text }));
                if (!q.options.some(o => o.key === q.correct_key)) q.correct_key = q.options[0].key;
                renderManualBuilder();
              }
            };
          });
        };
        renderManualBuilder();
        document.getElementById('btn-manual-add-q').onclick = () => {
          syncManualFromDom();
          manualQuestions.push(blankManualQ());
          renderManualBuilder();
        };

        const refreshPromptPreview = (kind = 'new') => {
          const prev = document.getElementById('ai-prompt-preview');
          if (prev) prev.value = buildPrompt(kind);
        };
        refreshPromptPreview('new');

        ['new-grade-id', 'new-title', 'new-subject', 'ai-extra-notes', 'ai-q-count', 'ai-opt-count'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.addEventListener('change', () => refreshPromptPreview('new'));
          if (el && el.tagName === 'INPUT') el.addEventListener('input', () => refreshPromptPreview('new'));
        });

        const showCopyBanner = () => {
          const b = document.getElementById('prompt-copy-banner');
          if (b) b.style.display = 'block';
        };

        document.getElementById('btn-copy-prompt-new').onclick = (ev) => {
          const txt = buildPrompt('new');
          document.getElementById('ai-prompt-preview').value = txt;
          copyTextSafe(txt, ev.currentTarget, '✅ Prompt Disalin!');
          showCopyBanner();
        };
        document.getElementById('btn-copy-prompt-photo').onclick = (ev) => {
          const txt = buildPrompt('photo');
          document.getElementById('ai-prompt-preview').value = txt;
          copyTextSafe(txt, ev.currentTarget, '✅ Prompt Foto Disalin!');
          showCopyBanner();
        };

        const tabText = document.getElementById('mode-tab-text');
        const tabManual = document.getElementById('mode-tab-manual');
        const tabJson = document.getElementById('mode-tab-json');
        const paneText = document.getElementById('pane-smart-text');
        const paneManual = document.getElementById('pane-manual-builder');
        const paneJson = document.getElementById('pane-raw-json');
        const setModeTab = (mode) => {
          inputMode = mode;
          tabText.classList.toggle('active', mode === 'text');
          tabManual.classList.toggle('active', mode === 'manual');
          tabJson.classList.toggle('active', mode === 'json');
          paneText.style.display = mode === 'text' ? 'block' : 'none';
          paneManual.style.display = mode === 'manual' ? 'block' : 'none';
          paneJson.style.display = mode === 'json' ? 'block' : 'none';
        };
        tabText.onclick = () => setModeTab('text');
        tabManual.onclick = () => setModeTab('manual');
        tabJson.onclick = () => setModeTab('json');

        const getParsedResult = () => {
          if (inputMode === 'manual') {
            syncManualFromDom();
            const errs = [];
            const norm = manualQuestions.map((q, idx) => {
              const opts = q.options.map(o => ({ key: o.key, text: o.text.trim(), visual: '' })).filter(o => o.text);
              const qText = q.question_text.trim();
              const ck = String(q.correct_key || '').trim().toUpperCase();
              if (!qText) errs.push(`Soal #${idx + 1}: teks pertanyaan kosong.`);
              if (opts.length < 2) errs.push(`Soal #${idx + 1}: minimal 2 pilihan jawaban terisi.`);
              if (!ck || !opts.some(o => o.key === ck)) errs.push(`Soal #${idx + 1}: kunci jawaban "${ck || '-'}" belum cocok dengan pilihan terisi.`);
              return {
                number: idx + 1,
                question_text: qText,
                question_visual: String(q.question_visual || '').trim(),
                options: opts,
                correct_key: ck,
                explanation: String(q.explanation || '').trim(),
              };
            });
            return { questions: norm, errors: errs, mode: 'manual' };
          }
          if (inputMode === 'json') {
            return parseSmartQuestions(document.getElementById('new-questions-json').value, '');
          }
          return parseSmartQuestions(
            document.getElementById('new-q-smart').value,
            document.getElementById('new-q-keys').value
          );
        };

        const renderPreview = () => {
          const box = document.getElementById('q-preview-box');
          const res = getParsedResult();
          if (res.errors.length) {
            box.innerHTML = `
              <div style="background:#FFF1F2;border:2px solid #FECDD3;border-radius:12px;padding:10px 12px;font-size:13px;font-weight:700;color:#BE123C;">
                ⚠️ Perlu dicek (${res.questions.length} soal terbaca, ${res.errors.length} catatan):
                <ul style="margin:6px 0 0 18px;padding:0;">${res.errors.slice(0, 6).map(e => `<li>${esc(e)}</li>`).join('')}</ul>
              </div>
            `;
            return res;
          }
          box.innerHTML = `
            <div style="background:#F0FDF4;border:2px solid #BBF7D0;border-radius:12px;padding:10px 12px;">
              <div style="font-size:13.5px;font-weight:900;color:#166534;margin-bottom:8px;">
                ✅ Siap disimpan: ${res.questions.length} soal valid &amp; lengkap dengan kunci!
              </div>
              <div style="max-height:240px;overflow-y:auto;display:grid;gap:8px;">
                ${res.questions.map((q, idx) => `
                  <div style="background:#fff;border:1.5px solid #DCFCE7;border-radius:10px;padding:8px 10px;font-size:12.5px;">
                    <div style="font-weight:800;margin-bottom:4px;">${idx + 1}. ${esc(q.question_text)}</div>
                    ${q.question_visual ? `<div class="question-bank-visual">${renderVisual(q.question_visual)}</div>` : ''}
                    <div style="display:flex;flex-wrap:wrap;gap:6px;">
                      ${q.options.map(o => `<span style="padding:2px 7px;border-radius:8px;font-weight:800;${o.key === q.correct_key ? 'background:#DCFCE7;color:#166534;border:1px solid #86EFAC;' : 'background:#F1F5F9;color:#475569;'}">${esc(o.key)}. ${esc(o.text)}</span>`).join('')}
                    </div>
                    ${q.explanation ? `<div style="margin-top:4px;color:var(--text-muted);font-weight:700;">💡 ${esc(q.explanation)}</div>` : ''}
                  </div>
                `).join('')}
              </div>
            </div>
          `;
          return res;
        };

        document.getElementById('btn-preview-q').onclick = renderPreview;
        document.getElementById('new-q-smart').addEventListener('paste', () => setTimeout(renderPreview, 80));
        document.getElementById('btn-clear-q').onclick = () => {
          document.getElementById('new-q-smart').value = '';
          document.getElementById('new-q-keys').value = '';
          document.getElementById('new-questions-json').value = '';
          manualQuestions = [blankManualQ()];
          renderManualBuilder();
          document.getElementById('q-preview-box').innerHTML = '';
        };

        document.getElementById('btn-create-exam').onclick = async () => {
          try {
            const title = document.getElementById('new-title').value.trim();
            const subject = document.getElementById('new-subject').value.trim();
            if (!title) { alert('Judul latihan wajib diisi ya.'); return; }
            if (!subject) { alert('Mata pelajaran wajib diisi ya.'); return; }

            const res = renderPreview();
            if (res.errors.length || !res.questions.length) {
              alert('Soal belum valid. Cek kotak peringatan merah di atas tombol Simpan.');
              return;
            }

            await apiPost('parent_create_exam', {
              grade_id: Number(document.getElementById('new-grade-id').value),
              title,
              subject,
              exam_date: document.getElementById('new-date').value,
              category: document.getElementById('new-cat').value.trim() || 'Latihan Harian',
              default_mode: document.getElementById('new-mode').value,
              questions: res.questions,
            }, true);
            alert(`Berhasil! Paket Soal "${title}" (${res.questions.length} soal) tersimpan.`);
            state.parentTab = 'exams';
            renderParentDashboard();
          } catch (e) {
            alert('Gagal menyimpan: ' + e.message);
          }
        };
      }

      if (state.parentTab === 'guide') {
        body.innerHTML = `
          <div class="guide-grid">
            <div class="guide-card" style="background:linear-gradient(135deg,#F0FDF4,#FFFFFF);border-color:#BBF7D0;">
              <h4>🚀 Ringkasan Cepat Panel Orang Tua (CBT 3R)</h4>
              <ul>
                <li><strong>Zero-Login untuk Anak:</strong> Rizal, Rara, dan Rere cukup klik kartu profilnya sendiri → pilih latihan.</li>
                <li><strong>Auto-Save lintas perangkat:</strong> progres latihan otomatis tersimpan ke server sehingga bisa lanjut di HP/tablet lain.</li>
                <li><strong>Suara default NONAKTIF:</strong> anak tidak bisa menyalakan suara sendiri kecuali diaktifkan dari tab <strong>⚙️ PIN</strong>.</li>
              </ul>
              <div style="margin-top:8px;">
                <button class="btn btn-green btn-sm" id="btn-guide-goto-create">➕ Coba Tambah Soal Sekarang</button>
              </div>
            </div>

            <div class="guide-card">
              <h4>🤖 Cara 1 — Tambah Soal Cepat Pakai ChatGPT / Gemini</h4>
              <ol>
                <li>Buka tab <strong>➕ Tambah</strong> → pilih <strong>Anak &amp; Kelas</strong> + ketik <strong>Mata Pelajaran</strong>.</li>
                <li>Klik <strong>📋 Copy Prompt AI (Buat Soal Baru)</strong> (atau <strong>📸 Dari Foto / Dokumen</strong> jika dari foto LKS/buku).</li>
                <li>Paste prompt di ChatGPT / Gemini → copy hasilnya → paste ke kotak <strong>Smart Paste</strong>.</li>
                <li>Isi <strong>Judul Latihan</strong> → klik <strong>👁️ Cek &amp; Preview Soal</strong> → klik <strong>💾 Simpan Paket Soal</strong>.</li>
              </ol>
            </div>

            <div class="guide-card">
              <h4>💬 Cara 2 — Paste Soal Biasa dari WA / Word</h4>
              <ol>
                <li>Paste langsung teks soal bernomor (<code>1. ... a. ... b. ... c. ...</code>) ke kotak <strong>Smart Paste</strong>.</li>
                <li>Jika belum ada baris <code>Kunci: A</code>, isi kotak <strong>Kunci Jawaban Terpisah</strong> (contoh: <code>a b c d</code> atau <code>a semua</code>).</li>
                <li>Klik <strong>👁️ Cek &amp; Preview Soal</strong> → <strong>💾 Simpan Paket Soal</strong>.</li>
              </ol>
            </div>

            <div class="guide-card">
              <h4>🛠️ Fungsi Tab Lainnya</h4>
              <ul>
                <li><strong>🔴 Live:</strong> pantau anak yang sedang mengerjakan (refresh otomatis 5 detik + <strong>SKOR LIVE</strong>).</li>
                <li><strong>📊 Nilai:</strong> cek skor &amp; klik <strong>👁️ Lihat Salah &amp; Detail</strong> untuk evaluasi soal yang masih keliru.</li>
                <li><strong>📚 Paket Soal:</strong> klik <strong>📖 Lihat Soal</strong> untuk kelola/tambah/edit soal (+ gambar), atau <strong>🔄 Reset Skor</strong> untuk mengulang latihan.</li>
                <li><strong>⚙️ PIN:</strong> atur suara anak, tambah kelas baru saat naik kelas, dan ganti PIN Orang Tua.</li>
              </ul>
            </div>
          </div>
        `;
        const btnGo = document.getElementById('btn-guide-goto-create');
        if (btnGo) btnGo.onclick = () => { state.parentTab = 'create'; renderParentDashboard(); };
      }

      if (state.parentTab === 'settings') {
        body.innerHTML = `
          <div class="prestart-card" style="margin-bottom:14px;">
            <h3 style="margin-top:0;">🔊 Kontrol Suara Anak (Efek &amp; Bacakan Soal)</h3>
            <p style="font-size:14px;font-weight:700;color:var(--text-muted);margin:0 0 12px;">
              Jika dinonaktifkan, seluruh suara dan tombol <strong>Bacakan</strong> disembunyikan sehingga anak tidak bisa menyalakan suara sendiri.
            </p>
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
              <span class="score-pill ${state.soundAllowed ? 'high' : ''}" style="${state.soundAllowed ? '' : 'background:#EEF2F7;color:#475569;'}">
                ${state.soundAllowed ? '🔊 Suara Anak: AKTIF' : '🔇 Suara Anak: NONAKTIF (Default)'}
              </span>
              <button class="btn ${state.soundAllowed ? 'btn-red' : 'btn-green'} btn-sm" id="btn-parent-sound-toggle">
                ${state.soundAllowed ? '🔇 Matikan Suara Anak' : '🔊 Aktifkan Suara Anak'}
              </button>
            </div>
          </div>

          <div class="prestart-card" style="margin-bottom:14px;">
            <h3 style="margin-top:0;">🏫 Tambah Kelas Baru (Untuk Naik Kelas)</h3>
            <div class="form-group">
              <label>Pilih Anak</label>
              <select class="select" id="g-child">
                ${children.map(c => `<option value="${c.id}">${esc(c.name)} (${esc(c.active_grade_label)})</option>`).join('')}
              </select>
            </div>
            <div class="p-form-grid">
              <div class="form-group">
                <label>Nama Kelas</label>
                <input class="input" id="g-name" placeholder="Contoh: Kelas 5">
              </div>
              <div class="form-group">
                <label>Tahun Pelajaran</label>
                <input class="input" id="g-year" value="TP 2027/2028">
              </div>
            </div>
            <button class="btn btn-blue" id="btn-add-grade">➕ Tambah Kelas</button>
          </div>

          <div class="prestart-card" id="comp-tag-manager-card" style="margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
              <h3 style="margin:0;">🏷️ Kamus Tag Kompetensi</h3>
              <span class="ctag-count-pill" id="ctag-count-pill">Memuat...</span>
            </div>
            <p style="font-size:13.5px;font-weight:700;color:var(--text-muted);margin:0 0 12px;">
              Daftar tag baku per mata pelajaran untuk pemetaan soal dan analisis belajar anak.
            </p>
            <div class="ctag-add-grid">
              <div class="form-group" style="margin:0;">
                <label>Mata Pelajaran</label>
                <input class="input" id="ctag-subject" list="ctag-subject-list" placeholder="Pilih atau tulis mapel">
                <datalist id="ctag-subject-list"></datalist>
              </div>
              <div class="form-group" style="margin:0;">
                <label>Nama Tag Kompetensi</label>
                <input class="input" id="ctag-label" maxlength="80" placeholder="Misal: Perkalian &amp; Pembagian">
              </div>
              <div class="form-group" style="margin:0;">
                <label>Slug (opsional)</label>
                <input class="input" id="ctag-slug" maxlength="64" placeholder="Otomatis dari nama tag">
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin:10px 0 14px;">
              <button type="button" class="btn btn-green btn-sm" id="btn-ctag-add">➕ Tambah Tag</button>
              <select class="select ctag-filter-select" id="ctag-filter-subject" aria-label="Saring tag menurut mapel"></select>
            </div>
            <div id="ctag-list-wrap"><div class="parent-summary-empty">Memuat kamus tag kompetensi...</div></div>
          </div>

          <div class="prestart-card" style="margin-bottom:14px;">
            <h3 style="margin-top:0;">🔑 Ganti PIN Mode Orang Tua</h3>
            <div class="form-group">
              <label>PIN Baru (4–8 digit angka)</label>
              <input class="input" type="password" inputmode="numeric" id="new-pin" placeholder="Masukkan PIN baru">
            </div>
            <button class="btn btn-amber" id="btn-change-pin">Simpan PIN Baru</button>
          </div>

          <div class="prestart-card">
            <h3 style="margin-top:0;">📝 Ganti PIN Halaman Daftar Nama Umum</h3>
            <p style="font-size:13.5px;font-weight:700;color:var(--text-muted);margin:0 0 10px;">
              Digunakan sebagai pengaman anti-bot saat tamu/orang tua mendaftarkan nama anak baru di <code>#/daftarnama</code> atau <code>/daftarnama</code> (default awal: <code>0102</code>).
            </p>
            <div class="form-group">
              <label>PIN Daftar Nama Baru (4–8 digit angka)</label>
              <input class="input" type="password" inputmode="numeric" id="new-reg-pin" placeholder="Masukkan PIN pendaftaran baru">
            </div>
            <button class="btn btn-blue" id="btn-change-reg-pin">Simpan PIN Daftar Nama</button>
          </div>
        `;
        document.getElementById('btn-parent-sound-toggle').onclick = async () => {
          try {
            const nextVal = !state.soundAllowed;
            const res = await apiPost('parent_toggle_sound', { enabled: nextVal }, true);
            state.soundAllowed = !!res.sound_enabled;
            renderParentDashboard();
          } catch (e) { alert(e.message); }
        };
        document.getElementById('btn-add-grade').onclick = async () => {
          try {
            await apiPost('parent_create_grade', {
              child_id: Number(document.getElementById('g-child').value),
              name: document.getElementById('g-name').value.trim(),
              academic_year: document.getElementById('g-year').value.trim(),
            }, true);
            alert('Kelas baru ditambahkan!');
            renderParentDashboard();
          } catch (e) { alert(e.message); }
        };
        document.getElementById('btn-change-pin').onclick = async () => {
          try {
            await apiPost('parent_change_pin', { new_pin: document.getElementById('new-pin').value.trim() }, true);
            alert('PIN berhasil diperbarui!');
            document.getElementById('new-pin').value = '';
          } catch (e) { alert(e.message); }
        };
        document.getElementById('btn-change-reg-pin').onclick = async () => {
          try {
            await apiPost('parent_change_register_pin', { new_pin: document.getElementById('new-reg-pin').value.trim() }, true);
            alert('PIN halaman Daftar Nama berhasil diperbarui!');
            document.getElementById('new-reg-pin').value = '';
          } catch (e) { alert(e.message); }
        };

        const loadCompetencyTags = async () => {
          const listWrap = document.getElementById('ctag-list-wrap');
          const countPill = document.getElementById('ctag-count-pill');
          const filterSel = document.getElementById('ctag-filter-subject');
          const subjectList = document.getElementById('ctag-subject-list');
          const subjectInput = document.getElementById('ctag-subject');
          if (!listWrap || !filterSel) return;
          try {
            const res = await apiGet('parent_competency_tags', {}, true);
            const allTags = res.tags || [];
            const subjects = res.subjects || [];
            if (subjectList) {
              subjectList.innerHTML = subjects.map(s => `<option value="${esc(s)}"></option>`).join('');
            }
            if (state.competencySubjectFilter !== 'ALL' && !subjects.includes(state.competencySubjectFilter)) {
              state.competencySubjectFilter = 'ALL';
            }
            filterSel.innerHTML = `<option value="ALL">Semua Mapel (${allTags.length})</option>` +
              subjects.map(s => {
                const cnt = allTags.filter(t => t.subject === s).length;
                return `<option value="${esc(s)}" ${state.competencySubjectFilter === s ? 'selected' : ''}>${esc(s)} (${cnt})</option>`;
              }).join('');
            if (subjectInput && !subjectInput.value && state.competencySubjectFilter !== 'ALL') {
              subjectInput.value = state.competencySubjectFilter;
            }
            const visible = state.competencySubjectFilter === 'ALL'
              ? allTags
              : allTags.filter(t => t.subject === state.competencySubjectFilter);
            const activeCount = visible.filter(t => Number(t.is_active) === 1).length;
            if (countPill) countPill.textContent = `${activeCount}/${visible.length} aktif`;
            if (!visible.length) {
              listWrap.innerHTML = '<div class="parent-summary-empty">Belum ada tag untuk mapel ini.</div>';
            } else {
              listWrap.innerHTML = visible.map(t => {
                const isActive = Number(t.is_active) === 1;
                return `
                  <div class="ctag-row ${isActive ? '' : 'is-inactive'}">
                    <div class="ctag-row-info">
                      <div class="ctag-row-title">
                        <strong>${esc(t.label)}</strong>
                        <span class="ctag-status ${isActive ? 'is-on' : 'is-off'}">${isActive ? 'Aktif' : 'Nonaktif'}</span>
                      </div>
                      <div class="ctag-row-meta">
                        ${state.competencySubjectFilter === 'ALL' ? `<span>${esc(t.subject)}</span> · ` : ''}
                        <code>${esc(t.slug)}</code>
                      </div>
                    </div>
                    <button type="button" class="btn btn-sm ${isActive ? 'btn-ghost' : 'btn-green'}" data-ctag-toggle="${t.id}" data-ctag-next="${isActive ? 0 : 1}">
                      ${isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>
                `;
              }).join('');
              listWrap.querySelectorAll('[data-ctag-toggle]').forEach(btn => {
                btn.onclick = async () => {
                  btn.disabled = true;
                  try {
                    await apiPost('parent_toggle_competency_tag', {
                      id: Number(btn.dataset.ctagToggle),
                      is_active: Number(btn.dataset.ctagNext) === 1,
                    }, true);
                    await loadCompetencyTags();
                  } catch (e) {
                    alert(e.message);
                    btn.disabled = false;
                  }
                };
              });
            }
            filterSel.onchange = () => {
              state.competencySubjectFilter = filterSel.value;
              if (subjectInput && state.competencySubjectFilter !== 'ALL') {
                subjectInput.value = state.competencySubjectFilter;
              }
              loadCompetencyTags();
            };
          } catch (e) {
            if (countPill) countPill.textContent = 'Gagal memuat';
            listWrap.innerHTML = `<div class="parent-summary-empty">${esc(e.message)}</div>`;
          }
        };

        document.getElementById('btn-ctag-add').onclick = async () => {
          const subjectEl = document.getElementById('ctag-subject');
          const labelEl = document.getElementById('ctag-label');
          const slugEl = document.getElementById('ctag-slug');
          const btn = document.getElementById('btn-ctag-add');
          const subject = (subjectEl?.value || '').trim();
          const label = (labelEl?.value || '').trim();
          const slug = (slugEl?.value || '').trim();
          if (!subject || !label) {
            alert('Mata pelajaran dan nama tag kompetensi wajib diisi.');
            return;
          }
          btn.disabled = true;
          try {
            const res = await apiPost('parent_save_competency_tag', { subject, label, slug }, true);
            if (res.tag?.subject) state.competencySubjectFilter = res.tag.subject;
            if (labelEl) labelEl.value = '';
            if (slugEl) slugEl.value = '';
            await loadCompetencyTags();
          } catch (e) {
            alert(e.message);
          } finally {
            btn.disabled = false;
          }
        };
        loadCompetencyTags();
      }
    } catch (e) {
      if (e.message.includes('PIN') || e.message.includes('Token') || e.message.includes('Mode Orang Tua')) {
        state.parentToken = '';
        sessionStorage.removeItem('cbt3r_parent_token');
        openParentModal();
        renderHome();
      } else {
        renderError(e.message);
      }
    }
  }


  async function openQuestionBankModal(examId) {
    if (!state.parentToken) {
      openParentModal(() => openQuestionBankModal(examId));
      return;
    }
    let hasMutated = false;
    const close = () => {
      modalRoot.innerHTML = '';
      if (hasMutated && state.parentToken) renderParentDashboard();
    };
    modalRoot.innerHTML = `<div class="modal-backdrop" id="question-bank-backdrop"><div class="modal-box modal-wide"><div class="loading-screen"><div class="spinner"></div><p>Memuat soal...</p></div></div></div>`;
    try {
      const data = await apiGet('parent_exam_questions', { exam_id: examId }, true);
      let editingId = 0;
      let addingNew = false;
      let searchQuery = '';
      let draftNewOpts = [
        { key: 'A', text: '' },
        { key: 'B', text: '' },
        { key: 'C', text: '' },
        { key: 'D', text: '' },
      ];
      let draftNewText = '';
      let draftNewVisual = '';
      let draftNewKey = 'A';
      let draftNewExp = '';

      const OPT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

      const renderOptionInputs = (opts, isNew = false) => `
        <div class="qb-form-opts">
          ${opts.map((o, idx) => `
            <div class="qb-form-opt-row">
              <div class="qb-form-opt-head">
                <strong>Pilihan ${esc(o.key)}</strong>
                ${opts.length > 2 ? `<button type="button" class="qb-mini-del" ${isNew ? `data-new-del-opt="${idx}"` : `data-edit-del-opt="${idx}"`} title="Hapus pilihan ${esc(o.key)}">✕</button>` : ''}
              </div>
              <textarea class="input ${isNew ? 'qb-new-opt' : 'question-bank-option'}" data-option-key="${esc(o.key)}" rows="1" placeholder="Isi pilihan ${esc(o.key)}...">${esc(o.text || '')}</textarea>
              ${o.visual ? `<span class="question-bank-visual">${renderVisual(o.visual)}</span>` : ''}
            </div>
          `).join('')}
        </div>
        ${opts.length < 6 ? `<button type="button" class="btn btn-ghost btn-sm qb-add-opt-btn" ${isNew ? 'id="qb-new-add-opt"' : 'data-edit-add-opt'}>+ Tambah Pilihan ${OPT_LETTERS[opts.length]}</button>` : ''}
      `;

      let editOptsBuffer = [];
      let editTextBuffer = '';
      let editVisualBuffer = '';
      let editKeyBuffer = 'A';
      let editExpBuffer = '';

      const startEdit = (q) => {
        addingNew = false;
        editingId = Number(q.id);
        editTextBuffer = q.question_text || '';
        editVisualBuffer = q.question_visual || '';
        editKeyBuffer = q.correct_key || 'A';
        editExpBuffer = q.explanation || '';
        editOptsBuffer = (q.options || []).map(o => ({ key: o.key, text: o.text || '', visual: o.visual || '' }));
      };

      const reloadQuestions = async () => {
        const fresh = await apiGet('parent_exam_questions', { exam_id: examId, silent: 1 }, true);
        data.exam = fresh.exam;
        data.questions = fresh.questions;
      };

      const draw = () => {
        const sq = searchQuery.trim().toLowerCase();
        const visibleQs = sq
          ? data.questions.filter(q =>
              String(q.number) === sq ||
              `soal ${q.number}`.includes(sq) ||
              (q.question_text || '').toLowerCase().includes(sq) ||
              (q.explanation || '').toLowerCase().includes(sq) ||
              (q.options || []).some(o => (o.text || '').toLowerCase().includes(sq))
            )
          : data.questions;
        const metaSub = [data.exam.child_name, data.exam.grade_name].filter(Boolean).join(' · ');

        modalRoot.innerHTML = `
          <div class="modal-backdrop" id="question-bank-backdrop">
            <div class="modal-box modal-wide question-bank-modal">
              <div class="qb-sticky-top">
                <div class="modal-header qb-header">
                  <div class="qb-title-wrap">
                    <h3>📚 ${esc(data.exam.subject)} — ${esc(data.exam.title)}</h3>
                    <div class="question-bank-count">${metaSub ? `${esc(metaSub)} · ` : ''}${data.questions.length} soal${sq ? ` (tampil ${visibleQs.length})` : ''} · Kunci ditandai hijau</div>
                  </div>
                  <button class="icon-btn" id="question-bank-close" aria-label="Tutup">✕</button>
                </div>
                <div class="qb-toolbar">
                  <div class="qb-search-wrap">
                    <input type="search" id="qb-search-input" class="input qb-search" placeholder="🔍 Cari nomor atau kata soal..." value="${esc(searchQuery)}" autocomplete="off">
                  </div>
                  <button type="button" class="btn btn-green btn-sm qb-add-btn" id="qb-btn-add">${addingNew ? '✕ Tutup Form' : '➕ Tambah Soal'}</button>
                </div>
                ${Number(data.exam.draft_count || 0) > 0 ? `<div class="qb-draft-warn">⚠️ Ada ${data.exam.draft_count} pengerjaan aktif/dijeda pada paket soal ini. Selesaikan atau reset draft dulu sebelum tambah/edit/hapus soal.</div>` : ''}
              </div>

              ${addingNew ? `
                <section class="question-bank-item qb-new-card">
                  <div class="question-bank-head">
                    <strong>➕ Tambah Soal Baru (#${data.questions.length + 1})</strong>
                    <span class="qb-badge-new">Soal per biji</span>
                  </div>
                  <label class="question-bank-label">Pertanyaan<textarea class="input" id="qb-new-text" rows="2" placeholder="Tulis pertanyaan soal...">${esc(draftNewText)}</textarea></label>
                  ${renderVisualField(draftNewVisual, 'data-vis-scope="qb-new"')}
                  ${renderOptionInputs(draftNewOpts, true)}
                  <div class="qb-form-foot">
                    <label class="question-bank-label qb-key-field">Kunci Jawaban
                      <select class="select" id="qb-new-correct">
                        ${draftNewOpts.map(o => `<option value="${esc(o.key)}" ${o.key === draftNewKey ? 'selected' : ''}>${esc(o.key)}</option>`).join('')}
                      </select>
                    </label>
                    <label class="question-bank-label qb-exp-field">Pembahasan (opsional)
                      <input type="text" class="input" id="qb-new-exp" placeholder="Penjelasan singkat jawaban benar..." value="${esc(draftNewExp)}">
                    </label>
                  </div>
                  <div class="question-bank-actions">
                    <button type="button" class="btn btn-green btn-sm" id="qb-save-new">💾 Simpan Soal Baru</button>
                    <button type="button" class="btn btn-ghost btn-sm" id="qb-cancel-new">Batal</button>
                  </div>
                </section>
              ` : ''}

              <div class="question-bank-list">
                ${visibleQs.length ? visibleQs.map(q => `
                  <section class="question-bank-item ${editingId === Number(q.id) ? 'is-editing' : ''}" data-question-id="${q.id}">
                    ${editingId === Number(q.id) ? `
                      <div class="question-bank-head"><strong>✏️ Edit Soal #${q.number}</strong><span class="qb-badge-edit">Mode Edit</span></div>
                      <label class="question-bank-label">Pertanyaan<textarea class="input question-bank-text" rows="2">${esc(editTextBuffer)}</textarea></label>
                      ${renderVisualField(editVisualBuffer, 'data-vis-scope="qb-edit"')}
                      ${renderOptionInputs(editOptsBuffer, false)}
                      <div class="qb-form-foot">
                        <label class="question-bank-label qb-key-field">Kunci Jawaban
                          <select class="select question-bank-correct">
                            ${editOptsBuffer.map(o => `<option value="${esc(o.key)}" ${o.key === editKeyBuffer ? 'selected' : ''}>${esc(o.key)}</option>`).join('')}
                          </select>
                        </label>
                        <label class="question-bank-label qb-exp-field">Pembahasan
                          <input type="text" class="input question-bank-explanation" value="${esc(editExpBuffer)}">
                        </label>
                      </div>
                      <div class="question-bank-actions">
                        <button type="button" class="btn btn-green btn-sm" data-save-question="${q.id}">💾 Simpan Perubahan</button>
                        <button type="button" class="btn btn-ghost btn-sm" data-cancel-question>Batal</button>
                      </div>
                    ` : `
                      <div class="question-bank-head">
                        <div class="qb-num-group">
                          <span class="qb-num-pill">#${q.number}</span>
                          <span class="qb-key-pill">Kunci: ${esc(q.correct_key)}</span>
                        </div>
                        <div class="qb-item-btns">
                          <button type="button" class="btn btn-ghost btn-sm qb-icon-act" data-edit-question="${q.id}" title="Edit soal">✏️ Edit</button>
                          <button type="button" class="btn btn-red btn-sm qb-icon-act" data-delete-question="${q.id}" data-q-num="${q.number}" title="Hapus soal">🗑️</button>
                        </div>
                      </div>
                      <div class="question-bank-title">${formatRichText(q.question_text)}</div>
                      ${q.question_visual ? `<div class="question-bank-visual">${renderVisual(q.question_visual)}</div>` : ''}
                      <div class="question-bank-options">${(q.options || []).map(o => `<div class="question-bank-answer ${o.key === q.correct_key ? 'is-key' : ''}"><strong>${esc(o.key)}.</strong><div>${formatRichText(o.text || '')}${o.visual ? `<div class="question-bank-visual">${renderVisual(o.visual)}</div>` : ''}</div>${o.key === q.correct_key ? '<span>✓</span>' : ''}</div>`).join('')}</div>
                      ${q.explanation ? `<div class="question-bank-explanation">💡 ${formatRichText(q.explanation)}</div>` : ''}
                    `}
                  </section>
                `).join('') : `<div class="empty-box">${sq ? 'Tidak ada soal yang cocok dengan pencarian.' : 'Paket soal belum memiliki soal. Klik ➕ Tambah Soal di atas.'}</div>`}
              </div>
            </div>
          </div>`;

        document.getElementById('question-bank-close').onclick = close;
        document.getElementById('question-bank-backdrop').onclick = e => { if (e.target.id === 'question-bank-backdrop') close(); };

        const searchEl = document.getElementById('qb-search-input');
        if (searchEl) {
          searchEl.oninput = () => {
            searchQuery = searchEl.value;
            const pos = searchEl.selectionStart;
            draw();
            const again = document.getElementById('qb-search-input');
            if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) {} }
          };
        }

        const btnAdd = document.getElementById('qb-btn-add');
        if (btnAdd) {
          btnAdd.onclick = () => {
            addingNew = !addingNew;
            if (addingNew) editingId = 0;
            draw();
            if (addingNew) document.getElementById('qb-new-text')?.focus();
          };
        }

        if (addingNew) {
          const syncNewDraft = () => {
            draftNewText = document.getElementById('qb-new-text')?.value || '';
            draftNewVisual = modalRoot.querySelector('.qb-vis-input[data-vis-scope="qb-new"]')?.value || '';
            draftNewKey = document.getElementById('qb-new-correct')?.value || 'A';
            draftNewExp = document.getElementById('qb-new-exp')?.value || '';
            modalRoot.querySelectorAll('.qb-new-opt').forEach((el, idx) => {
              if (draftNewOpts[idx]) draftNewOpts[idx].text = el.value;
            });
          };
          bindVisualControls(
            modalRoot.querySelector('.qb-new-card'),
            syncNewDraft,
            (_, val) => { draftNewVisual = val; },
            draw
          );
          const addOptBtn = document.getElementById('qb-new-add-opt');
          if (addOptBtn) {
            addOptBtn.onclick = () => {
              syncNewDraft();
              if (draftNewOpts.length < 6) {
                draftNewOpts.push({ key: OPT_LETTERS[draftNewOpts.length], text: '' });
                draw();
              }
            };
          }
          modalRoot.querySelectorAll('[data-new-del-opt]').forEach(b => {
            b.onclick = () => {
              syncNewDraft();
              const idx = Number(b.dataset.newDelOpt);
              if (draftNewOpts.length > 2) {
                draftNewOpts.splice(idx, 1);
                draftNewOpts = draftNewOpts.map((o, i) => ({ key: OPT_LETTERS[i], text: o.text }));
                if (!draftNewOpts.some(o => o.key === draftNewKey)) draftNewKey = draftNewOpts[0].key;
                draw();
              }
            };
          });
          document.getElementById('qb-cancel-new').onclick = () => { addingNew = false; draw(); };
          document.getElementById('qb-save-new').onclick = async (e) => {
            syncNewDraft();
            const btn = e.currentTarget;
            const cleanOpts = draftNewOpts.map(o => ({ key: o.key, text: o.text.trim(), visual: '' }));
            if (!draftNewText.trim()) return alert('Pertanyaan wajib diisi.');
            if (cleanOpts.some(o => !o.text)) return alert('Semua pilihan jawaban wajib diisi.');
            btn.disabled = true;
            try {
              const res = await apiPost('parent_add_question', {
                exam_id: examId,
                question_text: draftNewText.trim(),
                question_visual: draftNewVisual.trim(),
                options: cleanOpts,
                correct_key: draftNewKey,
                explanation: draftNewExp.trim(),
              }, true);
              hasMutated = true;
              draftNewText = '';
              draftNewVisual = '';
              draftNewExp = '';
              draftNewKey = 'A';
              draftNewOpts = [
                { key: 'A', text: '' },
                { key: 'B', text: '' },
                { key: 'C', text: '' },
                { key: 'D', text: '' },
              ];
              addingNew = false;
              await reloadQuestions();
              draw();
              modalRoot.querySelector(`[data-question-id="${res.id}"]`)?.scrollIntoView({ block: 'nearest' });
            } catch (err) {
              alert(err.message);
              btn.disabled = false;
            }
          };
        }

        modalRoot.querySelectorAll('[data-edit-question]').forEach(btn => {
          btn.onclick = () => {
            const q = data.questions.find(item => Number(item.id) === Number(btn.dataset.editQuestion));
            if (!q) return;
            startEdit(q);
            draw();
            modalRoot.querySelector(`[data-question-id="${editingId}"]`)?.scrollIntoView({ block: 'nearest' });
          };
        });

        modalRoot.querySelectorAll('[data-cancel-question]').forEach(btn => {
          btn.onclick = () => { editingId = 0; draw(); };
        });

        if (editingId) {
          const syncEditDraft = () => {
            const box = modalRoot.querySelector(`[data-question-id="${editingId}"]`);
            if (!box) return;
            editTextBuffer = box.querySelector('.question-bank-text')?.value || '';
            editVisualBuffer = box.querySelector('.qb-vis-input[data-vis-scope="qb-edit"]')?.value || '';
            editKeyBuffer = box.querySelector('.question-bank-correct')?.value || 'A';
            editExpBuffer = box.querySelector('.question-bank-explanation')?.value || '';
            box.querySelectorAll('.question-bank-option').forEach((el, idx) => {
              if (editOptsBuffer[idx]) editOptsBuffer[idx].text = el.value;
            });
          };
          bindVisualControls(
            modalRoot.querySelector(`[data-question-id="${editingId}"]`),
            syncEditDraft,
            (_, val) => { editVisualBuffer = val; },
            draw
          );
          const addEditOpt = modalRoot.querySelector('[data-edit-add-opt]');
          if (addEditOpt) {
            addEditOpt.onclick = () => {
              syncEditDraft();
              if (editOptsBuffer.length < 6) {
                editOptsBuffer.push({ key: OPT_LETTERS[editOptsBuffer.length], text: '', visual: '' });
                draw();
              }
            };
          }
          modalRoot.querySelectorAll('[data-edit-del-opt]').forEach(b => {
            b.onclick = () => {
              syncEditDraft();
              const idx = Number(b.dataset.editDelOpt);
              if (editOptsBuffer.length > 2) {
                editOptsBuffer.splice(idx, 1);
                editOptsBuffer = editOptsBuffer.map((o, i) => ({ ...o, key: OPT_LETTERS[i] }));
                if (!editOptsBuffer.some(o => o.key === editKeyBuffer)) editKeyBuffer = editOptsBuffer[0].key;
                draw();
              }
            };
          });
        }

        modalRoot.querySelectorAll('[data-save-question]').forEach(btn => {
          btn.onclick = async () => {
            const id = Number(btn.dataset.saveQuestion);
            const box = btn.closest('.question-bank-item');
            const options = editOptsBuffer.map(o => ({
              key: o.key,
              text: (box.querySelector(`[data-option-key="${o.key}"]`)?.value || '').trim(),
              visual: o.visual || '',
            }));
            btn.disabled = true;
            try {
              await apiPost('parent_edit_question', {
                exam_id: examId,
                id,
                question_text: box.querySelector('.question-bank-text').value.trim(),
                question_visual: (box.querySelector('.qb-vis-input[data-vis-scope="qb-edit"]')?.value || '').trim(),
                options,
                correct_key: box.querySelector('.question-bank-correct').value,
                explanation: box.querySelector('.question-bank-explanation').value.trim(),
              }, true);
              hasMutated = true;
              await reloadQuestions();
              editingId = 0;
              draw();
              modalRoot.querySelector(`[data-question-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
            } catch (e) {
              alert(e.message);
              btn.disabled = false;
            }
          };
        });

        modalRoot.querySelectorAll('[data-delete-question]').forEach(btn => {
          btn.onclick = async () => {
            const id = Number(btn.dataset.deleteQuestion);
            const qNum = btn.dataset.qNum || '';
            if (!confirm(`Hapus Soal #${qNum} dari paket soal ini?\nNomor soal lainnya akan otomatis diurutkan ulang.`)) return;
            btn.disabled = true;
            try {
              await apiPost('parent_delete_question', { exam_id: examId, id }, true);
              hasMutated = true;
              if (editingId === id) editingId = 0;
              await reloadQuestions();
              draw();
            } catch (e) {
              alert(e.message);
              btn.disabled = false;
            }
          };
        });
      };
      draw();
    } catch (e) {
      modalRoot.innerHTML = `<div class="modal-backdrop" id="question-bank-backdrop"><div class="modal-box"><div class="modal-header"><h3>Gagal memuat soal</h3><button class="icon-btn" id="question-bank-close">✕</button></div><p>${esc(e.message)}</p></div></div>`;
      document.getElementById('question-bank-close').onclick = close;
    }
  }

  function openChildModal(targetChild, grades) {
    if (!state.parentToken) {
      openParentModal(() => openChildModal(targetChild, grades));
      return;
    }
    const isEdit = !!targetChild;
    const emojis = CHILD_EMOJIS;
    const colors = CHILD_COLORS;

    let selEmoji = targetChild ? (targetChild.avatar_emoji || '🦁') : '🦁';
    let selColor = targetChild ? (targetChild.theme_color || '#58CC02') : '#58CC02';
    let selName = targetChild ? (targetChild.name || '') : '';
    let selFullName = targetChild ? (targetChild.full_name || '') : '';
    let selSchool = targetChild ? (targetChild.school || '') : '';
    let selIsTk = targetChild ? !!Number(targetChild.is_tk) : false;
    let selPrimaryGradeId = targetChild
      ? Number(targetChild.grade_id || 0)
      : Number((grades && grades[0] && grades[0].id) || 0);
    let selExtraGradeIds = new Set(
      (targetChild && Array.isArray(targetChild.extra_grade_ids) ? targetChild.extra_grade_ids : [])
        .map(Number)
        .filter(id => id > 0 && id !== selPrimaryGradeId)
    );

    const captureInputs = () => {
      const n = document.getElementById('c-name');
      const fn = document.getElementById('c-fullname');
      const sc = document.getElementById('c-school');
      const tk = document.getElementById('c-is-tk');
      const gr = document.getElementById('c-grade-id');
      if (n) selName = n.value;
      if (fn) selFullName = fn.value;
      if (sc) selSchool = sc.value;
      if (tk) selIsTk = tk.checked;
      if (gr) selPrimaryGradeId = Number(gr.value || 0);
      selExtraGradeIds = new Set(
        Array.from(document.querySelectorAll('.c-extra-grade-cb:checked'))
          .map(cb => Number(cb.value))
          .filter(id => id > 0 && id !== selPrimaryGradeId)
      );
    };

    const draw = () => {
      const otherGrades = (grades || []).filter(g => Number(g.id) !== selPrimaryGradeId);
      modalRoot.innerHTML = `
        <div class="modal-backdrop" id="child-modal-backdrop">
          <div class="modal-box modal-md">
            <div class="modal-header">
              <h3>${isEdit ? '✏️ Edit Data Anak' : '➕ Tambah Profil Anak Baru'}</h3>
              <button class="icon-btn" id="child-modal-close">✕</button>
            </div>
            <div style="background:#F7F9FC;border-radius:14px;padding:12px;margin-bottom:14px;font-size:13px;color:var(--duo-gray-dark);line-height:1.4;">
              ${isEdit
                ? 'Perbarui identitas anak, kelas utama, serta kelas tambahan (misal soal sekolah lain) yang boleh diakses.'
                : 'Tambah anak baru dan pilih kelas utama serta kelas tambahan (jika ingin mengerjakan soal dari sekolah/kelas lain).'
              }
            </div>

            <form id="child-form" onsubmit="return false;">
              <div class="child-modal-form-grid">
                <div class="form-group">
                  <label style="font-weight:800;font-size:12px;display:block;margin-bottom:4px;">Nama Panggilan <span style="color:var(--duo-red-dark);">*</span></label>
                  <input class="input" id="c-name" required placeholder="Contoh: Royan / Rizal / Rara" value="${esc(selName)}" style="font-size:14px;padding:9px 12px;">
                </div>
                <div class="form-group">
                  <label style="font-weight:800;font-size:12px;display:block;margin-bottom:4px;">Kelas Utama <span style="color:var(--duo-red-dark);">*</span></label>
                  <select class="select" id="c-grade-id" required style="font-size:14px;padding:9px 12px;">
                    ${(grades || []).map(g => {
                      const isSel = selPrimaryGradeId === Number(g.id);
                      const sch = g.owner_school ? ` — ${g.owner_school}` : '';
                      return `<option value="${g.id}" ${isSel ? 'selected' : ''}>🎯 ${esc(g.name)}${esc(sch)}</option>`;
                    }).join('')}
                  </select>
                </div>
              </div>

              ${otherGrades.length ? `
                <div class="form-group" style="margin-bottom:12px;">
                  <label style="font-weight:800;font-size:12px;display:block;margin-bottom:6px;">Kelas Tambahan yang Bisa Diakses (Opsional)</label>
                  <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;background:#F8FAFC;border:1.5px solid #E2E8F0;border-radius:12px;padding:8px 10px;max-height:145px;overflow-y:auto;">
                    ${otherGrades.map(g => {
                      const checked = selExtraGradeIds.has(Number(g.id)) ? 'checked' : '';
                      const sch = g.owner_school ? g.owner_school : (g.academic_year || 'TP 2026/2027');
                      return `
                        <label style="display:flex;align-items:flex-start;gap:7px;cursor:pointer;font-size:12.5px;font-weight:700;color:var(--duo-gray-dark);padding:4px 6px;border-radius:8px;background:#fff;border:1px solid #E2E8F0;">
                          <input type="checkbox" class="c-extra-grade-cb" value="${g.id}" ${checked} style="margin-top:2px;width:16px;height:16px;accent-color:var(--duo-blue);">
                          <span>
                            <span style="display:block;font-weight:800;color:#0F172A;">${esc(g.name)}</span>
                            <span style="display:block;font-size:11px;color:#64748B;">${esc(sch)} (${g.exam_count || 0} paket)</span>
                          </span>
                        </label>
                      `;
                    }).join('')}
                  </div>
                </div>
              ` : ''}

              <div class="form-group" style="margin-bottom:10px;">
                <label style="font-weight:800;font-size:12px;display:block;margin-bottom:4px;">Nama Lengkap (Opsional)</label>
                <input class="input" id="c-fullname" placeholder="Contoh: Muhammad Royan Al-Fatih" value="${esc(selFullName)}" style="font-size:14px;padding:9px 12px;">
              </div>

              <div class="form-group" style="margin-bottom:12px;">
                <label style="font-weight:800;font-size:12px;display:block;margin-bottom:4px;">Asal Sekolah (Opsional)</label>
                <input class="input" id="c-school" placeholder="Contoh: SDN 1 Tuban / TK Pertiwi" value="${esc(selSchool)}" style="font-size:14px;padding:9px 12px;">
              </div>

              <div class="form-group" style="margin-bottom:12px;">
                <label style="font-weight:800;font-size:12px;display:block;margin-bottom:6px;">Pilih Karakter Avatar</label>
                <div class="emoji-picker-grid">
                  ${emojis.map(em => `
                    <button type="button" class="emoji-picker-btn ${em === selEmoji ? 'active' : ''}" data-emoji="${em}">
                      ${em}
                    </button>
                  `).join('')}
                </div>
              </div>

              <div class="form-group" style="margin-bottom:14px;">
                <label style="font-weight:800;font-size:12px;display:block;margin-bottom:6px;">Pilih Warna Profil</label>
                <div class="color-picker-grid">
                  ${colors.map(col => `
                    <button type="button" class="color-picker-btn ${col.hex.toLowerCase() === selColor.toLowerCase() ? 'active' : ''}" data-color="${col.hex}" title="${col.name}" style="background-color:${col.hex};"></button>
                  `).join('')}
                </div>
              </div>

              <div class="form-group" style="margin-bottom:16px;">
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;font-weight:700;color:var(--duo-gray-dark);">
                  <input type="checkbox" id="c-is-tk" ${selIsTk ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--duo-green);">
                  <span>🎨 Aktifkan Mode TK / PAUD (Tampilan lebih ramah balita &amp; audio interaktif)</span>
                </label>
              </div>

              <div class="child-modal-actions">
                <button type="button" class="btn btn-outline btn-sm" id="c-cancel-btn">Batal</button>
                <button type="submit" class="btn btn-green btn-sm" id="c-save-btn">
                  ${isEdit ? '💾 Simpan Perubahan' : '➕ Tambah Anak Sekarang'}
                </button>
              </div>
            </form>
          </div>
        </div>
      `;

      const close = () => { modalRoot.innerHTML = ''; };
      document.getElementById('child-modal-close').onclick = close;
      document.getElementById('c-cancel-btn').onclick = close;
      document.getElementById('child-modal-backdrop').onclick = (e) => {
        if (e.target.id === 'child-modal-backdrop') close();
      };

      const gradeSel = document.getElementById('c-grade-id');
      if (gradeSel) {
        gradeSel.onchange = () => {
          captureInputs();
          draw();
        };
      }

      document.querySelectorAll('.emoji-picker-btn').forEach(b => {
        b.onclick = () => {
          captureInputs();
          selEmoji = b.getAttribute('data-emoji');
          draw();
        };
      });

      document.querySelectorAll('.color-picker-btn').forEach(b => {
        b.onclick = () => {
          captureInputs();
          selColor = b.getAttribute('data-color');
          draw();
        };
      });

      document.getElementById('child-form').onsubmit = async (e) => {
        e.preventDefault();
        captureInputs();
        const name = selName.trim();
        const gradeId = selPrimaryGradeId;
        const fullName = selFullName.trim();
        const school = selSchool.trim();
        const isTk = selIsTk ? 1 : 0;
        const extraGradeIds = Array.from(selExtraGradeIds);

        if (!name) return alert('Nama panggilan anak wajib diisi!');
        if (!gradeId) return alert('Silakan pilih jenjang / kelas untuk anak!');

        const saveBtn = document.getElementById('c-save-btn');
        saveBtn.disabled = true;
        saveBtn.textContent = 'Menyimpan...';

        try {
          if (isEdit) {
            await apiPost('parent_edit_child', {
              id: targetChild.id,
              name,
              full_name: fullName,
              grade_id: gradeId,
              extra_grade_ids: extraGradeIds,
              avatar_emoji: selEmoji,
              theme_color: selColor,
              school,
              is_tk: isTk,
            }, true);
            alert(`✅ Data ${name} berhasil diperbarui!`);
            if (state.activeChild && Number(state.activeChild.id) === Number(targetChild.id)) {
              state.activeChild.name = name;
              state.activeChild.grade_id = gradeId;
              state.activeChild.avatar_emoji = selEmoji;
              state.activeChild.theme_color = selColor;
              sessionStorage.setItem('cbt3r_active_child', JSON.stringify(state.activeChild));
            }
          } else {
            await apiPost('parent_create_child', {
              name,
              full_name: fullName,
              grade_id: gradeId,
              extra_grade_ids: extraGradeIds,
              avatar_emoji: selEmoji,
              theme_color: selColor,
              school,
              is_tk: isTk,
            }, true);
            alert(`🎉 Profil ${name} berhasil ditambahkan! Seluruh soal pada kelas pilihan langsung siap dikerjakan.`);
          }
          close();
          if (window.location.hash === '#/parent') {
            state.parentTab = 'children';
            renderParentDashboard();
          } else {
            renderHome();
          }
        } catch (err) {
          alert('Gagal menyimpan: ' + err.message);
          saveBtn.disabled = false;
          saveBtn.textContent = isEdit ? '💾 Simpan Perubahan' : '➕ Tambah Anak Sekarang';
        }
      };
    };

    draw();
  }

    async function openAttemptSnapshotModal(attemptId, childSlug = '') {
    if (!childSlug && !state.parentToken) {
      openParentModal(() => openAttemptSnapshotModal(attemptId));
      return;
    }
    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="snap-backdrop">
        <div class="modal-box modal-wide">
          <div class="loading-screen" style="padding:30px 10px;"><div class="spinner"></div><p>Memuat snapshot jawaban...</p></div>
        </div>
      </div>
    `;
    try {
      const { attempt, review, has_saved_review } = childSlug
        ? await apiGet('child_attempt_detail', { attempt_id: attemptId, slug: childSlug })
        : await apiGet('parent_attempt_detail', { attempt_id: attemptId }, true);
      let wrongOnly = attempt.wrong_count > 0;

      const drawSnap = () => {
        const list = wrongOnly ? review.filter(r => !r.is_correct) : review;
        const optContent = (r, k) => {
          const found = (r.options || []).find(o => o.key === k);
          if (!found) return esc(k || 'Tidak dijawab');
          const answerText = found.text ? formatRichText(found.text) : '';
          const answerVisual = found.visual ? `<span class="review-answer-visual">${renderVisual(found.visual)}</span>` : '';
          return `<span class="review-answer-choice">${esc(k)}. ${answerText}${answerVisual || (!answerText ? 'Gambar tidak tersedia' : '')}</span>`;
        };
        modalRoot.innerHTML = `
          <div class="modal-backdrop" id="snap-backdrop">
            <div class="modal-box modal-wide">
              <div class="modal-header">
                <h3>📋 Riwayat Jawaban — ${esc(attempt.avatar_emoji)} ${esc(attempt.child_name)}</h3>
                <button class="icon-btn" id="close-snap">✕</button>
              </div>
              <div style="background:#F7F9FC;border-radius:14px;padding:12px 14px;margin-bottom:14px;">
                <div style="font-size:17px;font-weight:900;">${esc(attempt.subject)} — ${esc(attempt.exam_title)}</div>
                <div class="exam-meta-row" style="margin-top:6px;">
                  <span>🎯 Skor: <strong>${attempt.score}</strong></span>
                  <span style="color:var(--duo-green-dark);">✅ Benar: <strong>${attempt.correct_count}</strong></span>
                  <span style="color:var(--duo-red-dark);">❌ Salah: <strong>${attempt.wrong_count}</strong></span>
                  <span>⏱️ ${formatDuration(attempt.duration_seconds)}</span>
                  <span>📅 ${esc(String(attempt.finished_at).slice(0, 16))}</span>
                </div>
              </div>

              ${has_saved_review === false ? `<p class="history-legacy-note">⚠️ Latihan lama ini dibuat sebelum salinan soalnya tersimpan. Jika paket pernah diedit, soal atau kunci yang tampil bisa berbeda dari saat dikerjakan.</p>` : ''}

              <div class="filter-tabs" style="margin-bottom:12px;">
                <button class="filter-pill ${wrongOnly ? 'active' : ''}" id="snap-wrong">❌ Yang Salah Saja (${attempt.wrong_count})</button>
                <button class="filter-pill ${!wrongOnly ? 'active' : ''}" id="snap-all">📋 Semua Soal (${review.length})</button>
              </div>

              ${list.length ? list.map(r => `
                <div class="review-card ${r.is_correct ? '' : 'is-wrong'}">
                  <div class="review-q" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <span>${r.is_correct ? '✅' : '❌'} ${r.number}. ${formatRichText(r.question_text)}</span>
                    ${renderDiffBadge(r.difficulty)}
                  </div>
                  ${r.question_visual ? `<div class="question-visual-box" style="padding:8px;margin-bottom:8px;">${renderVisual(r.question_visual)}</div>` : ''}
                  <div class="review-ans-row">
                    <span style="color:${r.is_correct ? 'var(--duo-green-dark)' : 'var(--duo-red-dark)'}">
                      Jawaban ${esc(attempt.child_name)}: ${optContent(r, r.user_key)}
                    </span>
                    ${!r.is_correct ? `<span style="color:var(--duo-green-dark)">Kunci Benar: ${optContent(r, r.correct_key)}</span>` : ''}
                  </div>
                  ${r.explanation ? `<div class="review-exp">💡 ${formatRichText(r.explanation)}</div>` : ''}
                </div>
              `).join('') : '<div class="empty-box">🎉 Hebat! Tidak ada jawaban yang salah di percobaan ini!</div>'}
            </div>
          </div>
        `;
        const close = () => { modalRoot.innerHTML = ''; };
        document.getElementById('close-snap').onclick = close;
        document.getElementById('snap-backdrop').onclick = (e) => { if (e.target.id === 'snap-backdrop') close(); };
        document.getElementById('snap-wrong').onclick = () => { wrongOnly = true; drawSnap(); };
        document.getElementById('snap-all').onclick = () => { wrongOnly = false; drawSnap(); };
      };
      drawSnap();
    } catch (e) {
      modalRoot.innerHTML = '';
      alert('Gagal memuat snapshot: ' + e.message);
    }
  }

  function renderError(msg) {
    appEl.innerHTML = `
      ${renderTopbar(true)}
      <main class="container">
        <div class="empty-box">
          <div style="font-size:40px;margin-bottom:8px;">😅</div>
          <div style="font-size:20px;color:var(--duo-red-dark);margin-bottom:8px;">Ups, ada kendala!</div>
          <p>${esc(msg)}</p>
          <button class="btn btn-blue btn-sm" onclick="window.__cbt.go('#/')">Kembali ke Beranda</button>
        </div>
      </main>
    `;
  }

  // ---------- 6. PUBLIC REGISTER PAGE (#/daftarnama or /daftarnama) ----------
  async function renderDaftarNama() {
    appEl.innerHTML = `${renderTopbar(true)}<div class="container"><div class="loading-screen"><div class="spinner"></div><p>Memuat formulir pendaftaran...</p></div></div>`;
    try {
      const homeData = await apiGet('home');
      const grades = homeData.grades || [];
      state.soundAllowed = !!homeData.sound_enabled;

      const isTkGradeName = (gName) => /\b(tk|paud|ra|kb)\b/i.test(String(gName || ''));
      const defaultGrade = grades[0] || null;

      const formState = {
        name: '',
        fullName: '',
        school: '',
        gradeId: defaultGrade ? Number(defaultGrade.id) : 0,
        emoji: '🦁',
        color: '#58CC02',
        isTk: defaultGrade ? isTkGradeName(defaultGrade.name) : false,
        tkManuallyChanged: false,
        pin: '',
        showPin: false,
        errorMsg: '',
        submitting: false,
        createdChild: null,
      };

      const draw = () => {
        if (formState.createdChild) {
          const c = formState.createdChild;
          appEl.innerHTML = `
            ${renderTopbar(true)}
            <main class="container">
              <div class="register-shell">
                <div class="register-success-card">
                  <div class="register-success-avatar" style="background:${esc(formState.color)}22;border-color:${esc(formState.color)};">
                    ${esc(formState.emoji)}
                  </div>
                  <h1 style="margin:0 0 6px;font-size:24px;font-weight:900;color:var(--duo-green-dark);">Pendaftaran Berhasil! 🎉</h1>
                  <p style="margin:0 0 12px;font-size:15px;font-weight:700;color:var(--text-muted);">
                    Profil <strong>${esc(c.name)}</strong> sudah masuk ke jenjang <strong>${esc(c.grade_name)}</strong>${Number(c.is_tk) ? ' (Mode TK aktif 🎨)' : ''}.
                  </p>
                  <div style="display:inline-flex;align-items:center;gap:8px;background:#F7F9FC;border:2px solid #E5E7EB;border-radius:14px;padding:10px 16px;font-size:14px;font-weight:800;">
                    <span>${esc(formState.emoji)}</span>
                    <span>${esc(c.name)}</span>
                    <span class="child-grade-pill" style="background:${esc(formState.color)};">${esc(c.grade_name)}</span>
                  </div>
                  <div class="register-success-actions">
                    <button type="button" class="btn btn-green" id="reg-go-child">🚀 Langsung Mulai Latihan</button>
                    <button type="button" class="btn btn-blue" id="reg-go-home">🏠 Lihat Daftar di Beranda</button>
                    <button type="button" class="btn btn-ghost" id="reg-add-another">➕ Daftar Nama Lain</button>
                  </div>
                </div>
              </div>
            </main>
          `;
          launchConfetti();
          document.getElementById('reg-go-child').onclick = () => window.__cbt.pickChild(c.slug);
          document.getElementById('reg-go-home').onclick = () => window.__cbt.go('#/');
          document.getElementById('reg-add-another').onclick = () => {
            formState.name = '';
            formState.fullName = '';
            formState.school = '';
            formState.pin = '';
            formState.errorMsg = '';
            formState.createdChild = null;
            formState.tkManuallyChanged = false;
            const curGrade = grades.find(g => Number(g.id) === Number(formState.gradeId));
            formState.isTk = curGrade ? isTkGradeName(curGrade.name) : false;
            draw();
          };
          return;
        }

        const selGradeObj = grades.find(g => Number(g.id) === Number(formState.gradeId));
        appEl.innerHTML = `
          ${renderTopbar(true)}
          <main class="container">
            <div class="register-shell">
              <div class="back-row">
                <button class="btn btn-ghost btn-sm" onclick="window.__cbt.go('#/')">⬅️ Kembali ke Beranda</button>
              </div>

              <div class="register-card">
                <div class="register-header">
                  <div class="register-header-badge" style="background:${esc(formState.color)}22;border-color:${esc(formState.color)};">
                    ${esc(formState.emoji)}
                  </div>
                  <div>
                    <h1>Daftar Nama Anak</h1>
                    <p>Buat profil baru sesuai jenjang kelas yang tersedia agar langsung bisa ikut latihan.</p>
                  </div>
                </div>

                ${formState.errorMsg ? `<div class="register-error-banner" role="alert">⚠️ ${esc(formState.errorMsg)}</div>` : ''}

                <form id="public-register-form" autocomplete="off">
                  <div class="register-hp-trap" aria-hidden="true">
                    <label for="reg-website">Website</label>
                    <input type="text" id="reg-website" name="website" tabindex="-1" autocomplete="off" value="">
                  </div>

                  <div class="child-modal-form-grid">
                    <div class="form-group">
                      <label style="font-weight:800;font-size:12.5px;display:block;margin-bottom:4px;">Nama Panggilan <span style="color:var(--duo-red-dark);">*</span></label>
                      <input class="input" id="reg-name" required maxlength="30" placeholder="Contoh: Azka / Hanin / Rere" value="${esc(formState.name)}">
                    </div>
                    <div class="form-group">
                      <label style="font-weight:800;font-size:12.5px;display:block;margin-bottom:4px;">Pilih Jenjang / Kelas <span style="color:var(--duo-red-dark);">*</span></label>
                      <select class="select" id="reg-grade-id" required>
                        ${grades.length ? grades.map(g => `
                          <option value="${g.id}" ${Number(formState.gradeId) === Number(g.id) ? 'selected' : ''}>
                            🎯 ${esc(g.name)} (${g.exam_count || 0} Paket Soal)
                          </option>
                        `).join('') : '<option value="">Belum ada jenjang tersedia</option>'}
                      </select>
                    </div>
                  </div>

                  <div class="form-group" style="margin-bottom:10px;">
                    <label style="font-weight:800;font-size:12.5px;display:block;margin-bottom:4px;">Nama Lengkap (Opsional)</label>
                    <input class="input" id="reg-fullname" maxlength="80" placeholder="Contoh: Azka Pratama" value="${esc(formState.fullName)}">
                  </div>

                  <div class="form-group" style="margin-bottom:12px;">
                    <label style="font-weight:800;font-size:12.5px;display:block;margin-bottom:4px;">Asal Sekolah / TK (Opsional)</label>
                    <input class="input" id="reg-school" maxlength="80" placeholder="Contoh: TK Pertiwi / SDN 1 Tuban" value="${esc(formState.school)}">
                  </div>

                  <div class="form-group" style="margin-bottom:12px;">
                    <label style="font-weight:800;font-size:12.5px;display:block;margin-bottom:6px;">Pilih Karakter Avatar</label>
                    <div class="emoji-picker-grid">
                      ${CHILD_EMOJIS.map(em => `
                        <button type="button" class="emoji-picker-btn ${em === formState.emoji ? 'active' : ''}" data-reg-emoji="${em}">
                          ${em}
                        </button>
                      `).join('')}
                    </div>
                  </div>

                  <div class="form-group" style="margin-bottom:14px;">
                    <label style="font-weight:800;font-size:12.5px;display:block;margin-bottom:6px;">Pilih Warna Profil</label>
                    <div class="color-picker-grid">
                      ${CHILD_COLORS.map(col => `
                        <button type="button" class="color-picker-btn ${col.hex.toLowerCase() === formState.color.toLowerCase() ? 'active' : ''}" data-reg-color="${col.hex}" title="${col.name}" style="background-color:${col.hex};"></button>
                      `).join('')}
                    </div>
                  </div>

                  <div class="register-tk-box">
                    <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13.5px;font-weight:800;color:#78350F;">
                      <input type="checkbox" id="reg-is-tk" ${formState.isTk ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--duo-green);flex-shrink:0;">
                      <span>🎨 Aktifkan Mode TK / PAUD (Tulisan besar &amp; mode latihan interaktif${selGradeObj && isTkGradeName(selGradeObj.name) ? ' — otomatis aktif untuk jenjang TK' : ''})</span>
                    </label>
                  </div>

                  <div class="register-pin-box">
                    <div class="register-pin-title">🔐 Verifikasi PIN Pendaftaran (Anti-Bot)</div>
                    <p class="register-pin-desc">Masukkan PIN pendaftaran dari admin/pengelola sebelum menekan tombol daftar.</p>
                    <div class="pin-input-wrap">
                      <input
                        class="input"
                        id="reg-pin"
                        type="${formState.showPin ? 'text' : 'password'}"
                        inputmode="numeric"
                        maxlength="8"
                        required
                        placeholder="Masukkan PIN"
                        value="${esc(formState.pin)}"
                      >
                      <button type="button" class="btn btn-ghost btn-sm" id="reg-toggle-pin" title="${formState.showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}">
                        ${formState.showPin ? '🙈' : '👁️'}
                      </button>
                    </div>
                  </div>

                  <button type="submit" class="btn btn-green btn-block" id="reg-submit-btn" ${formState.submitting || !grades.length ? 'disabled' : ''}>
                    ${formState.submitting ? '⏳ Mendaftarkan...' : '✅ Selesai & Daftar Nama'}
                  </button>
                </form>
              </div>
            </div>
          </main>
        `;

        const syncInputs = () => {
          formState.name = document.getElementById('reg-name')?.value || '';
          formState.fullName = document.getElementById('reg-fullname')?.value || '';
          formState.school = document.getElementById('reg-school')?.value || '';
          formState.gradeId = Number(document.getElementById('reg-grade-id')?.value || 0);
          formState.isTk = !!document.getElementById('reg-is-tk')?.checked;
          formState.pin = document.getElementById('reg-pin')?.value || '';
        };

        document.getElementById('reg-grade-id')?.addEventListener('change', (e) => {
          syncInputs();
          const chosen = grades.find(g => Number(g.id) === Number(e.target.value));
          if (chosen && !formState.tkManuallyChanged) {
            formState.isTk = isTkGradeName(chosen.name);
            draw();
          }
        });

        document.getElementById('reg-is-tk')?.addEventListener('change', (e) => {
          formState.tkManuallyChanged = true;
          formState.isTk = !!e.target.checked;
        });

        document.querySelectorAll('[data-reg-emoji]').forEach(btn => {
          btn.onclick = () => {
            syncInputs();
            formState.emoji = btn.getAttribute('data-reg-emoji');
            draw();
          };
        });

        document.querySelectorAll('[data-reg-color]').forEach(btn => {
          btn.onclick = () => {
            syncInputs();
            formState.color = btn.getAttribute('data-reg-color');
            draw();
          };
        });

        document.getElementById('reg-toggle-pin')?.addEventListener('click', () => {
          syncInputs();
          formState.showPin = !formState.showPin;
          draw();
        });

        document.getElementById('public-register-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          syncInputs();
          formState.errorMsg = '';
          const trimmedName = formState.name.trim();
          const trimmedPin = formState.pin.trim();
          if (trimmedName.length < 2) {
            formState.errorMsg = 'Nama panggilan minimal 2 karakter.';
            draw();
            return;
          }
          if (!formState.gradeId) {
            formState.errorMsg = 'Silakan pilih jenjang/kelas terlebih dahulu.';
            draw();
            return;
          }
          if (!trimmedPin) {
            formState.errorMsg = 'PIN pendaftaran wajib diisi.';
            draw();
            return;
          }

          formState.submitting = true;
          draw();
          try {
            const res = await apiPost('public_register_child', {
              name: trimmedName,
              full_name: formState.fullName.trim(),
              school: formState.school.trim(),
              grade_id: formState.gradeId,
              avatar_emoji: formState.emoji,
              theme_color: formState.color,
              is_tk: formState.isTk ? 1 : 0,
              pin: trimmedPin,
              website: document.getElementById('reg-website')?.value || '',
            });
            playTone('finish');
            formState.submitting = false;
            formState.createdChild = res;
            draw();
          } catch (err) {
            playTone('wrong');
            formState.submitting = false;
            formState.errorMsg = err.message;
            draw();
          }
        });
      };

      draw();
    } catch (e) {
      renderError(e.message);
    }
  }

  // ---------- Router ----------
  function route() {
    stopTimer();
    const h = window.location.hash || '';
    const path = window.location.pathname || '';
    let m;
    if (h === '#/daftarnama' || ((!h || h === '#' || h === '#/') && /\/daftarnama\/?$/i.test(path))) {
      return renderDaftarNama();
    }
    if ((m = h.match(/^#\/child\/([^/]+)$/))) return renderChild(decodeURIComponent(m[1]));
    if ((m = h.match(/^#\/history\/([^/]+)$/))) return renderChildHistory(decodeURIComponent(m[1]));
    if ((m = h.match(/^#\/grade\/(\d+)$/))) return renderGrade(Number(m[1]));
    if ((m = h.match(/^#\/exam\/(\d+)$/))) return renderExamIntro(Number(m[1]));
    if (h === '#/parent') return renderParentDashboard();
    return renderHome();
  }

  window.__cbt = {
    go: (h) => { playTone('tap'); navigate(h); },
    pickChild: (slug) => { playTone('tap'); navigate(`#/child/${encodeURIComponent(slug)}`); },
    pickGrade: (id) => { playTone('tap'); state.categoryFilter = 'ALL'; state.statusFilter = 'ALL'; state.gradeSearch = ''; navigate(`#/grade/${id}`); },
    openParent: () => { playTone('tap'); openParentModal(); },
  };

  window.addEventListener('hashchange', route);
  route();
})();
