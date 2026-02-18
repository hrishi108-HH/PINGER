/**
 * PINGER — Interactive Gource Streamer
 *
 * Auto-starts Gource stream, provides timeline seek after
 * completion, and supports jump-to-commit search.
 */

/* global lucide, scanResult */

let gourceWs = null;
let gourceMediaSource = null;
let gourceSourceBuffer = null;
let gourceQueue = [];
let gourceStreaming = false;
let gourceStreamComplete = false;
let gourceAutoStarted = false;      // Prevent double auto-start
let gourceGitHistory = null;        // Reference to git_history for search

function initGource(r) {
  const container = document.getElementById('gourceContainer');
  const video = document.getElementById('gourceVideo');
  const overlay = document.getElementById('gourceOverlay');
  const status = document.getElementById('gourceStatus');
  const statusText = document.getElementById('gcStatusText');
  const btnStream = document.getElementById('gcStream');
  const btnPlayPause = document.getElementById('gcPlayPause');
  const btnFullscreen = document.getElementById('gcFullscreen');
  const slider = document.getElementById('gcSlider');
  const timeNow = document.getElementById('gcTimeNow');
  const timeTotal = document.getElementById('gcTimeTotal');
  const jumpSearch = document.getElementById('gcJumpSearch');

  if (!container || !video || !btnStream) return;

  const repoUrl = r?.repo?.url || '';
  const repoName = r?.repo?.full_name || 'Repository';

  // Store git history for jump-to-commit
  gourceGitHistory = r?.manifest?.git_history || null;

  if (!repoUrl) {
    if (status) status.textContent = 'No repository URL available';
    return;
  }

  // ── Stream button (now acts as restart) ─────────────
  btnStream.addEventListener('click', () => {
    if (gourceStreaming) {
      stopGource();
      return;
    }
    // Restart the stream
    gourceStreamComplete = false;
    startGource(repoUrl, repoName);
  });

  // ── Play/Pause ──────────────────────────────────────
  btnPlayPause.addEventListener('click', () => {
    if (video.paused) {
      video.play();
      btnPlayPause.innerHTML = '<i data-lucide="pause" class="icon-sm"></i>';
    } else {
      video.pause();
      btnPlayPause.innerHTML = '<i data-lucide="play" class="icon-sm"></i>';
    }
    if (typeof lucide !== 'undefined') lucide.createIcons();
  });

  // ── Fullscreen ──────────────────────────────────────
  btnFullscreen.addEventListener('click', () => {
    if (container.requestFullscreen) {
      container.requestFullscreen();
    } else if (container.webkitRequestFullscreen) {
      container.webkitRequestFullscreen();
    }
  });

  // ── Timeline Slider ─────────────────────────────────
  if (slider) {
    // User dragging the slider → seek video
    slider.addEventListener('input', () => {
      if (!gourceStreamComplete) return;
      const pct = parseFloat(slider.value);
      const seekTime = (pct / 100) * video.duration;
      if (isFinite(seekTime)) {
        video.currentTime = seekTime;
      }
    });

    // Update slider during playback
    video.addEventListener('timeupdate', () => {
      if (video.duration && isFinite(video.duration)) {
        const pct = (video.currentTime / video.duration) * 100;
        slider.value = pct.toFixed(1);
        // Update track gradient for progress
        slider.style.background = `linear-gradient(to right, #ee6018 ${pct}%, #1a1a1a ${pct}%)`;
        // Update time displays
        if (timeNow) timeNow.textContent = formatTime(video.currentTime);
        if (timeTotal) timeTotal.textContent = formatTime(video.duration);
      }
    });
  }

  // ── Jump Search ─────────────────────────────────────
  if (jumpSearch) {
    jumpSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        jumpToCommit(jumpSearch.value, video);
      }
    });
  }

  // ── Helper functions ────────────────────────────────
  function setStatus(msg) {
    if (status) status.textContent = msg;
    if (statusText) statusText.textContent = msg;
  }

  function showOverlay(show) {
    if (overlay) overlay.style.display = show ? 'flex' : 'none';
  }

  // ── Start Gource Stream ─────────────────────────────
  function startGource(url, title) {
    if (gourceStreaming) return;
    gourceStreaming = true;
    gourceStreamComplete = false;

    // Update button to "stop"
    btnStream.innerHTML = '<i data-lucide="square" class="icon-sm"></i>';
    btnStream.title = 'Stop Gource';
    btnPlayPause.disabled = true;
    if (slider) { slider.disabled = true; slider.value = 0; }
    if (jumpSearch) jumpSearch.disabled = true;
    if (typeof lucide !== 'undefined') lucide.createIcons();

    showOverlay(true);
    setStatus('Connecting...');

    // Reset video
    if (gourceMediaSource) {
      try { URL.revokeObjectURL(video.src); } catch { }
    }
    video.src = '';
    gourceQueue = [];

    // Setup MediaSource
    gourceMediaSource = new MediaSource();
    video.src = URL.createObjectURL(gourceMediaSource);

    gourceMediaSource.addEventListener('sourceopen', () => {
      try {
        gourceSourceBuffer = gourceMediaSource.addSourceBuffer('video/mp4; codecs="avc1.42E01E"');

        gourceSourceBuffer.addEventListener('updateend', flushQueue);
        gourceSourceBuffer.addEventListener('error', (e) => {
          console.error('[gource] SourceBuffer error:', e);
        });
      } catch (e) {
        console.error('[gource] Failed to create SourceBuffer:', e);
        setStatus('Browser codec error — try Chrome/Edge');
        showOverlay(true);
        gourceStreaming = false;
        return;
      }

      // Connect WebSocket
      const wsProto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProto}//${location.host}/api/gource/ws?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title || '')}`;

      gourceWs = new WebSocket(wsUrl);
      gourceWs.binaryType = 'arraybuffer';

      gourceWs.onopen = () => {
        setStatus('Connected — cloning repository...');
      };

      gourceWs.onmessage = (event) => {
        if (event.data instanceof ArrayBuffer) {
          // Binary video chunk
          appendChunk(new Uint8Array(event.data));

          // Hide overlay on first chunk
          if (overlay && overlay.style.display !== 'none') {
            showOverlay(false);
            btnPlayPause.disabled = false;
            setStatus('Streaming...');
            video.play().catch(() => { });
          }
        } else {
          // JSON status message
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'status') {
              setStatus(msg.message);
            } else if (msg.type === 'done') {
              setStatus('Complete — seekable');
              finishStream();
            } else if (msg.type === 'error') {
              setStatus('Error: ' + msg.message);
              showOverlay(true);
              gourceStreaming = false;
              resetStreamButton();
            }
          } catch { }
        }
      };

      gourceWs.onclose = () => {
        if (gourceStreaming) {
          finishStream();
        }
      };

      gourceWs.onerror = () => {
        setStatus('Connection failed');
        showOverlay(true);
        gourceStreaming = false;
        resetStreamButton();
      };
    });
  }

  // ── Append video chunk to SourceBuffer ──────────────
  function appendChunk(data) {
    if (!gourceSourceBuffer) return;

    if (gourceSourceBuffer.updating || gourceQueue.length > 0) {
      gourceQueue.push(data);
    } else {
      try {
        gourceSourceBuffer.appendBuffer(data);
      } catch (e) {
        console.warn('[gource] appendBuffer error:', e);
        gourceQueue.push(data);
      }
    }
  }

  function flushQueue() {
    if (!gourceSourceBuffer || gourceSourceBuffer.updating) return;
    if (gourceQueue.length === 0) return;

    const chunk = gourceQueue.shift();
    try {
      gourceSourceBuffer.appendBuffer(chunk);
    } catch (e) {
      console.warn('[gource] flush error:', e);
    }
  }

  // ── Finish stream (enable seeking) ────────────────
  function finishStream() {
    gourceStreaming = false;
    gourceStreamComplete = true;
    resetStreamButton();

    // Wait for buffer to finish, then end stream
    const tryEnd = () => {
      if (gourceSourceBuffer && !gourceSourceBuffer.updating && gourceQueue.length === 0) {
        try {
          if (gourceMediaSource.readyState === 'open') {
            gourceMediaSource.endOfStream();
          }
        } catch { }

        // ✅ Enable seeking now that stream is complete!
        if (slider) slider.disabled = false;
        if (jumpSearch) jumpSearch.disabled = false;
        setStatus('Complete — drag slider or search to navigate');

        // Update total time
        if (timeTotal && video.duration && isFinite(video.duration)) {
          timeTotal.textContent = formatTime(video.duration);
        }
      } else {
        setTimeout(tryEnd, 100);
      }
    };
    tryEnd();
  }

  // ── Stop stream ─────────────────────────────────────
  function stopGource() {
    gourceStreaming = false;
    if (gourceWs) {
      gourceWs.close();
      gourceWs = null;
    }
    resetStreamButton();
    setStatus('Stopped');
  }

  function resetStreamButton() {
    btnStream.innerHTML = '<i data-lucide="rotate-ccw" class="icon-sm"></i>';
    btnStream.title = 'Restart Gource';
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  // ── AUTO-START: Begin streaming immediately ─────────
  if (!gourceAutoStarted) {
    gourceAutoStarted = true;
    startGource(repoUrl, repoName);
  }
}

/* ═══════════════════════════════════════════════════════
   Jump-to-Commit Search
   ═══════════════════════════════════════════════════════ */

function jumpToCommit(query, video) {
  if (!query || !gourceGitHistory || !gourceStreamComplete) return;
  if (!video.duration || !isFinite(video.duration)) return;

  const term = query.toLowerCase().trim();
  const commits = gourceGitHistory.commits || [];
  if (commits.length === 0) return;

  // Parse timestamps
  const firstDate = new Date(commits[commits.length - 1].timestamp).getTime();
  const lastDate = new Date(commits[0].timestamp).getTime();
  const span = lastDate - firstDate;
  if (span <= 0) return;

  // Find matching commit
  let match = null;

  // Try matching by date (YYYY-MM-DD or YYYY-MM or YYYY)
  const dateMatch = term.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/);
  if (dateMatch) {
    const year = parseInt(dateMatch[1]);
    const month = dateMatch[2] ? parseInt(dateMatch[2]) - 1 : 0;
    const day = dateMatch[3] ? parseInt(dateMatch[3]) : 1;
    const targetDate = new Date(year, month, day).getTime();

    // Find closest commit to that date
    let closest = null;
    let closestDiff = Infinity;
    for (const c of commits) {
      const cDate = new Date(c.timestamp).getTime();
      const diff = Math.abs(cDate - targetDate);
      if (diff < closestDiff) {
        closestDiff = diff;
        closest = c;
      }
    }
    match = closest;
  }

  // Try matching by author or message
  if (!match) {
    match = commits.find(c =>
      c.author_name.toLowerCase().includes(term) ||
      c.message.toLowerCase().includes(term) ||
      c.short_hash.toLowerCase().includes(term)
    );
  }

  if (!match) {
    console.log('[gource] No commit found for:', query);
    return;
  }

  // Calculate proportional video position
  const commitTime = new Date(match.timestamp).getTime();
  const ratio = (commitTime - firstDate) / span;
  const seekTo = ratio * video.duration;

  if (isFinite(seekTo) && seekTo >= 0 && seekTo <= video.duration) {
    video.currentTime = seekTo;
    console.log(`[gource] Jumped to ${match.short_hash} (${match.author_name}): ${match.message}`);

    // Highlight matching commit card in intelligence panel
    highlightCommitCard(match.short_hash);
  }
}

/* ── Highlight matching commit in intelligence panel ── */

function highlightCommitCard(shortHash) {
  // Remove previous highlights
  document.querySelectorAll('.ci-card.highlighted').forEach(el => {
    el.classList.remove('highlighted');
  });

  // Find and highlight the matching card
  const card = document.querySelector(`.ci-card[data-hash="${shortHash}"]`);
  if (card) {
    card.classList.add('highlighted', 'expanded');
    card.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // Flash effect
    card.style.boxShadow = '0 0 12px rgba(238, 96, 24, 0.5)';
    setTimeout(() => { card.style.boxShadow = ''; }, 2000);
  }
}

/* ── Helper: format seconds to M:SS ───────────────── */

function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/* ═══════════════════════════════════════════════════════
   Commit Intelligence Panel
   ═══════════════════════════════════════════════════════ */

function renderCommitIntelligence(scanResult) {
  const container = document.getElementById('commitIntelList');
  const badge = document.getElementById('commitCountBadge');
  const searchInput = document.getElementById('commitSearchInput');
  if (!container) return;

  const gitHistory = scanResult?.manifest?.git_history;
  if (!gitHistory || !gitHistory.commits || gitHistory.commits.length === 0) {
    container.innerHTML = `
      <div class="commit-intel-empty">
        <i data-lucide="git-branch" style="width:32px;height:32px;color:#555"></i>
        <p>No commit history available</p>
      </div>`;
    if (typeof lucide !== 'undefined') lucide.createIcons();
    return;
  }

  const commits = gitHistory.commits;

  // Update badge
  if (badge) {
    badge.textContent = commits.length + (commits.length >= 500 ? '+' : '');
  }

  // Render all commit cards
  function renderCards(filter) {
    const term = (filter || '').toLowerCase().trim();
    const filtered = term
      ? commits.filter(c =>
        c.author_name.toLowerCase().includes(term) ||
        c.message.toLowerCase().includes(term) ||
        c.short_hash.toLowerCase().includes(term) ||
        (c.changed_files && c.changed_files.some(f => f.toLowerCase().includes(term)))
      )
      : commits;

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="commit-intel-empty">
          <i data-lucide="search-x" style="width:24px;height:24px;color:#555"></i>
          <p>No commits match "${escHtml(filter)}"</p>
        </div>`;
      if (typeof lucide !== 'undefined') lucide.createIcons();
      return;
    }

    let html = '';
    for (const c of filtered) {
      const initials = getInitials(c.author_name);
      const timeAgo = relativeTime(c.timestamp);
      const total = (c.insertions || 0) + (c.deletions || 0);
      const addPct = total > 0 ? ((c.insertions / total) * 100) : 50;
      const delPct = 100 - addPct;

      // File list HTML
      let filesHtml = '';
      if (c.changed_files && c.changed_files.length > 0) {
        filesHtml = c.changed_files.map(f =>
          `<div class="ci-file"><span class="ci-file-icon">📄</span>${escHtml(f)}</div>`
        ).join('');
      } else {
        filesHtml = '<div class="ci-file" style="color:#555">File details not available</div>';
      }

      html += `
        <div class="ci-card" data-hash="${c.short_hash}" onclick="this.classList.toggle('expanded')">
          <div class="ci-top">
            <div class="ci-avatar">${initials}</div>
            <div class="ci-body">
              <div class="ci-meta">
                <span class="ci-author">${escHtml(c.author_name)}</span>
                <span class="ci-time">${timeAgo}</span>
                <span class="ci-hash">${c.short_hash}</span>
              </div>
              <div class="ci-msg">${escHtml(c.message)}</div>
              <div class="ci-stats">
                <span class="ci-stat-add">+${c.insertions || 0}</span>
                <span class="ci-stat-del">-${c.deletions || 0}</span>
                <div class="ci-stat-bar">
                  <div class="ci-stat-bar-add" style="width:${addPct}%"></div>
                  <div class="ci-stat-bar-del" style="width:${delPct}%"></div>
                </div>
                <span class="ci-stat-files">${c.files_changed || 0} file${(c.files_changed || 0) !== 1 ? 's' : ''}</span>
              </div>
              <div class="ci-expand-hint">▸ Click to see files</div>
              <div class="ci-files">${filesHtml}</div>
            </div>
          </div>
        </div>`;
    }

    container.innerHTML = html;
  }

  // Initial render
  renderCards('');

  // Search/filter handler
  if (searchInput) {
    let debounceTimer;
    searchInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        renderCards(searchInput.value);
      }, 200);
    });
  }
}

/* ── Helper: relative time ────────────────────────────── */

function relativeTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const diff = Math.floor((now - date) / 1000);

  if (diff < 60) return 'just now';
  if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  if (diff < 2592000) return Math.floor(diff / 86400) + 'd ago';
  if (diff < 31536000) return Math.floor(diff / 2592000) + 'mo ago';
  return Math.floor(diff / 31536000) + 'y ago';
}

/* ── Helper: get initials ─────────────────────────────── */

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return parts[0][0] + parts[1][0];
  return parts[0].substring(0, 2);
}

/* ── Helper: escape HTML ──────────────────────────────── */

function escHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
