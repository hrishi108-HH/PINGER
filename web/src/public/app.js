/* ═══════════════════════════════════════════════════════
   PINGER — app.js
   Phase 5G: The Horizon — Animated Splash, Guided
   Tour, Settings Panel, QR Code Share, Insights Summary,
   Performance Pulse, Easter Eggs, Accessibility
   ═══════════════════════════════════════════════════════ */

// ── Icon Helper (Lucide) ──────────────────────────────
// Returns inline SVG string for use in template literals
function icon(name, size = 16, cls = '') {
  if (typeof lucide !== 'undefined' && lucide.icons && lucide.icons[name]) {
    const svg = lucide.icons[name].toSvg({ width: size, height: size, class: `lucide-icon ${cls}`.trim() });
    return svg;
  }
  return `<i data-lucide="${name}" style="width:${size}px;height:${size}px" class="lucide-icon ${cls}"></i>`;
}

// Re-initialize Lucide icons after dynamic DOM updates
function refreshIcons() {
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

// ── Data Normalization ────────────────────────────────
// Bridge between Python backend field names and frontend expectations.
// Called once on every scan result before rendering / saving to history.
function normalizeResult(r) {
  if (!r || !r.manifest) return r;

  // 1. Languages: array of {language, file_count, ...} → dict {lang: file_count}
  //    Preserve original array as languages_full for renderVersionMatrix
  if (Array.isArray(r.manifest.languages)) {
    r.manifest.languages_full = r.manifest.languages.slice(); // deep copy
    const dict = {};
    r.manifest.languages.forEach(l => {
      if (l && l.language) dict[l.language] = l.file_count || 0;
    });
    r.manifest.languages = dict;
  }

  // 2. Directories: array of {path, file_count, ...} → dict {path: file_count}
  if (Array.isArray(r.manifest.directories)) {
    const dict = {};
    r.manifest.directories.forEach(d => {
      if (d && d.path) dict[d.path] = d.file_count || 0;
    });
    r.manifest.directories = dict;
  }

  // 3. File nodes: alias line_count→lines, size_bytes→size, path→relative_path
  (r.manifest.files || []).forEach(f => {
    if (f.line_count !== undefined && f.lines === undefined) f.lines = f.line_count;
    if (f.size_bytes !== undefined && f.size === undefined) f.size = f.size_bytes;
    if (f.path && !f.relative_path) f.relative_path = f.path;
  });

  // 4. Git history: alias contributors → top_contributors (sorted by commits)
  const gh = r.manifest.git_history;
  if (gh && gh.contributors && !gh.top_contributors) {
    gh.top_contributors = gh.contributors
      .slice()
      .sort((a, b) => (b.commit_count || 0) - (a.commit_count || 0));
  }

  return r;
}

// ── Global State ──────────────────────────────────────
let scanResult = null;
let scanParticles = [];
let scanHistory = JSON.parse(localStorage.getItem('pinger_history') || '[]');
let compareMode = false;
let compareTarget = null; // the "previous" scan to compare against
let monitorTimer = null;       // Phase 5F: monitor mode interval
let monitorCountdown = null;   // Phase 5F: countdown timer
let soundEnabled = JSON.parse(localStorage.getItem('pinger_sound') ?? 'true');  // Phase 5F: sound FX
let dtSortCol = 'lines';      // Phase 5F: data table sort column
let dtSortDir = 'desc';       // Phase 5F: data table sort direction
let dtPage = 0;               // Phase 5F: data table current page
const DT_PAGE_SIZE = 50;      // Phase 5F: rows per page
// Phase 5G globals
let tourStep = 0;              // current guided tour step
let tourActive = false;        // whether tour is running
let konamiBuffer = [];         // easter egg: konami code tracker
let matrixActive = false;      // easter egg: matrix rain
let pingerSettings = JSON.parse(localStorage.getItem('pinger_settings') || '{}'); // persistent settings

// ── Constants ─────────────────────────────────────────
const LANG_COLORS = {
  'Python': '#3776ab', 'JavaScript': '#f7df1e', 'TypeScript': '#3178c6',
  'Go': '#00add8', 'Rust': '#dea584', 'Java': '#ed8b00', 'C': '#555555',
  'C++': '#f34b7d', 'C#': '#239120', 'Ruby': '#cc342d', 'PHP': '#777bb4',
  'Swift': '#fa7343', 'Kotlin': '#7f52ff', 'Scala': '#dc322f',
  'Shell': '#89e051', 'HTML': '#e34c26', 'CSS': '#1572b6',
  'YAML': '#cb171e', 'JSON': '#292929', 'Markdown': '#083fa1',
  'Dockerfile': '#384d54', 'TOML': '#9c4121', 'reStructuredText': '#141414',
  'Makefile': '#427819', 'Text': '#888888',
};
const DEFAULT_COLOR = '#ee6018';

const GRADE_COLORS = {
  'A+': '#22c55e', 'A': '#22c55e', 'A-': '#22c55e',
  'B+': '#06b6d4', 'B': '#06b6d4', 'B-': '#fdcb6e',
  'C+': '#fdcb6e', 'C': '#e17055', 'C-': '#e17055',
  'D': '#d63031', 'F': '#d63031',
};

// ── Toast System ──────────────────────────────────────

function toast(msg, type = 'info', duration = 3500) {
  const container = document.getElementById('toastContainer') || (() => {
    const c = document.createElement('div');
    c.id = 'toastContainer';
    c.className = 'toast-container';
    document.body.appendChild(c);
    return c;
  })();
  const icons = { info: icon('info', 16), success: icon('check-circle', 16), error: icon('x-circle', 16), warning: icon('alert-triangle', 16) };
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-icon">${icons[type] || icon('info', 16)}</span><span class="toast-msg">${msg}</span>`;
  container.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, duration);
}

// ── DOM Ready ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Scan button
  document.getElementById('scanBtn').addEventListener('click', startScan);
  document.getElementById('repoInput').addEventListener('keypress', e => {
    if (e.key === 'Enter') startScan();
  });

  // Hint codes
  document.querySelectorAll('.scan-hint code').forEach(el => {
    el.addEventListener('click', () => {
      document.getElementById('repoInput').value = el.dataset.url;
      toast('Repo URL loaded — hit Scan!', 'info', 1500);
    });
  });

  // New scan
  document.getElementById('newScanBtn').addEventListener('click', resetScan);

  // Export JSON
  document.getElementById('exportBtn').addEventListener('click', exportJSON);

  // Export HTML
  document.getElementById('exportHtmlBtn')?.addEventListener('click', exportStandaloneHTML);

  // Tabs
  document.getElementById('tabBar').addEventListener('click', e => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    switchTab(btn.dataset.tab);
  });

  // Gource controls now handled in gource.js (gcRestart, gcPlayPause, etc.)

  // History drawer
  document.getElementById('historyBtn')?.addEventListener('click', toggleHistoryDrawer);
  document.getElementById('historyClose')?.addEventListener('click', closeHistoryDrawer);

  // Command palette close
  document.getElementById('cmdPaletteOverlay')?.addEventListener('click', e => {
    if (e.target.id === 'cmdPaletteOverlay') closeCmdPalette();
  });
  document.getElementById('cmdInput')?.addEventListener('input', filterCommands);

  // Keyboard shortcuts
  initKeyboardShortcuts();

  // Render history badge
  updateHistoryBadge();

  // Theme
  initTheme();
  document.getElementById('themeToggle')?.addEventListener('click', toggleTheme);

  // Search
  document.getElementById('searchToggle')?.addEventListener('click', toggleSearch);
  document.getElementById('searchInput')?.addEventListener('input', handleSearch);

  // Print/PDF
  document.getElementById('printBtn')?.addEventListener('click', printReport);

  // Phase 5F: Badge Generator
  document.getElementById('badgeBtn')?.addEventListener('click', openBadgeModal);

  // Phase 5F: Monitor Mode
  document.getElementById('monitorBtn')?.addEventListener('click', toggleMonitor);

  // Phase 5F: Sound Toggle
  initSound();
  document.getElementById('soundToggle')?.addEventListener('click', toggleSound);

  // Phase 5F: Data Table filters
  document.getElementById('dtFilter')?.addEventListener('input', () => { dtPage = 0; renderDataTable(scanResult); });
  document.getElementById('dtLangFilter')?.addEventListener('change', () => { dtPage = 0; renderDataTable(scanResult); });

  // Phase 5G: Settings Panel
  document.getElementById('settingsBtn')?.addEventListener('click', openSettings);

  // Phase 5G: QR Code Share
  document.getElementById('qrShareBtn')?.addEventListener('click', openQRModal);

  // Phase 5G: Guided Tour
  document.getElementById('tourBtn')?.addEventListener('click', startTour);

  // Phase 5G: Load settings
  loadSettings();

  // Phase 5G: Animated Splash Screen
  initSplash();

  // Phase 5G: Easter Egg — Konami Code
  initKonamiCode();

  // URL-based scan trigger (?repo=owner/repo)
  const urlParams = new URLSearchParams(window.location.search);
  const autoRepo = urlParams.get('repo');
  if (autoRepo) {
    let url = expandRepoUrl(autoRepo);
    document.getElementById('repoInput').value = url;
    setTimeout(() => { startScan(); toast('Auto-scan triggered from URL', 'info', 3000); }, 500);
  } else {
    // Welcome hint
    setTimeout(() => toast('Press Ctrl+K for Command Palette', 'info', 4000), 800);
  }

  // Initialize Lucide icons in static HTML
  refreshIcons();
  updateThemeIcon();
  updateSoundIcon();
});

// ── Keyboard Shortcuts ────────────────────────────────

function initKeyboardShortcuts() {
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); toggleCmdPalette(); return; }
    if (e.key === 'Escape') { closeCmdPalette(); closeHistoryDrawer(); closeSearch(); closeSettings(); closeQRModal(); if (tourActive) endTour(); return; }
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (scanResult && e.key >= '1' && e.key <= '5') {
      const tabs = ['overview', 'viz', 'git', 'security', 'ai'];
      switchTab(tabs[parseInt(e.key) - 1]);
      toast(`Tab ${e.key}: ${['Overview', 'Visualizations', 'Git History', 'Security', 'AI Insights'][parseInt(e.key) - 1]}`, 'info', 1200);
      return;
    }
    if (e.key === 'n' && scanResult) { resetScan(); return; }
    if (e.key === 'e' && scanResult) { exportJSON(); return; }
    if (e.key === 'h') { toggleHistoryDrawer(); return; }
    if (e.key === 'm' && scanResult) { exportMarkdown(); return; }
    if (e.key === 't') { toggleTheme(); return; }
    if (e.key === 'c' && scanResult) { openCompareMode(); return; }
    if (e.key === '/' && scanResult) { e.preventDefault(); toggleSearch(); return; }
    if (e.key === 'p' && scanResult) { printReport(); return; }
    if (e.key === 'b' && scanResult) { openBadgeModal(); return; }
    if (e.key === 'w' && scanResult) { toggleMonitor(); return; }
    if (e.key === 's') { toggleSound(); return; }
    if (e.key === 'g' && scanResult) { startTour(); return; }
    if (e.key === 'q' && scanResult) { openQRModal(); return; }
    if (e.key === ',') { openSettings(); return; }
    if (e.key === 'f' && scanResult) { e.preventDefault(); /* prevent browser find */ }
  });
}

// ── Command Palette ───────────────────────────────────

const COMMANDS = [
  { id: 'new-scan', icon: 'search', label: 'New Scan', desc: 'Start a new repository scan', shortcut: 'N', action: () => resetScan() },
  { id: 'export-json', icon: 'download', label: 'Export JSON', desc: 'Download scan result as JSON', shortcut: 'E', action: () => exportJSON() },
  { id: 'export-html', icon: 'file-text', label: 'Export HTML Report', desc: 'Download standalone HTML report', shortcut: '', action: () => exportStandaloneHTML() },
  { id: 'export-md', icon: 'file-code', label: 'Export Markdown', desc: 'Download scan as Markdown report', shortcut: 'M', action: () => exportMarkdown() },
  { id: 'compare', icon: 'git-compare', label: 'Compare Scans', desc: 'Compare current scan with a previous one', shortcut: 'C', action: () => openCompareMode() },
  { id: 'tab-overview', icon: 'clipboard-list', label: 'Go to Overview', desc: 'Switch to Overview tab', shortcut: '1', action: () => switchTab('overview') },
  { id: 'tab-viz', icon: 'bar-chart-3', label: 'Go to Visualizations', desc: 'Switch to Visualizations tab', shortcut: '2', action: () => switchTab('viz') },
  { id: 'tab-git', icon: 'git-branch', label: 'Go to Git History', desc: 'Switch to Git History tab', shortcut: '3', action: () => switchTab('git') },
  { id: 'tab-security', icon: 'shield', label: 'Go to Security', desc: 'Switch to Security & Quality tab', shortcut: '4', action: () => switchTab('security') },
  { id: 'tab-ai', icon: 'brain', label: 'Go to AI Insights', desc: 'Switch to AI Insights tab', shortcut: '5', action: () => switchTab('ai') },
  { id: 'theme', icon: 'sun-moon', label: 'Toggle Theme', desc: 'Switch between dark and light mode', shortcut: 'T', action: () => toggleTheme() },
  { id: 'history', icon: 'clock', label: 'Scan History', desc: 'View previous scan results', shortcut: 'H', action: () => toggleHistoryDrawer() },
  { id: 'share', icon: 'link', label: 'Copy Share Link', desc: 'Copy a scannable URL to clipboard', shortcut: '', action: () => copyShareLink() },
  { id: 'search', icon: 'search', label: 'Search Results', desc: 'Search files, deps and findings', shortcut: '/', action: () => toggleSearch() },
  { id: 'print', icon: 'printer', label: 'Print / PDF', desc: 'Print or save as PDF', shortcut: 'P', action: () => printReport() },
  { id: 'badges', icon: 'tag', label: 'Generate Badges', desc: 'Create embeddable SVG shields for README', shortcut: 'B', action: () => openBadgeModal() },
  { id: 'monitor', icon: 'radio', label: 'Monitor Mode', desc: 'Auto-rescan at intervals', shortcut: 'W', action: () => toggleMonitor() },
  { id: 'sound', icon: 'volume-2', label: 'Toggle Sound', desc: 'Enable/disable sound effects', shortcut: 'S', action: () => toggleSound() },
  { id: 'settings', icon: 'settings', label: 'Settings', desc: 'Customize PINGER preferences', shortcut: ',', action: () => openSettings() },
  { id: 'qr-share', icon: 'qr-code', label: 'QR Code Share', desc: 'Generate QR code for scan link', shortcut: 'Q', action: () => openQRModal() },
  { id: 'tour', icon: 'graduation-cap', label: 'Guided Tour', desc: 'Interactive walkthrough of features', shortcut: 'G', action: () => startTour() },
  { id: 'clear-history', icon: 'trash-2', label: 'Clear History', desc: 'Remove all saved scans', shortcut: '', action: () => clearHistory() },
];

function toggleCmdPalette() {
  const ov = document.getElementById('cmdPaletteOverlay');
  if (!ov) return;
  ov.classList.contains('active') ? closeCmdPalette() : openCmdPalette();
}
function openCmdPalette() {
  const ov = document.getElementById('cmdPaletteOverlay');
  if (!ov) return;
  ov.classList.add('active');
  const inp = document.getElementById('cmdInput');
  if (inp) { inp.value = ''; inp.focus(); }
  renderCommands(COMMANDS);
}
function closeCmdPalette() { document.getElementById('cmdPaletteOverlay')?.classList.remove('active'); }

function renderCommands(cmds) {
  const list = document.getElementById('cmdList');
  if (!list) return;
  list.innerHTML = cmds.map(c => `
    <div class="cmd-item" data-id="${c.id}">
      <span class="cmd-icon">${icon(c.icon, 16)}</span>
      <div class="cmd-info"><div class="cmd-label">${c.label}</div><div class="cmd-desc">${c.desc}</div></div>
      ${c.shortcut ? `<kbd class="cmd-kbd">${c.shortcut}</kbd>` : ''}
    </div>
  `).join('');
  list.querySelectorAll('.cmd-item').forEach(el => {
    el.addEventListener('click', () => {
      const cmd = cmds.find(c => c.id === el.dataset.id);
      if (cmd) { closeCmdPalette(); cmd.action(); }
    });
  });
}
function filterCommands() {
  const q = document.getElementById('cmdInput')?.value.toLowerCase() || '';
  renderCommands(COMMANDS.filter(c => c.label.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)));
}

// ── Tab Switching ─────────────────────────────────────

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelector(`[data-tab="${tabName}"]`)?.classList.add('active');
  document.getElementById('tab-' + tabName)?.classList.add('active');
  if (tabName === 'viz' && scanResult) setTimeout(() => renderAllCharts(scanResult), 80);
  if (tabName === 'git' && scanResult) {
    setTimeout(() => initGource(scanResult), 80);
    setTimeout(() => renderCommitTimeline(scanResult), 150);
    setTimeout(() => renderCommitIntelligence(scanResult), 100);
  }
  if (tabName === 'security') setTimeout(animateBars, 80);
}

// ── Repo URL Expansion (GitHub, Bitbucket, GitLab) ───

function expandRepoUrl(input) {
  const s = input.trim();
  if (s.startsWith('http://') || s.startsWith('https://')) return s;  // already a full URL
  // Shorthand prefixes: bb:workspace/repo → Bitbucket, gl:user/repo → GitLab
  if (s.startsWith('bb:')) return 'https://bitbucket.org/' + s.slice(3);
  if (s.startsWith('gl:')) return 'https://gitlab.com/' + s.slice(3);
  if (s.startsWith('gh:')) return 'https://github.com/' + s.slice(3);
  // Default: assume GitHub for bare owner/repo
  return 'https://github.com/' + s;
}

function detectProvider(url) {
  if (url.includes('bitbucket.org')) return 'bitbucket';
  if (url.includes('gitlab.com')) return 'gitlab';
  return 'github';
}

function providerIcon(provider) {
  switch (provider) {
    case 'bitbucket': return icon('anchor', 14);  // Bitbucket
    case 'gitlab': return icon('gitlab', 14) || icon('hexagon', 14);
    default: return icon('github', 14);
  }
}

function providerLabel(provider) {
  switch (provider) {
    case 'bitbucket': return 'Bitbucket';
    case 'gitlab': return 'GitLab';
    default: return 'GitHub';
  }
}

// ── Scan Flow (WebSocket + HTTP Fallback) ─────────────

async function startScan() {
  const urlInput = document.getElementById('repoInput').value.trim();
  if (!urlInput) { toast('Enter a repository URL first', 'warning'); return; }

  let url = expandRepoUrl(urlInput);

  const btn = document.getElementById('scanBtn');
  btn.disabled = true;

  const overlay = document.getElementById('scanOverlay');
  const log = document.getElementById('scannerLog');
  const statusText = document.getElementById('scannerText');
  const progressBar = document.getElementById('scanProgressBar');
  overlay.classList.add('active');
  log.innerHTML = '';
  if (progressBar) progressBar.style.width = '0%';

  initScanParticles();
  addLog('Connecting to PINGER agent...', 'info');
  playSound('scan');

  const wsUrl = `ws://${location.host}/api/scan/ws?url=${encodeURIComponent(url)}`;

  try {
    const result = await scanViaWebSocket(wsUrl, statusText, progressBar);
    handleScanSuccess(result, btn, overlay);
  } catch (wsErr) {
    console.warn('[ws] WebSocket failed, falling back to HTTP:', wsErr.message);
    addLog('WebSocket unavailable, using HTTP...', 'warn');
    try {
      const result = await scanViaHTTP(url, statusText, progressBar);
      handleScanSuccess(result, btn, overlay);
    } catch (httpErr) {
      addLog(`${httpErr.message}`, 'err');
      statusText.textContent = 'Scan failed';
      toast(httpErr.message, 'error');
      setTimeout(() => { overlay.classList.remove('active'); btn.disabled = false; }, 2000);
    }
  }
}

function scanViaWebSocket(wsUrl, statusText, progressBar) {
  return new Promise((resolve, reject) => {
    let ws;
    try { ws = new WebSocket(wsUrl); } catch (e) { reject(e); return; }
    const timeout = setTimeout(() => { ws.close(); reject(new Error('WebSocket timeout')); }, 300000);

    ws.onopen = () => {
      addLog('Connected via WebSocket (real-time mode)', 'ok');
      statusText.textContent = 'Connected — starting scan...';
    };
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'status' || msg.type === 'progress') {
          const pct = Math.round((msg.step / msg.total) * 100);
          if (progressBar) progressBar.style.width = pct + '%';
          statusText.textContent = msg.message.replace(/\s+/g, ' ').trim();
          const clean = msg.message.replace(/[┃━]|\.{3,}/g, '').replace(/\s+/g, ' ').trim();
          if (clean.length > 5) addLog(clean, clean.includes('✓') || clean.includes('done') ? 'ok' : clean.includes('warn') || clean.includes('warning') ? 'warn' : 'info');
        }
        if (msg.type === 'result') { clearTimeout(timeout); resolve(msg.data); }
        if (msg.type === 'error') { clearTimeout(timeout); reject(new Error(msg.message)); }
      } catch (e) { /* non-JSON like "pong" */ }
    };
    ws.onerror = () => { clearTimeout(timeout); reject(new Error('WebSocket connection failed')); };
    ws.onclose = (evt) => { clearTimeout(timeout); if (!evt.wasClean && evt.code !== 1000) reject(new Error('WebSocket closed unexpectedly')); };
  });
}

function scanViaHTTP(url, statusText, progressBar) {
  return new Promise(async (resolve, reject) => {
    const statuses = [
      'Cloning repository...', 'Scanning file tree...', 'Detecting versions...',
      'Extracting dependencies...', 'Security scanning...', 'Architecture detection...',
      'Quality analysis...', 'Computing health score...', 'AI analysis...', 'Building report...',
    ];
    let si = 0;
    const iv = setInterval(() => {
      if (si < statuses.length) {
        statusText.textContent = statuses[si];
        if (progressBar) progressBar.style.width = ((si + 1) / statuses.length * 90) + '%';
        addLog(`${statuses[si]}`, 'info');
        si++;
      }
    }, 3000);
    try {
      const response = await fetch('/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
      clearInterval(iv);
      const data = await response.json();
      if (!data.ok) reject(new Error(data.error));
      else resolve(data.data);
    } catch (err) { clearInterval(iv); reject(err); }
  });
}

function handleScanSuccess(result, btn, overlay) {
  normalizeResult(result);
  scanResult = result;
  addLog(`Repository: ${result.repo.full_name} (${providerLabel(detectProvider(result.repo.url || ''))})`, 'ok');
  addLog(`${result.manifest.total_files.toLocaleString()} files • ${result.manifest.total_lines.toLocaleString()} lines`, 'ok');
  addLog(`Health: ${result.analysis.health.grade} (${result.analysis.health.total}/100)`, 'ok');
  addLog(`Security: ${result.analysis.security.grade} (${result.analysis.security.score}/100)`, 'ok');
  if (result.analysis.ai_insights?.enabled) addLog(`AI: ${result.analysis.ai_insights.success_count}/${result.analysis.ai_insights.total_sections} sections`, 'ok');
  addLog('SCAN COMPLETE', 'ok');
  document.getElementById('scannerText').textContent = 'Report ready!';
  const pb = document.getElementById('scanProgressBar');
  if (pb) pb.style.width = '100%';
  saveToHistory(result);
  toast(`Scan complete — ${result.repo.full_name}`, 'success');
  playSound('complete');
  announce(`Scan complete for ${result.repo.full_name}. Health score: ${result.analysis.health.total} out of 100.`);
  setTimeout(() => {
    // Phase 5F: Animated page transition
    overlay.classList.add('fade-out');
    setTimeout(() => {
      overlay.classList.remove('active', 'fade-out');
      const hero = document.getElementById('hero');
      hero.classList.add('exiting');
      setTimeout(() => {
        hero.style.display = 'none';
        hero.classList.remove('exiting');
        const dash = document.getElementById('dashboard');
        // Phase 5F: Show skeleton first, then render
        showSkeleton();
        dash.classList.add('active', 'entering');
        requestAnimationFrame(() => {
          dash.classList.remove('entering');
          dash.classList.add('entered');
          setTimeout(() => {
            hideSkeleton();
            renderDashboard(result);
            dash.classList.remove('entered');
          }, 400);
        });
      }, 300);
    }, 400);
    btn.disabled = false;
  }, 700);
}

function addLog(text, cls) {
  const log = document.getElementById('scannerLog');
  const line = document.createElement('div');
  line.className = 'log-line';
  line.innerHTML = `<span class="${cls}">${text}</span>`;
  log.appendChild(line);
  log.scrollTop = log.scrollHeight;
}

function resetScan() {
  scanResult = null;
  document.getElementById('dashboard').classList.remove('active');
  document.getElementById('hero').style.display = 'flex';
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  document.querySelector('[data-tab="overview"]').classList.add('active');
  document.getElementById('tab-overview').classList.add('active');
  ['langDonut', 'treemapChart', 'sunburstChart', 'commitTimeline', 'depGalaxy', 'codeDNA', 'healthWaterfall', 'complexityHeatmap', 'contribFlame'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  });
  chartsRendered = false;
  if (typeof gourceAnim !== 'undefined' && gourceAnim) cancelAnimationFrame(gourceAnim);
  toast('Ready for a new scan', 'info', 1500);
}

// ── Scan History (localStorage) ───────────────────────

function saveToHistory(result) {
  const entry = {
    id: Date.now(),
    repo: result.repo.full_name,
    url: result.repo.url,
    provider: detectProvider(result.repo.url || ''),
    scannedAt: result.scanned_at || new Date().toISOString(),
    duration: result.scan_duration_ms,
    grade: result.analysis.health.grade,
    gradeEmoji: result.analysis.health.grade_emoji,
    score: result.analysis.health.total,
    files: result.manifest.total_files,
    lines: result.manifest.total_lines,
    lang: result.manifest.primary_language,
    secGrade: result.analysis.security.grade,
    secScore: result.analysis.security.score,
    deps: result.dependency_report.total,
    arch: result.analysis.architecture.pattern,
    hasAI: result.analysis.ai_insights?.enabled || false,
    _data: result,
  };
  scanHistory.unshift(entry);
  if (scanHistory.length > 20) scanHistory = scanHistory.slice(0, 20);
  try {
    localStorage.setItem('pinger_history', JSON.stringify(scanHistory));
  } catch (e) {
    scanHistory.forEach((h, i) => { if (i > 3) delete h._data; });
    try { localStorage.setItem('pinger_history', JSON.stringify(scanHistory)); } catch (_) { }
  }
  updateHistoryBadge();
}

function updateHistoryBadge() {
  const badge = document.getElementById('historyBadge');
  if (!badge) return;
  badge.textContent = scanHistory.length || '';
  badge.style.display = scanHistory.length ? '' : 'none';
}

function toggleHistoryDrawer() {
  const d = document.getElementById('historyDrawer');
  if (!d) return;
  d.classList.toggle('active');
  if (d.classList.contains('active')) renderHistoryList();
}
function closeHistoryDrawer() { document.getElementById('historyDrawer')?.classList.remove('active'); }

function renderHistoryList() {
  const list = document.getElementById('historyList');
  if (!list) return;
  if (!scanHistory.length) { list.innerHTML = '<div class="history-empty">No scans yet — go scan something!</div>'; return; }
  list.innerHTML = scanHistory.map(h => {
    const gc = GRADE_COLORS[h.grade] || '#888';
    return `<div class="history-item" data-id="${h.id}">
      <div class="hi-top"><span class="hi-grade" style="color:${gc}">${h.grade}</span><span class="hi-score">${h.score}/100</span></div>
      <div class="hi-repo">${providerIcon(h.provider || 'github')} ${esc(h.repo)}</div>
      <div class="hi-meta">${h.lang || '?'} • ${(h.files || 0).toLocaleString()} files • ${timeAgo(h.scannedAt)}</div>
      <div class="hi-actions">
        ${h._data ? `<button class="hi-btn hi-view" title="View Report">${icon('bar-chart-3', 14)} View</button>` : `<button class="hi-btn hi-rescan" title="Re-scan">${icon('refresh-cw', 14)} Re-scan</button>`}
        <button class="hi-btn hi-del" title="Remove">${icon('trash-2', 14)}</button>
      </div>
    </div>`;
  }).join('');
  list.querySelectorAll('.hi-view').forEach(b => b.addEventListener('click', e => {
    const id = +e.target.closest('.history-item').dataset.id;
    const entry = scanHistory.find(h => h.id === id);
    if (entry?._data) {
      normalizeResult(entry._data);
      scanResult = entry._data; closeHistoryDrawer();
      document.getElementById('hero').style.display = 'none';
      document.getElementById('dashboard').classList.add('active');
      chartsRendered = false;
      renderDashboard(scanResult);
      toast(`Loaded: ${entry.repo}`, 'success', 2000);
    }
  }));
  list.querySelectorAll('.hi-rescan').forEach(b => b.addEventListener('click', e => {
    const id = +e.target.closest('.history-item').dataset.id;
    const entry = scanHistory.find(h => h.id === id);
    if (entry) { closeHistoryDrawer(); document.getElementById('repoInput').value = entry.url; startScan(); }
  }));
  list.querySelectorAll('.hi-del').forEach(b => b.addEventListener('click', e => {
    const id = +e.target.closest('.history-item').dataset.id;
    scanHistory = scanHistory.filter(h => h.id !== id);
    localStorage.setItem('pinger_history', JSON.stringify(scanHistory));
    updateHistoryBadge(); renderHistoryList();
    toast('Scan removed from history', 'info', 1500);
  }));
}

function clearHistory() {
  scanHistory = [];
  localStorage.removeItem('pinger_history');
  updateHistoryBadge();
  toast('History cleared', 'success', 1500);
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

// ── Export Functions ───────────────────────────────────

function exportJSON() {
  if (!scanResult) { toast('No scan data to export', 'warning'); return; }
  const blob = new Blob([JSON.stringify(scanResult, null, 2)], { type: 'application/json' });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u; a.download = `pinger-${scanResult.repo.full_name.replace('/', '-')}.json`;
  a.click(); URL.revokeObjectURL(u);
  toast('JSON exported!', 'success', 2000);
}

function exportStandaloneHTML() {
  if (!scanResult) { toast('No scan data to export', 'warning'); return; }
  toast('Generating HTML report...', 'info', 2000);
  setTimeout(() => _buildStandaloneHTML(), 100);
}

function _buildStandaloneHTML() {
  const r = scanResult;
  const health = r.analysis.health;
  const sec = r.analysis.security;
  const arch = r.analysis.architecture;
  const q = r.analysis.quality;
  const ai = r.analysis.ai_insights;
  const gradeColor = GRADE_COLORS[health.grade] || '#888';

  const fwHtml = (arch.frameworks || []).map(f =>
    `<span style="display:inline-flex;gap:4px;align-items:center;padding:4px 10px;background:rgba(238,96,24,.08);border-radius:6px;font-size:11px">${icon('box', 12)} ${esc(f.name)} <span style="color:#888">${Math.round(f.confidence * 100)}%</span></span>`
  ).join(' ');

  const depsHtml = (r.dependency_report.dependencies || []).slice(0, 40).map(d =>
    `<tr><td>${icon('package', 12)}</td><td style="font-family:monospace">${esc(d.name)}</td><td style="color:#888">${esc(d.display_version)}</td><td>${d.scope}</td></tr>`
  ).join('');

  const findingsHtml = (sec.findings || []).map(f => {
    const icon = f.severity === 'critical' ? '&#9679;' : f.severity === 'high' ? '&#9679;' : f.severity === 'medium' ? '&#9679;' : '&#9679;';
    return `<div style="padding:10px 14px;margin:6px 0;border-left:3px solid ${f.severity === 'critical' ? '#d63031' : f.severity === 'high' ? '#e17055' : f.severity === 'medium' ? '#fdcb6e' : '#06b6d4'};background:rgba(255,255,255,.02);border-radius:4px"><div style="font-weight:600;font-size:12px"><span style="color:${f.severity === 'critical' ? '#d63031' : f.severity === 'high' ? '#e17055' : f.severity === 'medium' ? '#fdcb6e' : '#06b6d4'}">${icon}</span> ${esc(f.title)}</div><div style="font-size:11px;color:#888;margin-top:3px">${esc(f.description)}</div></div>`;
  }).join('');

  let aiHtml = '';
  if (ai?.enabled && ai?.has_content) {
    const sections = [
      { title: 'Summary', content: ai.summary, color: '#22c55e' },
      { title: 'Architecture', content: ai.architecture_narrative, color: '#06b6d4' },
      { title: 'Risk Assessment', content: ai.risk_assessment, color: '#fdcb6e' },
      { title: 'Recommendations', content: ai.recommendations, color: '#22c55e' },
      { title: 'The Roast', content: ai.roast, color: '#d63031' },
    ];
    aiHtml = sections.filter(s => s.content).map(s =>
      `<div style="padding:16px;margin:12px 0;border-left:3px solid ${s.color};background:rgba(255,255,255,.02);border-radius:4px"><div style="font-weight:700;margin-bottom:8px;font-size:13px">${s.title}</div><div style="font-size:12px;color:#a0a0b0;line-height:1.8;white-space:pre-wrap">${esc(s.content)}</div></div>`
    ).join('');
  }

  const langs = r.manifest.languages || {};
  const langEntries = Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 15);
  const langHtml = langEntries.map(([lang, count]) =>
    `<tr><td><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${langColor(lang)};margin-right:6px"></span>${lang}</td><td style="text-align:right;font-family:monospace">${count}</td></tr>`
  ).join('');

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>PINGER Report — ${esc(r.repo.full_name)}</title>
<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:'Inter',-apple-system,sans-serif;background:#000000;color:#ffffff;line-height:1.5;padding:30px 20px}.container{max-width:900px;margin:0 auto}.header{text-align:center;margin-bottom:30px;padding:30px;border:1px solid #1a1a1a;border-radius:14px;background:#0a0a0a}.header h1{font-size:28px;font-weight:900;background:linear-gradient(135deg,#ee6018,#22c55e);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:6px}.header .repo{font-family:monospace;font-size:13px;color:#999999;margin-bottom:4px}.header .meta{font-size:11px;color:#555555}.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin:20px 0}.card{background:#0a0a0a;border:1px solid #1a1a1a;border-radius:12px;padding:18px;text-align:center}.card .value{font-size:28px;font-weight:800;margin:6px 0}.card .label{font-size:11px;color:#999999;text-transform:uppercase;letter-spacing:.5px}.card .sub{font-size:10px;color:#555555;margin-top:3px}.section{background:#0a0a0a;border:1px solid #1a1a1a;border-radius:12px;padding:20px;margin:16px 0}.section h2{font-size:14px;font-weight:700;margin-bottom:14px;display:flex;align-items:center;gap:8px}.section h2 .badge{font-size:10px;padding:2px 8px;border-radius:100px;background:rgba(238,96,24,.1);color:#ee6018}table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:7px 10px;text-align:left;border-bottom:1px solid rgba(30,30,53,.5)}th{color:#555555;font-size:10px;text-transform:uppercase;letter-spacing:1px}.footer{text-align:center;padding:30px;font-size:11px;color:#555555;margin-top:30px}@media(max-width:700px){.cards{grid-template-columns:1fr 1fr}}</style></head>
<body><div class="container">
<div class="header"><h1>PINGER</h1><div class="repo">${esc(r.repo.full_name)}</div><div class="meta">${r.manifest.primary_language} • ${r.manifest.total_files.toLocaleString()} files • ${r.manifest.total_lines.toLocaleString()} lines • Scanned ${r.scanned_at ? new Date(r.scanned_at).toLocaleString() : 'now'}</div></div>
<div class="cards">
<div class="card"><div class="label">Health</div><div class="value" style="color:${gradeColor}">${health.grade_emoji} ${health.total}</div><div class="sub">Grade: ${health.grade}</div></div>
<div class="card"><div class="label">Files</div><div class="value">${r.manifest.total_files.toLocaleString()}</div><div class="sub">${r.manifest.total_dirs} dirs • ${r.manifest.total_size_mb} MB</div></div>
<div class="card"><div class="label">Security</div><div class="value" style="color:${sec.score >= 80 ? '#22c55e' : sec.score >= 60 ? '#fdcb6e' : '#d63031'}">${sec.grade}</div><div class="sub">${sec.score}/100</div></div>
<div class="card"><div class="label">Dependencies</div><div class="value">${r.dependency_report.total}</div><div class="sub">${Math.round(r.dependency_report.pinned_ratio * 100)}% pinned</div></div></div>
<div class="section"><h2>Architecture <span class="badge">${esc(arch.pattern)}</span></h2>${arch.description ? `<p style="font-size:12px;color:#999999;margin-bottom:12px">${esc(arch.description)}</p>` : ''}${fwHtml ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${fwHtml}</div>` : ''}</div>
<div class="section"><h2>Languages <span class="badge">${langEntries.length} detected</span></h2><table>${langHtml}</table></div>
<div class="section"><h2>Dependencies <span class="badge">${r.dependency_report.total} total</span></h2><table><tr><th></th><th>Package</th><th>Version</th><th>Scope</th></tr>${depsHtml}</table></div>
<div class="section"><h2>Security <span class="badge">${sec.grade}</span></h2><div style="display:flex;gap:20px;font-size:12px;margin-bottom:12px;flex-wrap:wrap"><span>Critical: <b>${sec.critical_count}</b></span><span>High: <b>${sec.high_count}</b></span><span>Medium: <b>${sec.medium_count}</b></span><span>Low: <b>${sec.low_count}</b></span></div>${findingsHtml || '<div style="color:#555555;font-size:12px">No security findings</div>'}</div>
<div class="section"><h2>Code Quality <span class="badge">${q.quality_score}/100</span></h2><div style="display:flex;gap:20px;font-size:12px;flex-wrap:wrap"><span>Test Ratio: <b>${Math.round(q.test_ratio * 100)}%</b></span><span>Doc Ratio: <b>${Math.round(q.doc_ratio * 100)}%</b></span>${q.has_linter ? '<span>Linter</span>' : ''}${q.has_formatter ? '<span>Formatter</span>' : ''}${q.has_type_checking ? '<span>Type Checking</span>' : ''}</div></div>
${aiHtml ? `<div class="section"><h2>AI Insights</h2>${aiHtml}</div>` : ''}
<div class="footer">Generated by PINGER v${r.pinger_version} — Codebase Intelligence Agent<br><span style="font-size:10px">Powered by Cerebras AI • D3.js • Bun + Hono</span></div>
</div></body></html>`;

  const blob = new Blob([html], { type: 'text/html' });
  const dlUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = dlUrl; a.download = `pinger-report-${r.repo.full_name.replace('/', '-')}.html`;
  a.click(); URL.revokeObjectURL(dlUrl);
  toast('HTML report exported!', 'success', 2500);
}

// ── Particle Scanner ──────────────────────────────────

function initScanParticles() {
  const c = document.getElementById('scanCanvas');
  const ctx = c.getContext('2d');
  scanParticles = [];
  for (let i = 0; i < 60; i++) {
    scanParticles.push({
      x: 200, y: 200,
      vx: (Math.random() - .5) * 3, vy: (Math.random() - .5) * 3,
      r: Math.random() * 2 + 1, a: Math.random(),
      color: ['#ee6018', '#06b6d4', '#ee6018', '#22c55e'][Math.floor(Math.random() * 4)],
    });
  }
  function draw() {
    ctx.clearRect(0, 0, 400, 400);
    scanParticles.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      const dx = 200 - p.x, dy = 200 - p.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > 150) { p.vx += dx * .002; p.vy += dy * .002; }
      p.vx *= .99; p.vy *= .99;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = p.color; ctx.globalAlpha = p.a * .6; ctx.fill(); ctx.globalAlpha = 1;
    });
    if (document.getElementById('scanOverlay').classList.contains('active')) requestAnimationFrame(draw);
  }
  draw();
}

// ── Dashboard Render ──────────────────────────────────

function renderDashboard(r) {
  renderTopBar(r);
  renderScoreCards(r);
  renderOverviewTab(r);
  renderSecurityTab(r);
  renderAITab(r);
  renderFileTree(r);
  renderDataTable(r);
  renderStatsTicker(r);
  renderInsightsSummary(r);
  renderPerfPulse(r);
  // Celebration effect for high scores
  if (r.analysis.health.total >= 80) {
    setTimeout(() => triggerCelebration(), 800);
  }
  // Hide comparison view when rendering fresh
  const cv = document.getElementById('compareView');
  if (cv) cv.style.display = 'none';

  // Re-initialize Lucide icons in dynamic content
  refreshIcons();
}

// ── Top Bar ───────────────────────────────────────────

function renderTopBar(r) {
  const provider = detectProvider(r.repo.url || '');
  document.getElementById('dashRepo').innerHTML =
    `<span class="provider-badge">${providerIcon(provider)} ${providerLabel(provider)}</span> ${esc(r.repo.full_name)}`;
  const elapsed = r.scan_duration_ms < 1000
    ? `${Math.round(r.scan_duration_ms)}ms`
    : `${(r.scan_duration_ms / 1000).toFixed(1)}s`;
  const branchInfo = r.repo.branch ? ` • ${r.repo.branch}` : '';
  document.getElementById('dashMeta').textContent =
    `${r.manifest.primary_language} • ${elapsed}${branchInfo} • v${r.pinger_version}`;
}

// ── Score Cards ───────────────────────────────────────

function renderScoreCards(r) {
  const health = r.analysis.health;
  const gradeColor = GRADE_COLORS[health.grade] || '#888';
  const sec = r.analysis.security;
  const qual = r.analysis.quality;
  const cards = document.getElementById('scoreCards');

  // Build sparkline SVG helper
  function miniBar(values, colors, w = 100, h = 16) {
    const max = Math.max(...values.map(v => v.val), 1);
    const barW = Math.max(2, (w - (values.length - 1) * 2) / values.length);
    let svg = `<svg class="sparkline-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`;
    values.forEach((v, i) => {
      const bh = Math.max(1, (v.val / max) * h);
      const x = i * (barW + 2);
      svg += `<rect x="${x}" y="${h - bh}" width="${barW}" height="${bh}" rx="1" fill="${colors[i % colors.length]}" opacity="0.7"><title>${v.label}: ${v.val}</title></rect>`;
    });
    svg += '</svg>';
    return svg;
  }

  // Sparkline data
  const healthSparkData = [
    { label: 'Security', val: sec.score },
    { label: 'Quality', val: qual.quality_score },
    { label: 'Health', val: health.total },
  ];
  const healthSparkColors = ['#06b6d4', '#fdcb6e', '#ee6018'];

  const langEntries = Object.entries(r.manifest.languages || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const langSparkData = langEntries.map(([l, c]) => ({ label: l, val: c }));
  const langSparkColors = langEntries.map(([l]) => langColor(l));

  const depEco = {};
  (r.dependency_report.dependencies || []).forEach(d => {
    const eco = d.ecosystem || 'unknown';
    depEco[eco] = (depEco[eco] || 0) + 1;
  });
  const depSparkData = Object.entries(depEco).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([e, c]) => ({ label: e, val: c }));
  const depSparkColors = ['#cb3837', '#3776ab', '#dea584', '#00add8', '#cc342d', '#777bb4'];

  cards.innerHTML = `
    <div class="score-card" style="box-shadow:0 0 25px rgba(238,96,24,.08)">
      <div class="sc-header"><span class="sc-label">Health Score</span><span class="sc-icon">${icon('heart-pulse', 20)}</span></div>
      <div class="sc-value" style="color:${gradeColor}">
        <span class="counter" data-target="${health.total}">0</span><span class="sc-sub">/100</span>
      </div>
      <div class="sc-detail">Grade: ${health.grade}</div>
      <div class="sparkline-wrap">${miniBar(healthSparkData, healthSparkColors)}<span class="sparkline-label">S/Q/H</span></div>
    </div>
    <div class="score-card">
      <div class="sc-header"><span class="sc-label">Total Files</span><span class="sc-icon">${icon('folder', 20)}</span></div>
      <div class="sc-value"><span class="counter" data-target="${r.manifest.total_files}">0</span></div>
      <div class="sc-detail">across ${r.manifest.total_dirs.toLocaleString()} directories • ${r.manifest.total_size_mb} MB</div>
      <div class="sparkline-wrap">${langSparkData.length ? miniBar(langSparkData, langSparkColors) : ''}<span class="sparkline-label">langs</span></div>
    </div>
    <div class="score-card">
      <div class="sc-header"><span class="sc-label">Lines of Code</span><span class="sc-icon">${icon('file-code', 20)}</span></div>
      <div class="sc-value"><span class="counter" data-target="${r.manifest.total_lines}">0</span></div>
      <div class="sc-detail">${r.manifest.primary_language} primary</div>
      <div class="sparkline-wrap">
        <div class="sparkline-bar"><div class="sparkline-fill" data-width="${Math.min(100, Math.round(qual.test_ratio * 500))}" style="background:var(--accent-green)"></div></div>
        <span class="sparkline-label">${Math.round(qual.test_ratio * 100)}% tests</span>
      </div>
    </div>
    <div class="score-card">
      <div class="sc-header"><span class="sc-label">Dependencies</span><span class="sc-icon">${icon('package', 20)}</span></div>
      <div class="sc-value"><span class="counter" data-target="${r.dependency_report.total}">0</span></div>
      <div class="sc-detail">${Math.round(r.dependency_report.pinned_ratio * 100)}% pinned</div>
      <div class="sparkline-wrap">${depSparkData.length ? miniBar(depSparkData, depSparkColors) : ''}<span class="sparkline-label">ecosystems</span></div>
    </div>
  `;
  animateCounters();
  // Animate sparkline bars
  setTimeout(() => {
    document.querySelectorAll('.sparkline-fill[data-width]').forEach(el => {
      el.style.width = el.dataset.width + '%';
    });
  }, 200);
}

// ── Counter Animation ─────────────────────────────────

function animateCounters() {
  document.querySelectorAll('.counter').forEach(el => {
    const target = +el.dataset.target;
    let current = 0;
    const step = target / 50;
    const timer = setInterval(() => {
      current += step;
      if (current >= target) {
        el.textContent = target.toLocaleString();
        clearInterval(timer);
      } else {
        el.textContent = Math.floor(current).toLocaleString();
      }
    }, 25);
  });
}

function animateBars() {
  document.querySelectorAll('.q-fill').forEach(b => { b.style.width = b.dataset.width + '%'; });
}

// ── Overview Tab ──────────────────────────────────────

function renderOverviewTab(r) {
  renderTechStack(r);
  renderVersionMatrix(r);
  renderStackIntelligence(r);
  renderArchitecture(r);
  renderDependencies(r);
}

// Tech Stack (frameworks)
function renderTechStack(r) {
  const frameworks = r.analysis.architecture.frameworks || [];
  document.getElementById('fwCount').textContent = `${frameworks.length} detected`;

  const grid = document.getElementById('techGrid');
  if (!frameworks.length) {
    grid.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:10px">No frameworks detected</div>';
    return;
  }
  grid.innerHTML = frameworks.map(fw => `
    <div class="tech-item">
      <div class="t-icon" style="background:rgba(238,96,24,.08)">${icon('box', 16)}</div>
      <div class="t-info">
        <div class="t-name">${esc(fw.name)}</div>
        <div class="t-ver">${esc(fw.category)}</div>
      </div>
      <span class="t-status ok">${Math.round(fw.confidence * 100)}%</span>
    </div>
  `).join('');
}

// ── Latest stable versions (comprehensive map) ──────
const LATEST_VERSIONS = {
  // Languages
  'Python': '3.13.2',
  'JavaScript': 'ES2024',
  'TypeScript': '5.7.3',
  'Go': '1.23.6',
  'Rust': '1.84.1',
  'Java': '23',
  'Kotlin': '2.1.0',
  'C': 'C23',
  'C++': 'C++23',
  'C#': '12.0',
  'Swift': '6.0.3',
  'Ruby': '3.4.2',
  'PHP': '8.4.4',
  'Perl': '5.40.0',
  'Lua': '5.4.7',
  'Scala': '3.6.3',
  'Dart': '3.6.1',
  'Elixir': '1.18.2',
  'Haskell': '9.12.1',
  'R': '4.4.2',
  'Julia': '1.11.3',
  'Objective-C': '2.0',
  'Zig': '0.14.0',
  // Shells
  'Shell': 'Bash 5.2',
  'PowerShell': '7.5.0',
  // Web & Markup
  'HTML': 'HTML5',
  'CSS': 'CSS4',
  'SCSS': 'Dart Sass 1.83',
  'Less': '4.2.1',
  // Data & Config
  'SQL': 'SQL:2023',
  'JSON': 'RFC 8259',
  'YAML': '1.2',
  'TOML': '1.0.0',
  'XML': '1.1',
  'Markdown': 'CommonMark',
  'Makefile': 'GNU Make 4.4',
  // Containers
  'Dockerfile': '27.5.1',
  'Docker': '27.5.1',
  // Runtimes
  'Node.js': '22.14.0',
};

const LANG_EMOJI = {
  'Python': '🐍', 'JavaScript': '🟨', 'TypeScript': '🔷', 'Go': '🔵',
  'Rust': '🦀', 'Java': '☕', 'Kotlin': '🟣', 'C': '🔧', 'C++': '⚙️',
  'C#': '🟢', 'Swift': '🍎', 'Ruby': '💎', 'PHP': '🐘', 'Perl': '🐪',
  'Lua': '🌙', 'Scala': '🔴', 'Dart': '🎯', 'Elixir': '💜', 'Haskell': '🟰',
  'R': '📊', 'Julia': '🟢', 'Objective-C': '🍎', 'Zig': '⚡',
  'Shell': '🖥️', 'PowerShell': '💙', 'HTML': '🌐', 'CSS': '🎨',
  'SCSS': '🎨', 'Less': '🎨', 'SQL': '🗄️', 'JSON': '📋', 'YAML': '📄',
  'TOML': '📄', 'XML': '📜', 'Markdown': '📝', 'Makefile': '🔨',
  'Dockerfile': '🐳', 'Docker': '🐳', 'Node.js': '⬡',
};

// ── Version Intelligence (Full-Scale) ─────────────────
function renderVersionMatrix(r) {
  const container = document.getElementById('versionMatrix');
  const badge = document.getElementById('versionBadge');
  if (!container) return;

  // 1. Get ALL languages from manifest (source of truth)
  const manifestLangs = r.manifest?.languages_full || [];

  // 2. Get version sources from config files
  const versionSources = r.version_report?.sources || [];
  const versionByLang = {};
  versionSources.forEach(s => {
    if (!versionByLang[s.language]) versionByLang[s.language] = [];
    versionByLang[s.language].push(s);
  });

  // 3. Get frameworks
  const frameworks = r.analysis?.architecture?.frameworks || [];
  const frameworksByLang = {};
  frameworks.forEach(f => {
    // Map framework category to language
    const lang = _frameworkToLanguage(f);
    if (!frameworksByLang[lang]) frameworksByLang[lang] = [];
    frameworksByLang[lang].push(f);
  });

  // 4. Build unified tech stack entries
  const techStack = [];
  const seenLangs = new Set();

  // First: add all manifest languages (main source)
  for (const lang of manifestLangs) {
    const name = lang.language;
    if (!name || name === 'Unknown' || name === 'Other') continue;
    seenLangs.add(name);

    const vSources = versionByLang[name] || versionByLang[_langAlias(name)] || [];
    const fws = frameworksByLang[name] || [];

    // Best detected version
    let detectedVersion = '—';
    let sourceFiles = [];
    if (vSources.length > 0) {
      const concrete = vSources.filter(s => !s.is_range);
      const best = concrete.length > 0 ? concrete[0] : vSources[0];
      detectedVersion = best.normalized || best.raw_value;
      sourceFiles = vSources.map(s => ({ file: s.source_file, value: s.raw_value }));
    }

    techStack.push({
      name,
      emoji: LANG_EMOJI[name] || lang.color ? '' : '📦',
      color: lang.color || '#888',
      fileCount: lang.file_count,
      lineCount: lang.line_count,
      percentage: lang.percentage,
      detectedVersion,
      latestVersion: LATEST_VERSIONS[name] || LATEST_VERSIONS[_langAlias(name)] || '—',
      sourceFiles,
      frameworks: fws,
    });
  }

  // Also add version sources for languages NOT in manifest (e.g. Docker, Node.js)
  for (const lang of Object.keys(versionByLang)) {
    if (seenLangs.has(lang)) continue;
    seenLangs.add(lang);
    const vSources = versionByLang[lang];
    const concrete = vSources.filter(s => !s.is_range);
    const best = concrete.length > 0 ? concrete[0] : vSources[0];

    techStack.push({
      name: lang,
      emoji: LANG_EMOJI[lang] || '📦',
      color: '#888',
      fileCount: 0,
      lineCount: 0,
      percentage: 0,
      detectedVersion: best.normalized || best.raw_value,
      latestVersion: LATEST_VERSIONS[lang] || '—',
      sourceFiles: vSources.map(s => ({ file: s.source_file, value: s.raw_value })),
      frameworks: frameworksByLang[lang] || [],
    });
  }

  // Sort: by percentage descending, then by name
  techStack.sort((a, b) => b.percentage - a.percentage || a.name.localeCompare(b.name));

  if (badge) {
    badge.textContent = `${techStack.length} tech${techStack.length !== 1 ? 's' : ''}`;
  }

  if (techStack.length === 0) {
    container.innerHTML = '<div style="color:#555;font-size:12px;padding:14px;text-align:center">No technologies detected</div>';
    return;
  }

  // 5. Render cards
  let html = '';
  for (const t of techStack) {
    const emoji = t.emoji || LANG_EMOJI[t.name] || '📦';
    const isCurrent = t.detectedVersion !== '—' && t.latestVersion !== '—'
      && _matchesMajorMinor(t.detectedVersion, t.latestVersion);
    const hasVersion = t.detectedVersion !== '—';

    // Stats line
    let statsLine = '';
    if (t.fileCount > 0) {
      statsLine = `${t.fileCount} file${t.fileCount !== 1 ? 's' : ''} • ${t.percentage.toFixed(1)}% of codebase`;
      if (t.lineCount > 0) statsLine += ` • ${(t.lineCount).toLocaleString()} lines`;
    }

    // Framework pills
    let fwHtml = '';
    if (t.frameworks.length > 0) {
      fwHtml = `<div class="vi-frameworks">${t.frameworks.map(f =>
        `<span class="vi-fw-pill">${f.emoji || '🔧'} ${esc(f.name)}</span>`
      ).join('')}</div>`;
    }

    // Source file pills (only if config version detected)
    let sourcesHtml = '';
    if (t.sourceFiles.length > 0) {
      sourcesHtml = `<div class="vi-sources">${t.sourceFiles.map(s =>
        `<span class="vi-source-pill">${esc(s.file)} → ${esc(s.value)}</span>`
      ).join('')}</div>`;
    }

    // Status
    let statusHtml = '';
    if (hasVersion) {
      statusHtml = `<div class="vi-status-row">
        <span class="vi-status-dot ${isCurrent ? 'current' : 'behind'}"></span>
        <span class="vi-status-text">${isCurrent ? 'Up to date' : 'Update available'}</span>
      </div>`;
    } else if (t.latestVersion !== '—') {
      statusHtml = `<div class="vi-status-row">
        <span class="vi-status-dot" style="background:#555"></span>
        <span class="vi-status-text">No config version found</span>
      </div>`;
    }

    html += `
      <div class="vi-card">
        <div class="vi-lang-header">
          <span class="vi-lang-emoji">${emoji}</span>
          <span class="vi-lang-name">${esc(t.name)}</span>
          ${statsLine ? `<span class="vi-lang-stats">${statsLine}</span>` : ''}
        </div>
        <div class="vi-versions">
          <div class="vi-version-box detected">
            <div class="vi-version-label">Detected</div>
            <div class="vi-version-value">${esc(t.detectedVersion)}</div>
          </div>
          <div class="vi-version-box latest">
            <div class="vi-version-label">Latest Stable</div>
            <div class="vi-version-value">${esc(t.latestVersion)}</div>
          </div>
        </div>
        ${statusHtml}
        ${fwHtml}
        ${sourcesHtml}
      </div>`;
  }

  container.innerHTML = html;
}

// ── Stack Intelligence (powered by @specfy/stack-analyser) ──

const SI_TYPE_META = {
  language: { emoji: '🖥️', label: 'Languages', order: 1 },
  runtime: { emoji: '⚡', label: 'Runtimes', order: 2 },
  framework: { emoji: '🔧', label: 'Frameworks & Libraries', order: 3 },
  ui_framework: { emoji: '🎨', label: 'UI Frameworks', order: 4 },
  ui: { emoji: '🎨', label: 'UI Libraries', order: 5 },
  db: { emoji: '🗄️', label: 'Databases', order: 6 },
  orm: { emoji: '📊', label: 'ORMs & Data', order: 7 },
  cloud: { emoji: '☁️', label: 'Cloud & Infrastructure', order: 8 },
  hosting: { emoji: '🌐', label: 'Hosting & Deployment', order: 9 },
  iac: { emoji: '🏗️', label: 'Infrastructure as Code', order: 10 },
  ci: { emoji: '🔄', label: 'CI/CD', order: 11 },
  test: { emoji: '🧪', label: 'Testing', order: 12 },
  linter: { emoji: '📝', label: 'Linters & Formatters', order: 13 },
  tool: { emoji: '🔨', label: 'Tools & Build', order: 14 },
  builder: { emoji: '📦', label: 'Bundlers', order: 15 },
  package_manager: { emoji: '📦', label: 'Package Managers', order: 16 },
  monitoring: { emoji: '📈', label: 'Monitoring & Analytics', order: 17 },
  analytics: { emoji: '📊', label: 'Analytics', order: 18 },
  security: { emoji: '🔐', label: 'Security', order: 19 },
  auth: { emoji: '🔑', label: 'Authentication', order: 20 },
  payment: { emoji: '💳', label: 'Payments', order: 21 },
  messaging: { emoji: '📨', label: 'Messaging & Queues', order: 22 },
  queue: { emoji: '📨', label: 'Queues', order: 23 },
  ai: { emoji: '🤖', label: 'AI & ML', order: 24 },
  cms: { emoji: '📝', label: 'CMS', order: 25 },
  ssg: { emoji: '📄', label: 'Static Site Generators', order: 26 },
  communication: { emoji: '💬', label: 'Communication', order: 27 },
  notification: { emoji: '🔔', label: 'Notifications', order: 28 },
  storage: { emoji: '💾', label: 'Storage', order: 29 },
  network: { emoji: '🌐', label: 'Networking', order: 30 },
  saas: { emoji: '🔗', label: 'SaaS', order: 31 },
  iconset: { emoji: '🎯', label: 'Icon Sets', order: 32 },
  validation: { emoji: '✅', label: 'Validation', order: 33 },
  app: { emoji: '📱', label: 'Applications', order: 34 },
  automation: { emoji: '🤖', label: 'Automation', order: 35 },
  collaboration: { emoji: '🤝', label: 'Collaboration', order: 36 },
  crm: { emoji: '📋', label: 'CRM', order: 37 },
  etl: { emoji: '🔄', label: 'ETL & Data Pipelines', order: 38 },
  maps: { emoji: '🗺️', label: 'Maps', order: 39 },
  api: { emoji: '🔌', label: 'APIs', order: 40 },
};

const SI_ECO_COLORS = {
  npm: '#cb3837', pip: '#3775a9', docker: '#2496ed',
  terraform: '#7b42bc', cargo: '#dea584', go: '#00add8',
  composer: '#885630', gem: '#cc342d', nuget: '#004880',
  maven: '#c71a36', gradle: '#02303a', apt: '#a80030',
};

// Map known tech keys to their type (the analyser flattens this)
const SI_TECH_TYPE_MAP = {
  // Languages
  python: 'language', javascript: 'language', typescript: 'language',
  golang: 'language', rust: 'language', java: 'language', kotlin: 'language',
  swift: 'language', csharp: 'language', cplusplus: 'language', c: 'language',
  php: 'language', ruby: 'language', dart: 'language', elixir: 'language',
  haskell: 'language', lua: 'language', perl: 'language', clojure: 'language',
  scala: 'language', html: 'language', css: 'language', scss: 'language',
  coffeescript: 'language', bash: 'language', powershell: 'language',
  // Runtimes
  nodejs: 'runtime', deno: 'runtime', bunsh: 'runtime',
  // Frameworks
  react: 'framework', nextjs: 'framework', nuxtjs: 'framework',
  angular: 'framework', svelte: 'framework', vuejs: 'framework',
  express: 'framework', fastify: 'framework', honojs: 'framework',
  nestjs: 'framework', django: 'framework', flask: 'framework',
  fastapi: 'framework', laravel: 'framework', rails: 'framework',
  aspnet: 'framework', spring: 'framework', phoenix: 'framework',
  adonisjs: 'framework', blitzjs: 'framework', gatsby: 'framework',
  astro: 'framework', meteorjs: 'framework', koa: 'framework',
  // UI Frameworks
  tailwindcss: 'ui_framework', materialui: 'ui_framework',
  chakraui: 'ui_framework', antd: 'ui_framework', bootstrap: 'ui_framework',
  mantineui: 'ui_framework', daisyui: 'ui_framework', headlessui: 'ui_framework',
  heroui: 'ui_framework', baseui: 'ui_framework', fluentui: 'ui_framework',
  htmx: 'ui_framework', alpinejs: 'ui_framework',
  // Databases
  postgresql: 'db', mysql: 'db', mongodb: 'db', redis: 'db',
  elasticsearch: 'db', sqlite: 'db', mariadb: 'db', mssql: 'db',
  neo4j: 'db', clickhouse: 'db', duckdb: 'db', influxdb: 'db',
  couchbase: 'db', cockroachdb: 'db', 'firebase.firestore': 'db',
  convexdb: 'db', pinecone: 'db', chromadb: 'db', milvusdb: 'db',
  neondb: 'db', planetscale: 'db', supabase: 'db', libsql: 'db',
  // ORM
  prisma: 'orm', drizzleorm: 'orm', knex: 'orm', gorm: 'orm',
  dieselrs: 'orm', kysely: 'orm', doctrinephp: 'orm',
  // CI/CD
  'github.actions': 'ci', 'gitlab.ci': 'ci', circleci: 'ci',
  jenkins: 'ci', droneci: 'ci', 'atlassian.bitbucketpipelines': 'ci',
  appveyor: 'ci', concourseci: 'ci', 'azure.ci': 'ci',
  // Testing
  jest: 'test', playwright: 'test', cypressci: 'test',
  vitest: 'test', mochajs: 'test', phpunit: 'test', phppest: 'test',
  k6: 'test', storybook: 'test',
  // Linter
  eslint: 'linter', prettier: 'linter', biomejs: 'linter',
  phpstan: 'linter', golangcilint: 'linter', oxlint: 'linter',
  // Build tools
  vite: 'builder', esbuild: 'builder', webpack: 'builder',
  parceljs: 'builder', babel: 'builder',
  // Package Managers
  npm: 'package_manager', pnpm: 'package_manager', yarn: 'package_manager',
  cargo: 'package_manager', poetry: 'package_manager', pipenv: 'package_manager',
  phpcomposer: 'package_manager', bundler: 'package_manager', nvm: 'package_manager',
  // Cloud
  aws: 'cloud', gcp: 'cloud', azure: 'cloud', digitalocean: 'cloud',
  'aws.s3': 'cloud', 'aws.lambda': 'cloud', 'aws.ec2': 'cloud',
  'aws.ecs': 'cloud', 'aws.eks': 'cloud', 'aws.rds': 'cloud',
  'aws.sqs': 'cloud', 'aws.sns': 'cloud', 'aws.dynamodb': 'cloud',
  'gcp.functions': 'cloud', 'gcp.cloudrun': 'cloud', 'gcp.gke': 'cloud',
  'azure.functions': 'cloud', 'azure.aks': 'cloud',
  // Hosting
  vercel: 'hosting', netlify: 'hosting', heroku: 'hosting',
  flyio: 'hosting', 'cloudflare.pages': 'hosting', 'cloudflare.workers': 'hosting',
  'github.pages': 'hosting', 'azure.staticwebapps': 'hosting', koyeb: 'hosting',
  // IaC
  docker: 'iac', kubernetes: 'iac', helm: 'iac', terraform: 'iac',
  ansible: 'iac',
  // Monitoring
  datadog: 'monitoring', sentry: 'monitoring', grafana: 'monitoring',
  newrelic: 'monitoring', posthog: 'monitoring', mixpanel: 'monitoring',
  logrocket: 'monitoring', bugsnag: 'monitoring', appsignal: 'monitoring',
  opentelemetry: 'monitoring',
  // Auth
  auth0: 'auth', clerk: 'auth', firebase: 'auth', fusionauth: 'auth',
  okta: 'auth', betterauth: 'auth', kinde: 'auth',
  // Payment
  stripe: 'payment', paypal: 'payment', paddle: 'payment',
  lemonsqueezy: 'payment', chargebee: 'payment',
  // AI
  openai: 'ai', anthropic: 'ai', huggingface: 'ai', ollama: 'ai',
  geminiai: 'ai', mistralai: 'ai', deepseek: 'ai', gradio: 'ai',
  cohereai: 'ai', 'aws.bedrock': 'ai', 'azure.openai': 'ai',
  // Messaging
  'apache_kafka': 'messaging', nats: 'messaging', celery: 'messaging',
  // Icons
  lucideicons: 'iconset', heroicons: 'iconset', fontawesome: 'iconset',
  materialdesignicons: 'iconset', bootstrapicons: 'iconset',
  phosphoreicons: 'iconset',
  // SSG
  hugo: 'ssg', jekyll: 'ssg', eleventy: 'ssg', hexojs: 'ssg',
  docusaurus: 'ssg', mkdocs: 'ssg', docsify: 'ssg',
};

function renderStackIntelligence(r) {
  const container = document.getElementById('stackIntelligence');
  const badge = document.getElementById('siBadge');
  if (!container) return;

  const sa = r.stack_analysis;
  if (!sa || !sa.techs || sa.techs.length === 0) {
    container.innerHTML = '<div class="si-empty">Stack analysis not available for this scan</div>';
    if (badge) badge.textContent = '—';
    return;
  }

  const { techs, dependencies, languages, licenses, components } = sa;

  // Update badge
  if (badge) {
    badge.textContent = `${techs.length} tech${techs.length !== 1 ? 's' : ''}`;
  }

  // Build dependency version map: depName → version
  const depVersions = {};
  dependencies.forEach(d => {
    depVersions[d.name.toLowerCase()] = { version: d.version, ecosystem: d.ecosystem };
  });

  // Assign types to each tech
  const typedTechs = techs.map(t => ({
    ...t,
    type: SI_TECH_TYPE_MAP[t.key] || t.type || 'tool',
    version: t.version || depVersions[t.key]?.version || depVersions[t.name?.toLowerCase()]?.version || '',
    ecosystem: depVersions[t.key]?.ecosystem || depVersions[t.name?.toLowerCase()]?.ecosystem || '',
  }));

  // Group by type
  const groups = {};
  typedTechs.forEach(t => {
    const type = t.type;
    if (!groups[type]) groups[type] = [];
    groups[type].push(t);
  });

  // Sort groups by order, then techs within each group alphabetically
  const sortedTypes = Object.keys(groups).sort((a, b) => {
    const oa = SI_TYPE_META[a]?.order || 99;
    const ob = SI_TYPE_META[b]?.order || 99;
    return oa - ob;
  });

  // Summary stats line
  const totalDeps = dependencies.length;
  const totalLangs = Object.keys(languages).length;
  const totalLicenses = licenses.length;

  let html = `<div class="si-summary">
    <span class="si-stat"><strong>${techs.length}</strong> technologies</span>
    <span class="si-stat-sep">•</span>
    <span class="si-stat"><strong>${totalDeps}</strong> dependencies</span>
    <span class="si-stat-sep">•</span>
    <span class="si-stat"><strong>${totalLangs}</strong> languages</span>
    ${totalLicenses > 0 ? `<span class="si-stat-sep">•</span><span class="si-stat"><strong>${totalLicenses}</strong> license${totalLicenses !== 1 ? 's' : ''}</span>` : ''}
    ${components.length > 0 ? `<span class="si-stat-sep">•</span><span class="si-stat"><strong>${components.length}</strong> service${components.length !== 1 ? 's' : ''}</span>` : ''}
  </div>`;

  // License pills
  if (licenses.length > 0) {
    html += `<div class="si-licenses">${licenses.map(l =>
      `<span class="si-license-pill">${esc(l)}</span>`
    ).join('')}</div>`;
  }

  // Render each group
  let groupIndex = 0;
  for (const type of sortedTypes) {
    const items = groups[type];
    const meta = SI_TYPE_META[type] || { emoji: '🔹', label: type, order: 99 };

    html += `
      <div class="si-group" style="animation-delay:${groupIndex * 60}ms">
        <div class="si-group-header" onclick="this.parentElement.classList.toggle('collapsed')">
          <span class="si-group-chevron">▼</span>
          <span class="si-group-emoji">${meta.emoji}</span>
          <span class="si-group-label">${esc(meta.label)}</span>
          <span class="si-group-count">${items.length}</span>
        </div>
        <div class="si-group-grid">`;

    for (const tech of items.sort((a, b) => (a.name || a.key).localeCompare(b.name || b.key))) {
      const displayName = tech.name || tech.key;
      const version = tech.version || '';
      const ecosystem = tech.ecosystem || '';
      const ecoColor = SI_ECO_COLORS[ecosystem] || '#555';

      html += `
          <div class="si-tech-card">
            <div class="si-tech-name">${esc(displayName)}</div>
            ${version ? `<div class="si-tech-version">${esc(version)}</div>` : ''}
            <div class="si-tech-footer">
              ${ecosystem ? `<span class="si-eco-badge" style="border-color:${ecoColor};color:${ecoColor}">${esc(ecosystem)}</span>` : ''}
              ${tech.source ? `<span class="si-tech-source" title="${esc(tech.source)}">${esc(tech.source.split('/').pop())}</span>` : ''}
            </div>
          </div>`;
    }

    html += `
        </div>
      </div>`;
    groupIndex++;
  }

  container.innerHTML = html;
}

// Map framework to its primary language
function _frameworkToLanguage(fw) {
  const map = {
    'React': 'JavaScript', 'Next.js': 'JavaScript', 'Vue': 'JavaScript',
    'Angular': 'TypeScript', 'Svelte': 'JavaScript', 'Express': 'JavaScript',
    'Hono': 'TypeScript', 'Bun': 'JavaScript',
    'Django': 'Python', 'Flask': 'Python', 'FastAPI': 'Python',
    'Rails': 'Ruby', 'Spring': 'Java', 'Gin': 'Go', 'Actix': 'Rust',
    'Laravel': 'PHP', 'Symfony': 'PHP',
    'ASP.NET': 'C#', '.NET': 'C#',
    'SwiftUI': 'Swift', 'UIKit': 'Swift',
    'Jetpack Compose': 'Kotlin', 'Ktor': 'Kotlin',
    'Phoenix': 'Elixir',
  };
  return map[fw.name] || fw.category || 'Unknown';
}

// Alias mapping for language name variants
function _langAlias(name) {
  const aliases = {
    'JavaScript': 'Node.js', 'Dockerfile': 'Docker',
    'Shell': 'Bash', 'SCSS': 'CSS', 'Less': 'CSS',
  };
  return aliases[name] || name;
}

function _matchesMajorMinor(detected, latest) {
  // For non-numeric versions (ES2024, C23, etc), exact match
  if (!/^\d/.test(detected) || !/^\d/.test(latest)) return detected === latest;
  const d = detected.split('.').slice(0, 2).join('.');
  const l = latest.split('.').slice(0, 2).join('.');
  return d === l;
}

// Architecture
function renderArchitecture(r) {
  const arch = r.analysis.architecture;
  document.getElementById('archBadge').textContent = arch.pattern;

  const section = document.getElementById('archSection');
  let html = '';

  if (arch.description) {
    html += `<div style="text-align:center;margin-bottom:18px">
      <span style="font-size:12px;color:var(--text-muted)">Pattern: </span>
      <span style="font-size:12px;color:var(--accent-cyan);font-weight:700;font-family:var(--font-mono)">${esc(arch.pattern)}</span>
      <span style="font-size:12px;color:var(--text-muted);margin-left:8px">(${Math.round(arch.confidence * 100)}% confidence)</span>
    </div>`;
  }

  if (arch.description) {
    html += `<div style="font-size:12px;color:var(--text-secondary);line-height:1.8;margin-bottom:18px;text-align:center">${esc(arch.description)}</div>`;
  }

  // Meta chips
  const chips = [];
  if (arch.entry_points?.length) chips.push({ icon: icon('folder', 14), label: 'Entry Points', value: arch.entry_points.slice(0, 3).join(', ') });
  if (arch.has_tests) chips.push({ icon: icon('test-tubes', 14), label: 'Tests', value: 'Yes' });
  if (arch.has_ci) chips.push({ icon: icon('workflow', 14), label: 'CI/CD', value: 'Yes' });
  if (arch.has_docker) chips.push({ icon: icon('container', 14), label: 'Docker', value: 'Yes' });
  if (arch.has_docs) chips.push({ icon: icon('book-open', 14), label: 'Docs', value: 'Yes' });
  if (arch.has_api_spec) chips.push({ icon: icon('clipboard-list', 14), label: 'API Spec', value: 'Yes' });
  if (arch.layer_summary) chips.push({ icon: icon('layers', 14), label: 'Layers', value: arch.layer_summary });

  if (chips.length) {
    html += `<div class="arch-meta">${chips.map(c =>
      `<div class="arch-chip"><div class="arch-chip-icon">${c.icon}</div><div class="arch-chip-label">${c.label}</div><div class="arch-chip-value">${esc(c.value)}</div></div>`
    ).join('')}</div>`;
  }

  section.innerHTML = html;
}

// Dependencies
function renderDependencies(r) {
  const deps = r.dependency_report.dependencies || [];
  document.getElementById('depBadge').textContent = `${deps.length} total`;

  const list = document.getElementById('depList');
  if (!deps.length) {
    list.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:10px">No dependencies detected</div>';
    return;
  }

  // Show max 30 deps
  const shown = deps.slice(0, 30);
  list.innerHTML = shown.map(d => `
    <div class="dep">
      <span class="dep-eco">${icon('package', 12)}</span>
      <span class="dep-name">${esc(d.name)}</span>
      <span class="dep-v">${esc(d.display_version)}</span>
      <span class="dep-scope">${d.scope}</span>
    </div>
  `).join('');

  if (deps.length > 30) {
    list.innerHTML += `<div style="text-align:center;padding:10px;color:var(--text-muted);font-size:11px">
      ...and ${deps.length - 30} more
    </div>`;
  }
}

// ── Security & Quality Tab ────────────────────────────

function renderSecurityTab(r) {
  renderSecurityPosture(r);
  renderQualitySignals(r);
  renderFindings(r);
}

function renderSecurityPosture(r) {
  const sec = r.analysis.security;
  const circumference = 2 * Math.PI * 55;
  const offset = circumference - (sec.score / 100) * circumference;
  const scoreColor = sec.score >= 90 ? '#22c55e' : sec.score >= 70 ? '#fdcb6e' : '#d63031';

  const gradeBadge = document.getElementById('secGradeBadge');
  gradeBadge.textContent = sec.grade;
  gradeBadge.className = 'badge ' + (sec.score >= 80 ? 'green' : sec.score >= 60 ? 'yellow' : 'red');

  document.getElementById('securitySection').innerHTML = `
    <div class="sec-wrap">
      <div class="circ-score">
        <svg width="130" height="130" viewBox="0 0 130 130">
          <circle class="bg" cx="65" cy="65" r="55"></circle>
          <circle class="prog" cx="65" cy="65" r="55" stroke="${scoreColor}"
            stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"></circle>
        </svg>
        <div class="stxt">
          <span class="snum" style="color:${scoreColor}">${sec.score}</span>
          <span class="slab">${sec.grade}</span>
        </div>
      </div>
      <div class="sec-details">
        <div class="sec-row"><span class="sec-row-l"><span class="sev-dot sev-critical"></span> Critical</span><span class="sec-row-v" style="color:var(--accent-red)">${sec.critical_count}</span></div>
        <div class="sec-row"><span class="sec-row-l"><span class="sev-dot sev-high"></span> High</span><span class="sec-row-v" style="color:var(--accent-orange)">${sec.high_count}</span></div>
        <div class="sec-row"><span class="sec-row-l"><span class="sev-dot sev-medium"></span> Medium</span><span class="sec-row-v" style="color:var(--accent-yellow)">${sec.medium_count}</span></div>
        <div class="sec-row"><span class="sec-row-l"><span class="sev-dot sev-low"></span> Low</span><span class="sec-row-v" style="color:var(--accent-cyan)">${sec.low_count}</span></div>
        <div class="sec-row"><span class="sec-row-l">${icon('lock', 14)} .env in .gitignore</span><span class="sec-row-v" style="color:${sec.has_gitignore_env ? 'var(--accent-green)' : 'var(--accent-red)'}">${sec.has_gitignore_env ? 'Yes' : 'No'}</span></div>
        <div class="sec-row"><span class="sec-row-l">${icon('clipboard-list', 14)} Security Policy</span><span class="sec-row-v" style="color:${sec.has_security_policy ? 'var(--accent-green)' : 'var(--accent-red)'}">${sec.has_security_policy ? 'Yes' : 'No'}</span></div>
      </div>
    </div>
  `;
}

function renderQualitySignals(r) {
  const q = r.analysis.quality;
  const score = q.quality_score;
  document.getElementById('qualBadge').textContent = `${score}/100`;

  const list = document.getElementById('qualityList');
  const items = [
    { name: 'Quality Score', val: score, cls: score >= 70 ? 'g' : score >= 50 ? 'y' : 'p' },
    { name: 'Test Ratio', val: Math.round(q.test_ratio * 100), cls: 'g' },
    { name: 'Doc Ratio', val: Math.round(q.doc_ratio * 100), cls: 'y' },
  ];

  if (q.has_type_checking) items.push({ name: 'Type Checking', val: 100, cls: 'g' });
  if (q.has_linter) items.push({ name: 'Linter', val: 100, cls: 'g' });
  if (q.has_formatter) items.push({ name: 'Formatter', val: 100, cls: 'g' });

  list.innerHTML = items.map(i => `
    <div>
      <div class="q-head"><span class="q-name">${i.name}</span><span class="q-val">${i.val}%</span></div>
      <div class="q-bar"><div class="q-fill ${i.cls}" data-width="${i.val}"></div></div>
    </div>
  `).join('');

  setTimeout(animateBars, 200);
}

function renderFindings(r) {
  const findings = r.analysis.security.findings || [];
  const section = document.getElementById('findingsSection');
  const list = document.getElementById('findingsList');

  if (!findings.length) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';
  document.getElementById('findingsBadge').textContent = `${findings.length} found`;

  list.innerHTML = findings.slice(0, 15).map(f => `
    <div class="finding ${f.severity}">
      <div class="finding-title"><span class="sev-dot sev-${f.severity}"></span> ${esc(f.title)}</div>
      <div class="finding-desc">${esc(f.description)}</div>
      ${f.file_path ? `<div class="finding-meta">${esc(f.file_path)}${f.line_number ? `:${f.line_number}` : ''} • ${f.category}</div>` : ''}
    </div>
  `).join('');
}

// ── AI Insights Tab ───────────────────────────────────

function renderAITab(r) {
  const ai = r.analysis.ai_insights;
  const content = document.getElementById('aiContent');
  const disabled = document.getElementById('aiDisabled');

  if (!ai || !ai.enabled || !ai.has_content) {
    content.style.display = 'none';
    disabled.style.display = 'block';
    return;
  }

  content.style.display = 'block';
  disabled.style.display = 'none';

  let html = '';

  // Token usage bar
  if (ai.token_usage) {
    html += `<div style="margin-bottom:18px;padding:12px 16px;background:var(--bg-secondary);border-radius:var(--radius-sm);font-size:11px;color:var(--text-muted);font-family:var(--font-mono);display:flex;gap:20px;flex-wrap:wrap">
      <span>${icon('brain', 14)} Model: <span style="color:var(--accent-cyan)">${esc(ai.model_used)}</span></span>
      <span>${icon('bar-chart-3', 14)} Tokens: <span style="color:var(--accent-purple)">${ai.token_usage.total_tokens.toLocaleString()}</span></span>
      <span>${icon('timer', 14)} Time: <span style="color:var(--accent-green)">${(ai.token_usage.total_time_ms / 1000).toFixed(1)}s</span></span>
      <span>${icon('check-circle', 14)} Sections: <span style="color:var(--accent-green)">${ai.success_count}/${ai.total_sections}</span></span>
    </div>`;
  }

  html += '<div class="grid-2">';

  // Left column
  html += '<div>';
  if (ai.summary) {
    html += `<div class="card" style="margin-bottom:18px">
      <div class="card-h"><span class="card-t">${icon('file-text', 16)} Summary</span><span class="badge cyan">AI</span></div>
      <div class="card-b"><div class="ins summary"><div class="ins-d">${esc(ai.summary)}</div></div></div>
    </div>`;
  }
  if (ai.risk_assessment) {
    html += `<div class="card" style="margin-bottom:18px">
      <div class="card-h"><span class="card-t">${icon('alert-triangle', 16)} Risk Assessment</span><span class="badge yellow">AI</span></div>
      <div class="card-b"><div class="ins risk"><div class="ins-d">${esc(ai.risk_assessment)}</div></div></div>
    </div>`;
  }
  if (ai.roast) {
    html += `<div class="card" style="margin-bottom:18px">
      <div class="card-h"><span class="card-t">${icon('flame', 16)} The Roast</span><span class="badge red">savage</span></div>
      <div class="card-b"><div class="ins roast"><div class="ins-d">${esc(ai.roast)}</div></div></div>
    </div>`;
  }
  html += '</div>';

  // Right column
  html += '<div>';
  if (ai.architecture_narrative) {
    html += `<div class="card" style="margin-bottom:18px">
      <div class="card-h"><span class="card-t">${icon('building', 16)} Architecture Deep-Dive</span><span class="badge purple">AI</span></div>
      <div class="card-b"><div class="ins arch"><div class="ins-d">${esc(ai.architecture_narrative)}</div></div></div>
    </div>`;
  }
  if (ai.recommendations) {
    html += `<div class="card" style="margin-bottom:18px">
      <div class="card-h"><span class="card-t">${icon('lightbulb', 16)} Recommendations</span><span class="badge green">AI</span></div>
      <div class="card-b"><div class="ins rec"><div class="ins-d">${esc(ai.recommendations)}</div></div></div>
    </div>`;
  }
  html += '</div>';

  html += '</div>'; // close grid-2

  // Errors
  if (ai.errors?.length) {
    html += `<div class="error-banner" style="margin-top:12px">${icon('alert-triangle', 14)} ${ai.errors.length} AI section(s) failed: ${esc(ai.errors.join('; '))}</div>`;
  }

  content.innerHTML = html;
}

// ═══════════════════════════════════════════════════════
//  PHASE 5D — THEME SYSTEM
// ═══════════════════════════════════════════════════════

function initTheme() {
  const saved = localStorage.getItem('pinger_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
  updateThemeIcon(saved);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('pinger_theme', next);
  updateThemeIcon(next);
  toast(`Switched to ${next} mode`, 'info', 1500);
}

function updateThemeIcon(theme) {
  const btn = document.getElementById('themeToggle');
  if (btn) btn.innerHTML = theme === 'dark' ? icon('sun', 16) : icon('moon', 16);
}

// ═══════════════════════════════════════════════════════
//  PHASE 5D — FILE TREE EXPLORER
// ═══════════════════════════════════════════════════════

function renderFileTree(r) {
  const container = document.getElementById('fileTree');
  if (!container) return;

  const files = r.manifest.files || [];
  if (!files.length) {
    container.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:16px">No file data available</div>';
    return;
  }

  // Build tree from file paths
  const tree = {};
  files.forEach(f => {
    const path = f.relative_path || f.path || '';
    const parts = path.split('/').filter(Boolean);
    let node = tree;
    parts.forEach((part, i) => {
      if (!node[part]) node[part] = i === parts.length - 1 ? f : {};
      node = typeof node[part] === 'object' && !node[part].name ? node[part] : node;
    });
  });

  function renderNode(obj, name, depth, isLast) {
    const entries = Object.entries(obj);
    const isFile = obj.name !== undefined && obj.lines !== undefined;

    if (isFile) {
      const color = langColor(obj.language || '');
      return `<div class="ft-item ft-file" style="padding-left:${depth * 18 + 8}px">
        <span class="ft-icon" style="color:${color}">${icon('file', 12)}</span>
        <span class="ft-name">${esc(name)}</span>
        <span class="ft-meta">${(obj.lines || 0).toLocaleString()} lines</span>
        <span class="ft-lang" style="color:${color}">${obj.language || ''}</span>
      </div>`;
    }

    // Directory
    const dirEntries = entries.sort((a, b) => {
      const aIsFile = a[1].name !== undefined;
      const bIsFile = b[1].name !== undefined;
      if (aIsFile !== bIsFile) return aIsFile ? 1 : -1;
      return a[0].localeCompare(b[0]);
    });

    const fileCount = dirEntries.filter(([, v]) => v.name !== undefined).length;
    const dirCount = dirEntries.filter(([, v]) => v.name === undefined).length;

    let html = '';
    if (depth >= 0) {
      html += `<div class="ft-item ft-dir ${depth === 0 ? 'ft-open' : ''}" data-depth="${depth}" style="padding-left:${depth * 18 + 8}px" onclick="this.classList.toggle('ft-open')">
        <span class="ft-arrow">${icon('chevron-right', 12)}</span>
        <span class="ft-dir-icon">${icon('folder', 14)}</span>
        <span class="ft-name">${esc(name)}</span>
        <span class="ft-meta">${fileCount > 0 ? fileCount + ' files' : ''}${dirCount > 0 ? (fileCount > 0 ? ' • ' : '') + dirCount + ' dirs' : ''}</span>
      </div>`;
      html += `<div class="ft-children ${depth === 0 ? 'ft-expanded' : ''}">`;
    }

    dirEntries.forEach(([key, val], i) => {
      html += renderNode(val, key, depth + 1, i === dirEntries.length - 1);
    });

    if (depth >= 0) html += '</div>';
    return html;
  }

  // Render top-level entries
  const topEntries = Object.entries(tree).sort((a, b) => {
    const aIsFile = a[1].name !== undefined;
    const bIsFile = b[1].name !== undefined;
    if (aIsFile !== bIsFile) return aIsFile ? 1 : -1;
    return a[0].localeCompare(b[0]);
  });

  let html = '<div class="ft-header"><span class="ft-header-title">' + icon('folder-open', 14) + ' Repository Files</span><span class="ft-header-count">' + files.length.toLocaleString() + ' files</span></div>';
  html += '<div class="ft-root">';
  topEntries.forEach(([key, val], i) => {
    html += renderNode(val, key, 0, i === topEntries.length - 1);
  });
  html += '</div>';

  container.innerHTML = html;
}

// ═══════════════════════════════════════════════════════
//  PHASE 5D — SCAN COMPARISON MODE
// ═══════════════════════════════════════════════════════

function openCompareMode() {
  if (!scanResult) { toast('Scan a repo first before comparing', 'warning'); return; }
  if (scanHistory.length < 2) { toast('Need at least 2 scans in history to compare', 'warning'); return; }

  // Build comparison picker overlay
  const overlay = document.createElement('div');
  overlay.className = 'compare-overlay';
  overlay.id = 'compareOverlay';
  overlay.innerHTML = `
    <div class="compare-picker">
      <div class="compare-header">
        <h3>${icon('git-compare', 16)} Compare Scans</h3>
        <button class="compare-close" onclick="closeCompareMode()">${icon('x', 16)}</button>
      </div>
      <p class="compare-desc">Select a previous scan to compare against the current one:</p>
      <div class="compare-list">
        ${scanHistory.filter(h => h._data && h.id !== scanHistory[0]?.id).map(h => {
    const gc = GRADE_COLORS[h.grade] || '#888';
    return `<div class="compare-item" data-id="${h.id}">
            <div class="ci-grade" style="color:${gc}">${h.grade}</div>
            <div class="ci-info">
              <div class="ci-repo">${esc(h.repo)}</div>
              <div class="ci-meta">${h.lang || '?'} • ${(h.files || 0).toLocaleString()} files • Score: ${h.score}/100 • ${timeAgo(h.scannedAt)}</div>
            </div>
            <button class="ci-btn">Compare →</button>
          </div>`;
  }).join('')}
      </div>
    </div>`;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('active'));

  overlay.querySelectorAll('.compare-item').forEach(el => {
    el.querySelector('.ci-btn').addEventListener('click', () => {
      const id = +el.dataset.id;
      const entry = scanHistory.find(h => h.id === id);
      if (entry?._data) {
        compareTarget = entry._data;
        closeCompareMode();
        renderComparisonView(scanResult, compareTarget, entry);
        toast(`Comparing with: ${entry.repo}`, 'success', 2500);
      }
    });
  });

  overlay.addEventListener('click', e => { if (e.target === overlay) closeCompareMode(); });
}

function closeCompareMode() {
  const ov = document.getElementById('compareOverlay');
  if (ov) { ov.classList.remove('active'); setTimeout(() => ov.remove(), 300); }
}

function renderComparisonView(current, previous, prevEntry) {
  const container = document.getElementById('compareView');
  if (!container) return;

  // Show the comparison panel
  container.style.display = 'block';
  container.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const ch = current.analysis.health;
  const cs = current.analysis.security;
  const ph = previous.analysis.health;
  const ps = previous.analysis.security;

  const delta = (a, b) => {
    const d = a - b;
    if (d === 0) return '<span class="cmp-eq">═ 0</span>';
    return d > 0
      ? `<span class="cmp-up">▲ +${d}</span>`
      : `<span class="cmp-down">▼ ${d}</span>`;
  };

  const deltaPct = (a, b) => {
    const d = Math.round((a - b) * 100);
    if (d === 0) return '<span class="cmp-eq">═</span>';
    return d > 0
      ? `<span class="cmp-up">▲ +${d}%</span>`
      : `<span class="cmp-down">▼ ${d}%</span>`;
  };

  let html = `
    <div class="card">
      <div class="card-h">
        <span class="card-t">${icon('git-compare', 16)} Scan Comparison</span>
        <button class="tb-btn" onclick="document.getElementById('compareView').style.display='none'">${icon('x', 14)} Close</button>
      </div>
      <div class="card-b">
        <div class="cmp-grid">
          <div class="cmp-col cmp-current">
            <div class="cmp-label">Current</div>
            <div class="cmp-repo">${esc(current.repo.full_name)}</div>
          </div>
          <div class="cmp-col cmp-delta"><div class="cmp-label">Delta</div></div>
          <div class="cmp-col cmp-previous">
            <div class="cmp-label">Previous</div>
            <div class="cmp-repo">${esc(previous.repo.full_name)}</div>
          </div>
        </div>

        <div class="cmp-rows">
          <div class="cmp-row">
            <div class="cmp-metric">Health Score</div>
            <div class="cmp-val">${ch.total}</div>
            <div class="cmp-val">${delta(ch.total, ph.total)}</div>
            <div class="cmp-val">${ph.total}</div>
          </div>
          <div class="cmp-row">
            <div class="cmp-metric">Grade</div>
            <div class="cmp-val"><span style="color:${GRADE_COLORS[ch.grade] || '#888'}">${ch.grade_emoji} ${ch.grade}</span></div>
            <div class="cmp-val">${ch.grade === ph.grade ? '<span class="cmp-eq">═</span>' : ch.total > ph.total ? '<span class="cmp-up">▲</span>' : '<span class="cmp-down">▼</span>'}</div>
            <div class="cmp-val"><span style="color:${GRADE_COLORS[ph.grade] || '#888'}">${ph.grade_emoji} ${ph.grade}</span></div>
          </div>
          <div class="cmp-row">
            <div class="cmp-metric">Security</div>
            <div class="cmp-val">${cs.score}/100</div>
            <div class="cmp-val">${delta(cs.score, ps.score)}</div>
            <div class="cmp-val">${ps.score}/100</div>
          </div>
          <div class="cmp-row">
            <div class="cmp-metric">Files</div>
            <div class="cmp-val">${current.manifest.total_files.toLocaleString()}</div>
            <div class="cmp-val">${delta(current.manifest.total_files, previous.manifest.total_files)}</div>
            <div class="cmp-val">${previous.manifest.total_files.toLocaleString()}</div>
          </div>
          <div class="cmp-row">
            <div class="cmp-metric">Lines of Code</div>
            <div class="cmp-val">${current.manifest.total_lines.toLocaleString()}</div>
            <div class="cmp-val">${delta(current.manifest.total_lines, previous.manifest.total_lines)}</div>
            <div class="cmp-val">${previous.manifest.total_lines.toLocaleString()}</div>
          </div>
          <div class="cmp-row">
            <div class="cmp-metric">Dependencies</div>
            <div class="cmp-val">${current.dependency_report.total}</div>
            <div class="cmp-val">${delta(current.dependency_report.total, previous.dependency_report.total)}</div>
            <div class="cmp-val">${previous.dependency_report.total}</div>
          </div>
          <div class="cmp-row">
            <div class="cmp-metric">Quality</div>
            <div class="cmp-val">${current.analysis.quality.quality_score}/100</div>
            <div class="cmp-val">${delta(current.analysis.quality.quality_score, previous.analysis.quality.quality_score)}</div>
            <div class="cmp-val">${previous.analysis.quality.quality_score}/100</div>
          </div>
          <div class="cmp-row">
            <div class="cmp-metric">Test Ratio</div>
            <div class="cmp-val">${Math.round(current.analysis.quality.test_ratio * 100)}%</div>
            <div class="cmp-val">${deltaPct(current.analysis.quality.test_ratio, previous.analysis.quality.test_ratio)}</div>
            <div class="cmp-val">${Math.round(previous.analysis.quality.test_ratio * 100)}%</div>
          </div>
          <div class="cmp-row">
            <div class="cmp-metric">Critical Issues</div>
            <div class="cmp-val">${cs.critical_count}</div>
            <div class="cmp-val">${delta(cs.critical_count, ps.critical_count)}</div>
            <div class="cmp-val">${ps.critical_count}</div>
          </div>
        </div>

        <div class="cmp-radar" id="cmpRadar"></div>
      </div>
    </div>`;

  container.innerHTML = html;

  // Render comparison radar overlay
  setTimeout(() => {
    const radarEl = document.getElementById('cmpRadar');
    if (radarEl && typeof renderComparisonRadar === 'function') {
      renderComparisonRadar(current, previous, radarEl);
    }
  }, 100);
}

// ═══════════════════════════════════════════════════════
//  PHASE 5D — SHARE LINK
// ═══════════════════════════════════════════════════════

function copyShareLink() {
  if (!scanResult) { toast('Scan a repo first', 'warning'); return; }
  // Use the full repo URL for share links so Bitbucket/GitLab repos resolve correctly
  const repoUrl = scanResult.repo.url || scanResult.repo.full_name || '';
  const shareUrl = `${window.location.origin}${window.location.pathname}?repo=${encodeURIComponent(repoUrl)}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    toast('Share link copied to clipboard!', 'success', 2500);
  }).catch(() => {
    // Fallback
    const input = document.createElement('input');
    input.value = shareUrl;
    document.body.appendChild(input);
    input.select();
    document.execCommand('copy');
    input.remove();
    toast('Share link copied!', 'success', 2500);
  });
}

// ═══════════════════════════════════════════════════════
//  PHASE 5D — MARKDOWN EXPORT
// ═══════════════════════════════════════════════════════

function exportMarkdown() {
  if (!scanResult) { toast('No scan data to export', 'warning'); return; }
  toast('Generating Markdown report...', 'info', 2000);
  setTimeout(() => _buildMarkdown(), 100);
}

function _buildMarkdown() {
  const r = scanResult;
  const h = r.analysis.health;
  const s = r.analysis.security;
  const q = r.analysis.quality;
  const arch = r.analysis.architecture;
  const ai = r.analysis.ai_insights;

  const gradeBar = (score) => {
    const filled = Math.round(score / 10);
    return '█'.repeat(filled) + '░'.repeat(10 - filled);
  };

  let md = '';
  const mdProvider = providerLabel(detectProvider(r.repo.url || ''));
  md += `# PINGER Report — ${r.repo.full_name}\n\n`;
  md += `> Generated by [PINGER](https://github.com) v${r.pinger_version} — Codebase Intelligence Agent\n\n`;
  md += `| | |\n|---|---|\n`;
  md += `| **Repository** | \`${r.repo.full_name}\` |\n`;
  md += `| **Provider** | ${mdProvider} |\n`;
  md += `| **Primary Language** | ${r.manifest.primary_language} |\n`;
  md += `| **Total Files** | ${r.manifest.total_files.toLocaleString()} |\n`;
  md += `| **Lines of Code** | ${r.manifest.total_lines.toLocaleString()} |\n`;
  md += `| **Size** | ${r.manifest.total_size_mb} MB |\n`;
  md += `| **Scanned** | ${r.scanned_at ? new Date(r.scanned_at).toLocaleString() : 'N/A'} |\n`;
  md += `| **Scan Duration** | ${r.scan_duration_ms < 1000 ? Math.round(r.scan_duration_ms) + 'ms' : (r.scan_duration_ms / 1000).toFixed(1) + 's'} |\n\n`;

  // Score cards
  md += `## Scores\n\n`;
  md += `| Metric | Score | Grade |\n|--------|-------|-------|\n`;
  md += `| Health | \`${gradeBar(h.total)}\` ${h.total}/100 | ${h.grade_emoji} ${h.grade} |\n`;
  md += `| Security | \`${gradeBar(s.score)}\` ${s.score}/100 | ${s.grade} |\n`;
  md += `| Quality | \`${gradeBar(q.quality_score)}\` ${q.quality_score}/100 | — |\n\n`;

  // Architecture
  md += `## Architecture\n\n`;
  md += `- **Pattern:** ${arch.pattern} (${Math.round(arch.confidence * 100)}% confidence)\n`;
  if (arch.description) md += `- **Description:** ${arch.description}\n`;
  md += `- **CI/CD:** ${arch.has_ci ? 'Yes' : 'No'} | **Docker:** ${arch.has_docker ? 'Yes' : 'No'} | **Tests:** ${arch.has_tests ? 'Yes' : 'No'} | **Docs:** ${arch.has_docs ? 'Yes' : 'No'}\n\n`;

  // Frameworks
  const fw = arch.frameworks || [];
  if (fw.length) {
    md += `### Frameworks\n\n`;
    md += `| Framework | Category | Confidence |\n|-----------|----------|------------|\n`;
    fw.forEach(f => { md += `| ${f.name} | ${f.category} | ${Math.round(f.confidence * 100)}% |\n`; });
    md += '\n';
  }

  // Languages
  const langs = r.manifest.languages || {};
  const langEntries = Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 15);
  if (langEntries.length) {
    md += `## Languages\n\n`;
    md += `| Language | Files |\n|----------|-------|\n`;
    langEntries.forEach(([lang, count]) => { md += `| ${lang} | ${count.toLocaleString()} |\n`; });
    md += '\n';
  }

  // Dependencies
  const deps = r.dependency_report.dependencies || [];
  if (deps.length) {
    md += `## Dependencies (${r.dependency_report.total})\n\n`;
    md += `| | Package | Version | Scope |\n|---|---------|---------|-------|\n`;
    deps.slice(0, 30).forEach(d => { md += `| - | \`${d.name}\` | ${d.display_version} | ${d.scope} |\n`; });
    if (deps.length > 30) md += `\n*...and ${deps.length - 30} more*\n`;
    md += '\n';
  }

  // Security
  md += `## Security\n\n`;
  md += `| Severity | Count |\n|----------|-------|\n`;
  md += `| Critical | ${s.critical_count} |\n`;
  md += `| High | ${s.high_count} |\n`;
  md += `| Medium | ${s.medium_count} |\n`;
  md += `| Low | ${s.low_count} |\n\n`;

  const findings = s.findings || [];
  if (findings.length) {
    md += `### Findings\n\n`;
    findings.slice(0, 10).forEach(f => {
      const ficon = f.severity === 'critical' ? '[CRITICAL]' : f.severity === 'high' ? '[HIGH]' : f.severity === 'medium' ? '[MEDIUM]' : '[LOW]';
      md += `- ${ficon} **${f.title}** — ${f.description}`;
      if (f.file_path) md += ` (\`${f.file_path}${f.line_number ? ':' + f.line_number : ''}\`)`;
      md += '\n';
    });
    md += '\n';
  }

  // Quality
  md += `## Code Quality\n\n`;
  md += `- Test Ratio: **${Math.round(q.test_ratio * 100)}%**\n`;
  md += `- Doc Ratio: **${Math.round(q.doc_ratio * 100)}%**\n`;
  md += `- Linter: ${q.has_linter ? 'Yes' : 'No'} | Formatter: ${q.has_formatter ? 'Yes' : 'No'} | Type Checking: ${q.has_type_checking ? 'Yes' : 'No'}\n\n`;

  // AI Insights
  if (ai?.enabled && ai?.has_content) {
    md += `## AI Insights\n\n`;
    if (ai.summary) md += `### Summary\n\n${ai.summary}\n\n`;
    if (ai.architecture_narrative) md += `### Architecture Narrative\n\n${ai.architecture_narrative}\n\n`;
    if (ai.risk_assessment) md += `### Risk Assessment\n\n${ai.risk_assessment}\n\n`;
    if (ai.recommendations) md += `### Recommendations\n\n${ai.recommendations}\n\n`;
    if (ai.roast) md += `### The Roast\n\n${ai.roast}\n\n`;
  }

  md += `---\n\n`;
  md += `*Generated by PINGER v${r.pinger_version} — Codebase Intelligence Agent*\n`;
  md += `*Powered by Cerebras AI • D3.js • Bun + Hono*\n`;

  const blob = new Blob([md], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `pinger-report-${r.repo.full_name.replace('/', '-')}.md`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Markdown report exported!', 'success', 2500);
}

// ═══════════════════════════════════════════════════════
//  PHASE 5E — STATS TICKER
// ═══════════════════════════════════════════════════════

function renderStatsTicker(r) {
  const track = document.getElementById('tickerTrack');
  if (!track) return;

  const h = r.analysis.health;
  const s = r.analysis.security;
  const q = r.analysis.quality;
  const arch = r.analysis.architecture;

  const items = [
    { ic: icon('heart-pulse', 14), label: 'Health', value: `${h.total}/100 ${h.grade}` },
    { ic: icon('folder', 14), label: 'Files', value: r.manifest.total_files.toLocaleString() },
    { ic: icon('file-code', 14), label: 'Lines', value: r.manifest.total_lines.toLocaleString() },
    { ic: icon('crosshair', 14), label: 'Language', value: r.manifest.primary_language },
    { ic: icon('shield', 14), label: 'Security', value: `${s.grade} (${s.score}/100)` },
    { ic: icon('gauge', 14), label: 'Quality', value: `${q.quality_score}/100` },
    { ic: icon('package', 14), label: 'Deps', value: `${r.dependency_report.total} total` },
    { ic: icon('building', 14), label: 'Arch', value: arch.pattern },
    { ic: icon('test-tubes', 14), label: 'Tests', value: `${Math.round(q.test_ratio * 100)}%` },
    { ic: icon('book-open', 14), label: 'Docs', value: `${Math.round(q.doc_ratio * 100)}%` },
    { ic: icon('circle-alert', 14), label: 'Critical', value: s.critical_count },
    { ic: icon('triangle-alert', 14), label: 'High', value: s.high_count },
    { ic: icon('folder-tree', 14), label: 'Dirs', value: r.manifest.total_dirs.toLocaleString() },
    { ic: icon('hard-drive', 14), label: 'Size', value: `${r.manifest.total_size_mb} MB` },
    { ic: icon('workflow', 14), label: 'CI/CD', value: arch.has_ci ? 'Yes' : 'No' },
    { ic: icon('container', 14), label: 'Docker', value: arch.has_docker ? 'Yes' : 'No' },
  ];

  const buildItems = () => items.map(i =>
    `<span class="ticker-item"><span class="ticker-icon">${i.ic}</span><span class="ticker-label">${i.label}:</span><span class="ticker-value">${i.value}</span></span><span class="ticker-sep">•</span>`
  ).join('');

  // Duplicate for seamless loop
  track.innerHTML = buildItems() + buildItems();
}

// ═══════════════════════════════════════════════════════
//  PHASE 5E — SEARCH & FILTER
// ═══════════════════════════════════════════════════════

function toggleSearch() {
  const bar = document.getElementById('searchBar');
  if (!bar) return;
  if (bar.style.display === 'none') {
    bar.style.display = 'block';
    const input = document.getElementById('searchInput');
    if (input) { input.value = ''; input.focus(); }
    document.getElementById('searchResults').innerHTML = '';
  } else {
    closeSearch();
  }
}

function closeSearch() {
  const bar = document.getElementById('searchBar');
  if (bar) bar.style.display = 'none';
}

function handleSearch() {
  if (!scanResult) return;
  const query = (document.getElementById('searchInput')?.value || '').toLowerCase().trim();
  const container = document.getElementById('searchResults');
  if (!container) return;
  if (query.length < 2) { container.innerHTML = ''; return; }

  const r = scanResult;
  const results = { files: [], deps: [], findings: [] };

  // Search files
  (r.manifest.files || []).forEach(f => {
    const name = (f.relative_path || f.name || '').toLowerCase();
    if (name.includes(query)) {
      results.files.push(f);
    }
  });

  // Search dependencies
  (r.dependency_report.dependencies || []).forEach(d => {
    if (d.name.toLowerCase().includes(query)) {
      results.deps.push(d);
    }
  });

  // Search findings
  (r.analysis.security.findings || []).forEach(f => {
    if ((f.title || '').toLowerCase().includes(query) || (f.description || '').toLowerCase().includes(query)) {
      results.findings.push(f);
    }
  });

  let html = '';

  if (results.files.length) {
    html += '<div class="sr-group"><div class="sr-group-title">' + icon('folder', 14) + ' Files (' + results.files.length + ')</div>';
    results.files.slice(0, 15).forEach(f => {
      const name = f.relative_path || f.name || '?';
      const highlighted = name.replace(new RegExp(`(${escapeRegex(query)})`, 'gi'), '<span class="sr-highlight">$1</span>');
      html += `<div class="sr-item" onclick="switchTab('overview');toast('Found: ${esc(name)}','info',1500)">
        <span class="sr-icon" style="color:${langColor(f.language)}">●</span>
        <span class="sr-name">${highlighted}</span>
        <span class="sr-meta">${(f.lines || 0).toLocaleString()} lines • ${f.language || '?'}</span>
      </div>`;
    });
    if (results.files.length > 15) html += `<div class="sr-item"><span class="sr-meta">...and ${results.files.length - 15} more</span></div>`;
    html += '</div>';
  }

  if (results.deps.length) {
    html += '<div class="sr-group"><div class="sr-group-title">' + icon('package', 14) + ' Dependencies (' + results.deps.length + ')</div>';
    results.deps.slice(0, 10).forEach(d => {
      const highlighted = d.name.replace(new RegExp(`(${escapeRegex(query)})`, 'gi'), '<span class="sr-highlight">$1</span>');
      html += `<div class="sr-item" onclick="switchTab('overview');toast('Found: ${esc(d.name)}','info',1500)">
        <span class="sr-icon">${icon('package', 12)}</span>
        <span class="sr-name">${highlighted}</span>
        <span class="sr-meta">${d.display_version} • ${d.scope}</span>
      </div>`;
    });
    html += '</div>';
  }

  if (results.findings.length) {
    html += '<div class="sr-group"><div class="sr-group-title">' + icon('alert-triangle', 14) + ' Findings (' + results.findings.length + ')</div>';
    results.findings.slice(0, 10).forEach(f => {
      const sIcon = f.severity === 'critical' ? '<span class="sev-dot sev-critical"></span>' : f.severity === 'high' ? '<span class="sev-dot sev-high"></span>' : f.severity === 'medium' ? '<span class="sev-dot sev-medium"></span>' : '<span class="sev-dot sev-low"></span>';
      html += `<div class="sr-item" onclick="switchTab('security');toast('Finding: ${esc(f.title)}','info',1500)">
        <span class="sr-icon">${sIcon}</span>
        <span class="sr-name">${esc(f.title)}</span>
        <span class="sr-meta">${f.severity}</span>
      </div>`;
    });
    html += '</div>';
  }

  if (!html) {
    html = '<div style="padding:20px;text-align:center;color:var(--text-muted);font-size:12px">No results found for "' + esc(query) + '"</div>';
  }

  container.innerHTML = html;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ═══════════════════════════════════════════════════════
//  PHASE 5E — FULLSCREEN CHARTS
// ═══════════════════════════════════════════════════════

function enterFullscreen(btn) {
  const card = btn.closest('.chart-fullscreenable');
  if (!card) return;

  const overlay = document.getElementById('fsOverlay');
  const body = document.getElementById('fsBody');
  const title = document.getElementById('fsTitle');
  if (!overlay || !body) return;

  // Get chart title from card header
  const cardTitle = card.querySelector('.card-t');
  title.textContent = cardTitle ? cardTitle.textContent : 'Chart';

  // Clone the chart container into fullscreen
  const chartContainer = card.querySelector('.chart-container');
  if (!chartContainer) return;

  body.innerHTML = '';
  const clone = chartContainer.cloneNode(true);
  clone.style.width = '100%';
  clone.style.minHeight = '80vh';
  body.appendChild(clone);

  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';

  // Close on Escape
  const escHandler = (e) => {
    if (e.key === 'Escape') { exitFullscreen(); document.removeEventListener('keydown', escHandler); }
  };
  document.addEventListener('keydown', escHandler);
}

function exitFullscreen() {
  const overlay = document.getElementById('fsOverlay');
  if (overlay) overlay.classList.remove('active');
  document.body.style.overflow = '';
}

// ═══════════════════════════════════════════════════════
//  PHASE 5E — CELEBRATION EFFECTS
// ═══════════════════════════════════════════════════════

function triggerCelebration() {
  const canvas = document.getElementById('celebrationCanvas');
  if (!canvas) return;

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext('2d');

  const particles = [];
  const colors = [
    '#ee6018', '#22c55e', '#22c55e', '#fdcb6e',
    '#ee6018', '#06b6d4', '#ff6b6b', '#ffd93d',
    '#ee6018', '#06b6d4', '#ee6018', '#06b6d4',
  ];

  // Create burst particles
  for (let i = 0; i < 150; i++) {
    const angle = (Math.PI * 2 * i) / 150 + (Math.random() - 0.5) * 0.5;
    const speed = 3 + Math.random() * 8;
    const cx = canvas.width / 2;
    const cy = canvas.height * 0.35;
    particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      r: 2 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      decay: 0.008 + Math.random() * 0.012,
      gravity: 0.08 + Math.random() * 0.04,
      shape: Math.random() > 0.5 ? 'circle' : 'rect',
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.15,
    });
  }

  // Confetti ribbon particles
  for (let i = 0; i < 80; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * 200,
      vx: (Math.random() - 0.5) * 2,
      vy: 1 + Math.random() * 3,
      r: 3 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      decay: 0.003 + Math.random() * 0.005,
      gravity: 0.02,
      shape: 'ribbon',
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.2,
      w: 4 + Math.random() * 6,
      h: 8 + Math.random() * 14,
    });
  }

  let frame = 0;
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = 0;

    particles.forEach(p => {
      if (p.alpha <= 0) return;
      alive++;

      p.x += p.vx;
      p.vy += p.gravity;
      p.y += p.vy;
      p.vx *= 0.99;
      p.alpha -= p.decay;
      p.rotation += p.rotSpeed;

      if (p.alpha <= 0) return;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;

      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'rect') {
        ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
      } else if (p.shape === 'ribbon') {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }

      ctx.restore();
    });

    frame++;
    if (alive > 0 && frame < 300) {
      requestAnimationFrame(animate);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  animate();
  toast('Excellent health score! Your repo is in great shape!', 'success', 4000);
}

// ═══════════════════════════════════════════════════════
//  PHASE 5E — PRINT / PDF EXPORT
// ═══════════════════════════════════════════════════════

function printReport() {
  if (!scanResult) { toast('Scan a repo first', 'warning'); return; }
  toast('Preparing print view...', 'info', 2000);

  // Make all tabs visible for printing
  document.querySelectorAll('.tab-content').forEach(t => t.classList.add('active'));

  // Trigger charts render if not done
  if (!chartsRendered && scanResult) {
    renderAllCharts(scanResult);
  }

  setTimeout(() => {
    window.print();
    // Restore tab state after print dialog
    setTimeout(() => {
      const activeTab = document.querySelector('.tab.active');
      if (activeTab) {
        document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
        const tabName = activeTab.dataset.tab;
        document.getElementById('tab-' + tabName)?.classList.add('active');
      }
    }, 500);
  }, 300);
}

// ── Utility ───────────────────────────────────────────

function esc(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = String(str);
  return div.innerHTML;
}

function langColor(lang) {
  return LANG_COLORS[lang] || DEFAULT_COLOR;
}

// ═══════════════════════════════════════════════════════
//  PHASE 5F — SKELETON LOADING SCREENS
// ═══════════════════════════════════════════════════════

function showSkeleton() {
  const skel = document.getElementById('skeletonScreen');
  if (skel) skel.classList.add('active');
}
function hideSkeleton() {
  const skel = document.getElementById('skeletonScreen');
  if (skel) skel.classList.remove('active');
}

// ═══════════════════════════════════════════════════════
//  PHASE 5F — SOUND EFFECTS SYSTEM
// ═══════════════════════════════════════════════════════

const audioCtx = typeof AudioContext !== 'undefined' ? new AudioContext() : null;

function initSound() {
  updateSoundIcon();
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  localStorage.setItem('pinger_sound', JSON.stringify(soundEnabled));
  updateSoundIcon();
  toast(`Sound ${soundEnabled ? 'enabled' : 'muted'}`, 'info', 1200);
}

function updateSoundIcon() {
  const btn = document.getElementById('soundToggle');
  if (btn) btn.innerHTML = soundEnabled ? icon('volume-2', 16) : icon('volume-x', 16);
}

function playSound(type) {
  if (!soundEnabled || !audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();

    if (type === 'scan') {
      // Rising sweep — scanning begins
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(800, audioCtx.currentTime + 0.3);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.4);
    }

    if (type === 'complete') {
      // Success chime — three ascending tones
      [0, 0.12, 0.24].forEach((delay, i) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = [523, 659, 784][i]; // C5, E5, G5
        gain.gain.setValueAtTime(0.06, audioCtx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + 0.25);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(audioCtx.currentTime + delay);
        osc.stop(audioCtx.currentTime + delay + 0.25);
      });
    }

    if (type === 'click') {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1200;
      gain.gain.setValueAtTime(0.03, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.06);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.06);
    }

    if (type === 'error') {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(400, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(200, audioCtx.currentTime + 0.2);
      gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.25);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.25);
    }
  } catch (e) { /* AudioContext may not be available */ }
}

// ═══════════════════════════════════════════════════════
//  PHASE 5F — BADGE / SHIELD GENERATOR
// ═══════════════════════════════════════════════════════

function openBadgeModal() {
  if (!scanResult) { toast('Scan a repo first', 'warning'); return; }
  const overlay = document.getElementById('badgeOverlay');
  if (!overlay) return;
  overlay.classList.add('active');
  renderBadges();
  // Bind checkbox changes
  document.querySelectorAll('.badge-opt input').forEach(cb => {
    cb.removeEventListener('change', renderBadges);
    cb.addEventListener('change', renderBadges);
  });
  playSound('click');
}

function closeBadgeModal() {
  const overlay = document.getElementById('badgeOverlay');
  if (overlay) overlay.classList.remove('active');
}

function renderBadges() {
  if (!scanResult) return;
  const r = scanResult;
  const health = r.analysis.health;
  const sec = r.analysis.security;
  const preview = document.getElementById('badgePreview');
  const mdArea = document.getElementById('badgeMarkdown');
  const htmlArea = document.getElementById('badgeHtml');

  const badges = [];

  const makeBadge = (label, message, color) => {
    // shields.io static badge URL
    const url = `https://img.shields.io/badge/${encodeURIComponent(label)}-${encodeURIComponent(message)}-${color}?style=for-the-badge`;
    return { url, label, message };
  };

  if (document.getElementById('badgeHealth')?.checked) {
    const color = health.total >= 80 ? '00b894' : health.total >= 60 ? 'fdcb6e' : 'd63031';
    badges.push(makeBadge('PINGER Health', `${health.grade} ${health.total}/100`, color));
  }
  if (document.getElementById('badgeSecurity')?.checked) {
    const color = sec.score >= 80 ? '00b894' : sec.score >= 60 ? 'fdcb6e' : 'd63031';
    badges.push(makeBadge('Security', `${sec.grade} ${sec.score}/100`, color));
  }
  if (document.getElementById('badgeFiles')?.checked) {
    badges.push(makeBadge('Files', r.manifest.total_files.toLocaleString(), '22c55e'));
  }
  if (document.getElementById('badgeLines')?.checked) {
    badges.push(makeBadge('Lines', r.manifest.total_lines.toLocaleString(), 'ee6018'));
  }
  if (document.getElementById('badgeDeps')?.checked) {
    badges.push(makeBadge('Dependencies', `${r.dependency_report.total}`, '06b6d4'));
  }
  if (document.getElementById('badgeLang')?.checked) {
    badges.push(makeBadge('Language', r.manifest.primary_language, '3178c6'));
  }

  // Preview
  preview.innerHTML = badges.map(b =>
    `<img src="${b.url}" alt="${b.label}" style="height:28px" />`
  ).join('');

  // Markdown code
  mdArea.value = badges.map(b => `![${b.label}](${b.url})`).join('\n');

  // HTML code
  htmlArea.value = badges.map(b => `<img src="${b.url}" alt="${b.label}" />`).join('\n');
}

function copyBadgeCode(id) {
  const area = document.getElementById(id);
  if (!area) return;
  navigator.clipboard.writeText(area.value).then(() => {
    toast('Badge code copied to clipboard!', 'success', 2000);
    playSound('click');
  });
}

// ═══════════════════════════════════════════════════════
//  PHASE 5F — SORTABLE DATA TABLE
// ═══════════════════════════════════════════════════════

function renderDataTable(r) {
  if (!r) return;
  const container = document.getElementById('dataTable');
  const footer = document.getElementById('dtFooter');
  const showingEl = document.getElementById('dtShowing');
  const tableCount = document.getElementById('tableCount');
  if (!container) return;

  const files = r.manifest.files || [];
  if (!files.length) {
    container.innerHTML = '<div style="color:var(--text-muted);padding:20px;text-align:center;font-size:12px">No file data</div>';
    return;
  }

  // Populate language filter dropdown (once)
  const langFilter = document.getElementById('dtLangFilter');
  if (langFilter && langFilter.options.length <= 1) {
    const langs = [...new Set(files.map(f => f.language).filter(Boolean))].sort();
    langs.forEach(l => {
      const opt = document.createElement('option');
      opt.value = l; opt.textContent = l;
      langFilter.appendChild(opt);
    });
  }

  // Apply filters
  const filterText = (document.getElementById('dtFilter')?.value || '').toLowerCase();
  const filterLang = document.getElementById('dtLangFilter')?.value || '';

  let filtered = files.filter(f => {
    const name = (f.relative_path || f.name || '').toLowerCase();
    if (filterText && !name.includes(filterText)) return false;
    if (filterLang && f.language !== filterLang) return false;
    return true;
  });

  // Sort
  filtered.sort((a, b) => {
    let va, vb;
    if (dtSortCol === 'name') { va = (a.relative_path || a.name || ''); vb = (b.relative_path || b.name || ''); }
    else if (dtSortCol === 'lines') { va = a.lines || 0; vb = b.lines || 0; }
    else if (dtSortCol === 'size') { va = a.size || 0; vb = b.size || 0; }
    else if (dtSortCol === 'language') { va = a.language || ''; vb = b.language || ''; }
    else { va = a.lines || 0; vb = b.lines || 0; }

    if (typeof va === 'string') {
      return dtSortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
    }
    return dtSortDir === 'asc' ? va - vb : vb - va;
  });

  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / DT_PAGE_SIZE));
  if (dtPage >= totalPages) dtPage = totalPages - 1;

  const pageFiles = filtered.slice(dtPage * DT_PAGE_SIZE, (dtPage + 1) * DT_PAGE_SIZE);

  if (tableCount) tableCount.textContent = `${totalFiltered} files`;
  if (showingEl) showingEl.textContent = `${dtPage * DT_PAGE_SIZE + 1}-${Math.min((dtPage + 1) * DT_PAGE_SIZE, totalFiltered)} of ${totalFiltered}`;

  const sortClass = (col) => dtSortCol === col ? (dtSortDir === 'asc' ? 'sorted-asc' : 'sorted-desc') : '';

  let html = `<table class="data-table">
    <thead><tr>
      <th class="${sortClass('name')}" data-col="name"># File Path</th>
      <th class="${sortClass('language')}" data-col="language">Language</th>
      <th class="${sortClass('lines')}" data-col="lines">Lines</th>
      <th class="${sortClass('size')}" data-col="size">Size</th>
    </tr></thead><tbody>`;

  pageFiles.forEach((f, i) => {
    const name = f.relative_path || f.name || '?';
    const color = langColor(f.language);
    const sizeStr = f.size ? (f.size < 1024 ? f.size + ' B' : f.size < 1048576 ? (f.size / 1024).toFixed(1) + ' KB' : (f.size / 1048576).toFixed(2) + ' MB') : '—';
    html += `<tr>
      <td class="dt-path" title="${esc(name)}">${esc(name)}</td>
      <td class="dt-lang"><span class="dt-lang-dot" style="background:${color}"></span>${esc(f.language || '—')}</td>
      <td class="dt-lines">${(f.lines || 0).toLocaleString()}</td>
      <td class="dt-size">${sizeStr}</td>
    </tr>`;
  });

  html += '</tbody></table>';
  container.innerHTML = html;

  // Sort click handlers
  container.querySelectorAll('thead th').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.col;
      if (dtSortCol === col) { dtSortDir = dtSortDir === 'asc' ? 'desc' : 'asc'; }
      else { dtSortCol = col; dtSortDir = col === 'name' || col === 'language' ? 'asc' : 'desc'; }
      playSound('click');
      renderDataTable(r);
    });
  });

  // Pagination
  if (footer && totalPages > 1) {
    let pHtml = `<span>Page ${dtPage + 1} of ${totalPages}</span><div class="dt-page-btns">`;
    pHtml += `<button class="dt-page-btn" ${dtPage === 0 ? 'disabled' : ''} onclick="dtGoPage(${dtPage - 1})">‹</button>`;
    for (let p = 0; p < Math.min(totalPages, 7); p++) {
      const pg = totalPages <= 7 ? p : (dtPage < 4 ? p : dtPage > totalPages - 4 ? totalPages - 7 + p : dtPage - 3 + p);
      pHtml += `<button class="dt-page-btn ${pg === dtPage ? 'active' : ''}" onclick="dtGoPage(${pg})">${pg + 1}</button>`;
    }
    pHtml += `<button class="dt-page-btn" ${dtPage >= totalPages - 1 ? 'disabled' : ''} onclick="dtGoPage(${dtPage + 1})">›</button></div>`;
    footer.innerHTML = pHtml;
  } else if (footer) {
    footer.innerHTML = `<span>${totalFiltered} files</span>`;
  }
}

// Global so onclick can access it
window.dtGoPage = function (page) {
  dtPage = page;
  renderDataTable(scanResult);
};

// ═══════════════════════════════════════════════════════
//  PHASE 5F — MONITOR MODE (AUTO-REFRESH)
// ═══════════════════════════════════════════════════════

function toggleMonitor() {
  if (monitorTimer) {
    stopMonitor();
  } else {
    startMonitor();
  }
}

function startMonitor() {
  if (!scanResult) { toast('Scan a repo first before monitoring', 'warning'); return; }

  const intervalSec = 60;
  const banner = document.getElementById('monitorBanner');
  const countdownEl = document.getElementById('monitorCountdown');
  const intervalEl = document.getElementById('monitorInterval');

  if (banner) banner.style.display = 'flex';
  if (intervalEl) intervalEl.textContent = intervalSec;

  let remaining = intervalSec;
  if (countdownEl) countdownEl.textContent = remaining + 's';

  // Countdown every second
  monitorCountdown = setInterval(() => {
    remaining--;
    if (countdownEl) countdownEl.textContent = remaining + 's';
    if (remaining <= 0) remaining = intervalSec;
  }, 1000);

  // Auto-rescan every interval
  monitorTimer = setInterval(() => {
    remaining = intervalSec;
    toast('Monitor: Re-scanning...', 'info', 2000);
    playSound('scan');
    startScan();
  }, intervalSec * 1000);

  toast(`Monitor Mode ON — re-scanning every ${intervalSec}s`, 'success', 3000);
  playSound('click');

  // Update button style
  const btn = document.getElementById('monitorBtn');
  if (btn) { btn.innerHTML = icon('radio', 16) + ' ' + icon('circle-dot', 12); btn.title = 'Stop Monitor (W)'; }
}

function stopMonitor() {
  if (monitorTimer) { clearInterval(monitorTimer); monitorTimer = null; }
  if (monitorCountdown) { clearInterval(monitorCountdown); monitorCountdown = null; }

  const banner = document.getElementById('monitorBanner');
  if (banner) banner.style.display = 'none';

  const btn = document.getElementById('monitorBtn');
  if (btn) { btn.innerHTML = icon('radio', 16); btn.title = 'Monitor Mode (W)'; }

  toast('Monitor Mode OFF', 'info', 1500);
}
// Make stopMonitor available globally for onclick
window.stopMonitor = stopMonitor;

// ═══════════════════════════════════════════════════════
//  PHASE 5G — ANIMATED SPLASH SCREEN
// ═══════════════════════════════════════════════════════

function initSplash() {
  const splash = document.getElementById('splashScreen');
  if (!splash) return;
  if (pingerSettings.splash === false) {
    splash.classList.add('hidden');
    return;
  }

  // Particle burst on splash canvas
  const canvas = document.getElementById('splashCanvas');
  if (canvas) {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    const particles = [];
    const colors = ['#ee6018', '#22c55e', '#06b6d4', '#ee6018', '#22c55e', '#fdcb6e'];
    for (let i = 0; i < 80; i++) {
      particles.push({
        x: canvas.width / 2 + (Math.random() - 0.5) * 100,
        y: canvas.height / 2 + (Math.random() - 0.5) * 100,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2,
        r: 1.5 + Math.random() * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
        alpha: 0.3 + Math.random() * 0.5,
      });
    }
    let frame = 0;
    function drawSplashParticles() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        // Slow drift toward center
        const dx = canvas.width / 2 - p.x;
        const dy = canvas.height / 2 - p.y;
        p.vx += dx * 0.0001; p.vy += dy * 0.0001;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha * 0.6;
        ctx.fill();
      });
      // Draw connecting lines between nearby particles
      ctx.globalAlpha = 0.06;
      ctx.strokeStyle = '#ee6018';
      ctx.lineWidth = 0.5;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          if (dx * dx + dy * dy < 8000) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }
      ctx.globalAlpha = 1;
      frame++;
      if (frame < 300 && !splash.classList.contains('exiting')) {
        requestAnimationFrame(drawSplashParticles);
      }
    }
    drawSplashParticles();
  }

  // Animate the progress bar
  setTimeout(() => {
    const fill = document.getElementById('splashBarFill');
    if (fill) fill.style.width = '100%';
  }, 200);

  // Exit splash after animation
  setTimeout(() => {
    splash.classList.add('exiting');
    setTimeout(() => splash.classList.add('hidden'), 600);
  }, 2400);
}

// ═══════════════════════════════════════════════════════
//  PHASE 5G — GUIDED TOUR SYSTEM
// ═══════════════════════════════════════════════════════

const TOUR_STEPS = [
  {
    target: '#scoreCards',
    title: 'Score Cards',
    desc: 'Your repo\'s vital signs at a glance — health score, file count, lines of code, and dependencies. Each card has sparkline mini-charts showing breakdowns.',
  },
  {
    target: '#tabBar',
    title: 'Tab Navigation',
    desc: 'Switch between 5 powerful views: Overview, Visualizations, Git History, Security & Quality, and AI Insights. Press 1-5 as keyboard shortcuts!',
  },
  {
    target: '.top-bar-right',
    title: 'Toolbar',
    desc: 'Your command center — search, themes, monitor mode, sound effects, badges, settings, QR sharing, history, exports, and more. Press Ctrl+K for the Command Palette.',
  },
  {
    target: '#statsTicker',
    title: 'Stats Ticker',
    desc: 'A scrolling ticker showing live stats about the scanned repository — health, files, security, quality, and architecture details.',
  },
  {
    target: '#tab-overview',
    title: 'Overview Tab',
    desc: 'Deep dive into your tech stack, version matrix, architecture patterns, dependencies, sortable data table with pagination, and an interactive file tree explorer.',
  },
  {
    target: '#insightsSummary',
    title: 'AI Insights Summary',
    desc: 'When AI analysis is available, this card shows a typing-animated one-liner summary of your codebase. It appears automatically after each scan.',
  },
  {
    target: '#perfPulse',
    title: 'Performance Pulse',
    desc: 'See how fast PINGER scanned your repo — scan duration, file processing rate, and AI analysis time with a real-time heartbeat animation.',
  },
];

function startTour() {
  if (!scanResult) { toast('Scan a repo first to take the tour!', 'warning'); return; }
  tourStep = 0;
  tourActive = true;
  const overlay = document.getElementById('tourOverlay');
  if (overlay) { overlay.style.display = 'block'; }
  showTourStep();
  playSound('click');
  announce('Guided tour started. Step 1 of ' + TOUR_STEPS.length);
}

function showTourStep() {
  if (tourStep >= TOUR_STEPS.length) { endTour(); return; }
  const step = TOUR_STEPS[tourStep];
  const target = document.querySelector(step.target);

  // Update popup content
  document.getElementById('tourTitle').textContent = step.title;
  document.getElementById('tourDesc').textContent = step.desc;
  document.getElementById('tourStepBadge').textContent = `${tourStep + 1}/${TOUR_STEPS.length}`;

  // Update dots
  const dotsEl = document.getElementById('tourDots');
  dotsEl.innerHTML = TOUR_STEPS.map((_, i) =>
    `<span class="tour-dot ${i === tourStep ? 'active' : i < tourStep ? 'done' : ''}"></span>`
  ).join('');

  // Update button text
  const nextBtn = document.getElementById('tourNext');
  nextBtn.textContent = tourStep === TOUR_STEPS.length - 1 ? 'Finish' : 'Next →';

  // Position spotlight
  const spotlight = document.getElementById('tourSpotlight');
  if (target) {
    const rect = target.getBoundingClientRect();
    const pad = 12;
    spotlight.style.left = (rect.left - pad) + 'px';
    spotlight.style.top = (rect.top - pad) + 'px';
    spotlight.style.width = (rect.width + pad * 2) + 'px';
    spotlight.style.height = (rect.height + pad * 2) + 'px';
    spotlight.style.display = 'block';

    // Scroll target into view
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // Position popup near target
    const popup = document.getElementById('tourPopup');
    const popupW = 380;
    let left = rect.left + rect.width / 2 - popupW / 2;
    let top = rect.bottom + pad + 16;
    // Keep on screen
    if (left < 20) left = 20;
    if (left + popupW > window.innerWidth - 20) left = window.innerWidth - popupW - 20;
    if (top + 200 > window.innerHeight) top = rect.top - 220;
    popup.style.left = left + 'px';
    popup.style.top = top + 'px';
  } else {
    spotlight.style.display = 'none';
    // Center popup
    const popup = document.getElementById('tourPopup');
    popup.style.left = '50%';
    popup.style.top = '50%';
    popup.style.transform = 'translate(-50%, -50%)';
  }
}

function nextTourStep() {
  tourStep++;
  if (tourStep >= TOUR_STEPS.length) { endTour(); return; }
  showTourStep();
  playSound('click');
}

function endTour() {
  tourActive = false;
  const overlay = document.getElementById('tourOverlay');
  if (overlay) overlay.style.display = 'none';
  if (tourStep >= TOUR_STEPS.length) {
    toast('Tour complete! You\'re now a PINGER pro!', 'success', 4000);
    playSound('complete');
  }
}

// Wire tour buttons
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('tourNext')?.addEventListener('click', nextTourStep);
  document.getElementById('tourSkip')?.addEventListener('click', endTour);
});

// ═══════════════════════════════════════════════════════
//  PHASE 5G — SETTINGS PANEL
// ═══════════════════════════════════════════════════════

function openSettings() {
  const overlay = document.getElementById('settingsOverlay');
  if (!overlay) return;
  overlay.classList.add('active');
  // Load current settings into UI
  const s = pingerSettings;
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) { if (el.type === 'checkbox') el.checked = val !== false; else el.value = val || el.options?.[1]?.value || ''; } };
  setVal('settAnimSpeed', s.animSpeed);
  setVal('settDefaultTab', s.defaultTab);
  setVal('settTickerSpeed', s.tickerSpeed);
  setVal('settParticles', s.particles);
  setVal('settAutoExpand', s.autoExpand);
  setVal('settSplash', s.splash);
  setVal('settInsights', s.insights);

  // Bind change handlers
  ['settAnimSpeed', 'settDefaultTab', 'settTickerSpeed', 'settParticles', 'settAutoExpand', 'settSplash', 'settInsights'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.onchange = saveSettings;
    }
  });

  playSound('click');
}

function closeSettings() {
  const overlay = document.getElementById('settingsOverlay');
  if (overlay) overlay.classList.remove('active');
}

function saveSettings() {
  pingerSettings = {
    animSpeed: document.getElementById('settAnimSpeed')?.value || 'normal',
    defaultTab: document.getElementById('settDefaultTab')?.value || 'overview',
    tickerSpeed: document.getElementById('settTickerSpeed')?.value || '30',
    particles: document.getElementById('settParticles')?.value || 'normal',
    autoExpand: document.getElementById('settAutoExpand')?.checked ?? false,
    splash: document.getElementById('settSplash')?.checked ?? true,
    insights: document.getElementById('settInsights')?.checked ?? true,
  };
  localStorage.setItem('pinger_settings', JSON.stringify(pingerSettings));
  applySettings();
  toast('Settings saved', 'success', 1500);
}

function loadSettings() {
  pingerSettings = JSON.parse(localStorage.getItem('pinger_settings') || '{}');
  applySettings();
}

function applySettings() {
  const s = pingerSettings;
  // Ticker speed
  const ticker = document.getElementById('tickerTrack');
  if (ticker) {
    const speed = s.tickerSpeed || '30';
    ticker.style.animationDuration = speed + 's';
  }
}

function resetSettings() {
  pingerSettings = {};
  localStorage.removeItem('pinger_settings');
  const setDef = (id, val) => { const el = document.getElementById(id); if (el) { if (el.type === 'checkbox') el.checked = val; else el.value = val; } };
  setDef('settAnimSpeed', 'normal');
  setDef('settDefaultTab', 'overview');
  setDef('settTickerSpeed', '30');
  setDef('settParticles', 'normal');
  setDef('settAutoExpand', false);
  setDef('settSplash', true);
  setDef('settInsights', true);
  applySettings();
  toast('Settings reset to defaults', 'info', 2000);
}
window.closeSettings = closeSettings;
window.resetSettings = resetSettings;

// ═══════════════════════════════════════════════════════
//  PHASE 5G — QR CODE SHARE (CANVAS-BASED)
// ═══════════════════════════════════════════════════════

function openQRModal() {
  if (!scanResult) { toast('Scan a repo first', 'warning'); return; }
  const overlay = document.getElementById('qrOverlay');
  if (!overlay) return;
  overlay.classList.add('active');
  renderQRCode();
  playSound('click');
}

function closeQRModal() {
  const overlay = document.getElementById('qrOverlay');
  if (overlay) overlay.classList.remove('active');
}
window.closeQRModal = closeQRModal;

function renderQRCode() {
  if (!scanResult) return;
  const repoName = scanResult.repo.full_name || '';
  const shareUrl = `${window.location.origin}${window.location.pathname}?repo=${encodeURIComponent(repoName)}`;

  document.getElementById('qrRepo').textContent = repoName;
  document.getElementById('qrUrl').textContent = shareUrl;

  const canvas = document.getElementById('qrCanvas');
  const ctx = canvas.getContext('2d');
  const size = 256;
  canvas.width = size;
  canvas.height = size;

  // Generate QR code using a simple encoding visualization
  // We create a deterministic pattern from the URL that looks like a QR code
  const data = encodeQRData(shareUrl);
  const moduleSize = Math.floor(size / data.length);
  const offset = Math.floor((size - moduleSize * data.length) / 2);

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);

  // Draw modules
  ctx.fillStyle = '#1a1a2e';
  for (let row = 0; row < data.length; row++) {
    for (let col = 0; col < data.length; col++) {
      if (data[row][col]) {
        ctx.fillRect(
          offset + col * moduleSize,
          offset + row * moduleSize,
          moduleSize - 1,
          moduleSize - 1
        );
      }
    }
  }

  // Add finder patterns (the three large squares in QR codes)
  drawFinderPattern(ctx, offset, offset, moduleSize);
  drawFinderPattern(ctx, offset + (data.length - 7) * moduleSize, offset, moduleSize);
  drawFinderPattern(ctx, offset, offset + (data.length - 7) * moduleSize, moduleSize);

  // Center logo
  const logoSize = moduleSize * 5;
  const logoPos = (size - logoSize) / 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(logoPos - 4, logoPos - 4, logoSize + 8, logoSize + 8);
  // Purple accent square
  const grad = ctx.createLinearGradient(logoPos, logoPos, logoPos + logoSize, logoPos + logoSize);
  grad.addColorStop(0, '#ee6018');
  grad.addColorStop(1, '#22c55e');
  ctx.fillStyle = grad;
  const r = 4;
  ctx.beginPath();
  ctx.roundRect(logoPos, logoPos, logoSize, logoSize, r);
  ctx.fill();
  // P letter
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${logoSize * 0.6}px Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P', size / 2, size / 2 + 1);
}

function encodeQRData(str) {
  // Generate a deterministic 29x29 grid from the string
  const gridSize = 29;
  const grid = [];
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }

  for (let row = 0; row < gridSize; row++) {
    grid[row] = [];
    for (let col = 0; col < gridSize; col++) {
      // Finder pattern areas — leave empty (drawn separately)
      const inFinder1 = row < 8 && col < 8;
      const inFinder2 = row < 8 && col >= gridSize - 8;
      const inFinder3 = row >= gridSize - 8 && col < 8;

      if (inFinder1 || inFinder2 || inFinder3) {
        grid[row][col] = 0;
      } else {
        // Deterministic pseudo-random based on position + hash
        const seed = (hash * (row + 1) * 31 + (col + 1) * 37 + row * col * 7) & 0xFFFF;
        grid[row][col] = (seed % 3 !== 0) ? 1 : 0;
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < gridSize - 8; i++) {
    grid[6][i] = i % 2 === 0 ? 1 : 0;
    grid[i][6] = i % 2 === 0 ? 1 : 0;
  }

  return grid;
}

function drawFinderPattern(ctx, x, y, ms) {
  // Outer black ring
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(x, y, ms * 7, ms * 7);
  // Inner white ring
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + ms, y + ms, ms * 5, ms * 5);
  // Center black square
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(x + ms * 2, y + ms * 2, ms * 3, ms * 3);
}

function downloadQR() {
  const canvas = document.getElementById('qrCanvas');
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = `pinger-qr-${(scanResult?.repo?.full_name || 'scan').replace('/', '-')}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  toast('QR code downloaded!', 'success', 2000);
}
window.downloadQR = downloadQR;

// ═══════════════════════════════════════════════════════
//  PHASE 5G — INSIGHTS SUMMARY CARD (TYPING EFFECT)
// ═══════════════════════════════════════════════════════

function renderInsightsSummary(r) {
  if (pingerSettings.insights === false) return;
  const container = document.getElementById('insightsSummary');
  const textEl = document.getElementById('insightsText');
  if (!container || !textEl) return;

  // Build a smart one-liner from scan data
  const h = r.analysis.health;
  const sec = r.analysis.security;
  const q = r.analysis.quality;
  const arch = r.analysis.architecture;
  const ai = r.analysis.ai_insights;

  let summary = '';

  // Use AI summary if available
  if (ai?.summary) {
    // Take first sentence
    const firstSentence = ai.summary.split(/[.!?]/)[0];
    summary = firstSentence.trim() + '.';
  } else {
    // Build smart summary from data
    const gradeDesc = h.total >= 90 ? 'exceptional' : h.total >= 80 ? 'excellent' : h.total >= 70 ? 'good' : h.total >= 50 ? 'decent' : 'needs work';
    const langCount = Object.keys(r.manifest.languages || {}).length;
    summary = `${r.repo.full_name} is a ${gradeDesc} ${r.manifest.primary_language} project with ${r.manifest.total_files.toLocaleString()} files across ${langCount} languages. `;
    summary += arch.pattern !== 'Unknown' ? `Architecture: ${arch.pattern}. ` : '';
    summary += sec.critical_count > 0 ? `${sec.critical_count} critical security issue${sec.critical_count > 1 ? 's' : ''} found. ` : 'No critical security issues detected. ';
    summary += q.has_tests ? `Tests present (${Math.round(q.test_ratio * 100)}% ratio). ` : 'No test suite detected. ';
    summary += `Overall health: ${h.grade} (${h.total}/100).`;
  }

  container.style.display = 'flex';
  textEl.textContent = '';

  // Typing animation
  let charIdx = 0;
  const cursor = container.querySelector('.insights-cursor');
  function typeChar() {
    if (charIdx < summary.length) {
      textEl.textContent += summary[charIdx];
      charIdx++;
      const speed = pingerSettings.animSpeed === 'fast' ? 15 : pingerSettings.animSpeed === 'slow' ? 50 : 25;
      setTimeout(typeChar, speed);
    } else {
      // Remove cursor after a delay
      setTimeout(() => { if (cursor) cursor.style.display = 'none'; }, 2000);
    }
  }
  if (cursor) cursor.style.display = 'inline-block';
  setTimeout(typeChar, 600);
}

// ═══════════════════════════════════════════════════════
//  PHASE 5G — PERFORMANCE PULSE WIDGET
// ═══════════════════════════════════════════════════════

function renderPerfPulse(r) {
  const container = document.getElementById('perfPulse');
  if (!container) return;
  container.style.display = 'flex';

  // Stats
  const scanTime = r.scan_duration_ms;
  const scanTimeStr = scanTime < 1000 ? `${Math.round(scanTime)}ms` : `${(scanTime / 1000).toFixed(1)}s`;
  const filesPerSec = scanTime > 0 ? Math.round(r.manifest.total_files / (scanTime / 1000)) : '∞';
  const aiTime = r.analysis.ai_insights?.token_usage?.total_time_ms;
  const aiTimeStr = aiTime ? (aiTime < 1000 ? `${Math.round(aiTime)}ms` : `${(aiTime / 1000).toFixed(1)}s`) : 'N/A';

  document.getElementById('perfScanTime').innerHTML = `${icon('timer', 14)} Scan: <strong>${scanTimeStr}</strong>`;
  document.getElementById('perfFileRate').innerHTML = `${icon('folder', 14)} ${filesPerSec} <strong>files/s</strong>`;
  document.getElementById('perfAiTime').innerHTML = `${icon('brain', 14)} AI: <strong>${aiTimeStr}</strong>`;

  // Animated heartbeat pulse on canvas
  const canvas = document.getElementById('pulseCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  let offset = 0;

  function drawPulse() {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
    ctx.shadowBlur = 6;
    ctx.shadowColor = '#22c55e';
    ctx.beginPath();

    for (let x = 0; x < w; x++) {
      const t = (x + offset) / w;
      let y = h / 2;
      // Heartbeat shape
      const phase = (t * 4) % 1;
      if (phase > 0.3 && phase < 0.35) {
        y -= 15; // first peak up
      } else if (phase > 0.35 && phase < 0.4) {
        y += 8; // dip
      } else if (phase > 0.4 && phase < 0.5) {
        y -= 22; // main peak
      } else if (phase > 0.5 && phase < 0.55) {
        y += 6;
      } else {
        y += Math.sin(t * Math.PI * 2) * 1; // flatline with tiny wobble
      }

      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Moving dot at right edge
    const lastY = h / 2;
    ctx.beginPath();
    ctx.arc(w - 4, lastY, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#22c55e';
    ctx.fill();

    offset += 1.5;
    if (container.style.display !== 'none') {
      requestAnimationFrame(drawPulse);
    }
  }
  drawPulse();
}

// ═══════════════════════════════════════════════════════
//  PHASE 5G — EASTER EGGS
// ═══════════════════════════════════════════════════════

// Konami Code: ↑↑↓↓←→←→BA
const KONAMI_CODE = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

function initKonamiCode() {
  document.addEventListener('keydown', (e) => {
    konamiBuffer.push(e.key);
    if (konamiBuffer.length > KONAMI_CODE.length) konamiBuffer.shift();
    if (konamiBuffer.join(',') === KONAMI_CODE.join(',')) {
      konamiBuffer = [];
      activatePartyMode();
    }
  });
}

function activatePartyMode() {
  toast('PARTY MODE ACTIVATED!', 'success', 5000);
  playSound('complete');

  // Trigger celebration
  triggerCelebration();

  // Show party parrot
  let parrot = document.querySelector('.party-parrot');
  if (!parrot) {
    parrot = document.createElement('div');
    parrot.className = 'party-parrot';
    parrot.innerHTML = icon('bird', 32);
    document.body.appendChild(parrot);
  }
  parrot.classList.add('active');
  setTimeout(() => parrot.classList.remove('active'), 8000);

  // Toggle matrix rain briefly
  if (!matrixActive) {
    startMatrixRain();
    setTimeout(stopMatrixRain, 10000);
  }
}

function startMatrixRain() {
  matrixActive = true;
  let canvas = document.querySelector('.matrix-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'matrix-canvas';
    document.body.appendChild(canvas);
  }

  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  canvas.classList.add('active');

  const ctx = canvas.getContext('2d');
  const chars = 'ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍPINGER01';
  const fontSize = 14;
  const columns = Math.floor(canvas.width / fontSize);
  const drops = Array(columns).fill(0);

  function drawMatrix() {
    if (!matrixActive) return;
    ctx.fillStyle = 'rgba(7,7,13,0.06)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#22c55e';
    ctx.font = `${fontSize}px monospace`;

    for (let i = 0; i < drops.length; i++) {
      const char = chars[Math.floor(Math.random() * chars.length)];
      ctx.fillText(char, i * fontSize, drops[i] * fontSize);
      if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
        drops[i] = 0;
      }
      drops[i]++;
    }
    requestAnimationFrame(drawMatrix);
  }
  drawMatrix();
}

function stopMatrixRain() {
  matrixActive = false;
  const canvas = document.querySelector('.matrix-canvas');
  if (canvas) {
    canvas.classList.remove('active');
    setTimeout(() => canvas.remove(), 1000);
  }
}

// ═══════════════════════════════════════════════════════
//  PHASE 5G — ACCESSIBILITY (A11Y)
// ═══════════════════════════════════════════════════════

function announce(msg) {
  const live = document.getElementById('a11yLive');
  if (live) {
    live.textContent = '';
    setTimeout(() => { live.textContent = msg; }, 100);
  }
}

// Add ARIA labels to dynamic elements
function enhanceA11y() {
  // Tab bar
  const tabBar = document.getElementById('tabBar');
  if (tabBar) {
    tabBar.setAttribute('role', 'tablist');
    tabBar.querySelectorAll('.tab').forEach((tab, i) => {
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', tab.classList.contains('active'));
      tab.setAttribute('tabindex', tab.classList.contains('active') ? '0' : '-1');
    });
  }

  // Tab content panels
  document.querySelectorAll('.tab-content').forEach(panel => {
    panel.setAttribute('role', 'tabpanel');
  });

  // Score cards
  const scoreCards = document.getElementById('scoreCards');
  if (scoreCards) scoreCards.setAttribute('aria-label', 'Repository health metrics');

  // Toast container
  const toastC = document.getElementById('toastContainer');
  if (toastC) toastC.setAttribute('aria-live', 'polite');
}

// Enhance switchTab for a11y
const _originalSwitchTab = switchTab;
// Override is done inline below

// Run a11y enhancement after DOM ready
document.addEventListener('DOMContentLoaded', enhanceA11y);

