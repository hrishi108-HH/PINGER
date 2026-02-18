/* ═══════════════════════════════════════════════════════
   PINGER — charts.js  (Phase 5G — The Horizon)
   D3.js v7 visualizations for codebase intelligence
   ═══════════════════════════════════════════════════════ */

let chartsRendered = false;

function renderAllCharts(r) {
  if (chartsRendered) return;
  chartsRendered = true;
  renderLangDonut(r);
  renderTreemap(r);
  renderSunburst(r);
  renderDepGalaxy(r);
  renderCodeDNA(r);
  renderHealthWaterfall(r);
  renderComplexityHeatmap(r);
  renderContribFlame(r);
}

function renderCommitTimeline(r) {
  const el = document.getElementById('commitTimeline');
  if (!el || el.querySelector('svg')) return;
  _drawTimeline(el, r);
}

// ── Tooltip ───────────────────────────────────────────

const tip = (() => {
  const el = document.createElement('div');
  el.className = 'd3-tooltip';
  document.body.appendChild(el);
  return {
    show(html, evt) {
      el.innerHTML = html;
      el.style.opacity = 1;
      el.style.left = evt.pageX + 14 + 'px';
      el.style.top = evt.pageY - 10 + 'px';
    },
    hide() { el.style.opacity = 0; },
  };
})();

// ── Language Donut ────────────────────────────────────

function renderLangDonut(r) {
  const container = document.getElementById('langDonut');
  if (!container) return;
  container.innerHTML = '';

  const langs = r.manifest.languages || {};
  const entries = Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 12);
  if (!entries.length) { container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">No language data</div>'; return; }

  const total = entries.reduce((s, e) => s + e[1], 0);
  const width = container.clientWidth;
  const height = Math.min(340, width * 0.8);
  const radius = Math.min(width, height) / 2 - 30;

  const svg = d3.select(container).append('svg')
    .attr('width', width).attr('height', height)
    .append('g').attr('transform', `translate(${width / 2},${height / 2})`);

  const pie = d3.pie().value(d => d[1]).sort(null).padAngle(0.02);
  const arc = d3.arc().innerRadius(radius * 0.55).outerRadius(radius);
  const arcHover = d3.arc().innerRadius(radius * 0.55).outerRadius(radius + 8);

  const arcs = svg.selectAll('.arc').data(pie(entries)).enter().append('g');

  arcs.append('path')
    .attr('d', arc)
    .attr('fill', d => langColor(d.data[0]))
    .attr('stroke', '#0d0f17').attr('stroke-width', 1.5)
    .style('opacity', 0)
    .on('mouseover', function (evt, d) {
      d3.select(this).transition().duration(120).attr('d', arcHover).style('filter', 'brightness(1.2)');
      tip.show(`<strong>${d.data[0]}</strong><br>${d.data[1].toLocaleString()} files (${Math.round(d.data[1] / total * 100)}%)`, evt);
    })
    .on('mouseout', function (evt, d) {
      d3.select(this).transition().duration(120).attr('d', arc).style('filter', 'none');
      tip.hide();
    })
    .transition().duration(600).delay((d, i) => i * 60)
    .style('opacity', 1)
    .attrTween('d', function (d) {
      const interp = d3.interpolate({ startAngle: d.startAngle, endAngle: d.startAngle }, d);
      return t => arc(interp(t));
    });

  // Center text
  svg.append('text').attr('text-anchor', 'middle').attr('dy', '-0.3em')
    .attr('fill', '#fff').attr('font-size', '22px').attr('font-weight', '800')
    .text(entries.length);
  svg.append('text').attr('text-anchor', 'middle').attr('dy', '1.2em')
    .attr('fill', 'rgba(255,255,255,.4)').attr('font-size', '10px')
    .text('LANGUAGES');

  // Legend
  const legend = d3.select(container).append('div')
    .style('display', 'flex').style('flex-wrap', 'wrap')
    .style('justify-content', 'center').style('gap', '6px 14px')
    .style('margin-top', '10px');

  entries.forEach(([lang, count]) => {
    legend.append('div')
      .style('font-size', '11px').style('display', 'flex')
      .style('align-items', 'center').style('gap', '5px')
      .html(`<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${langColor(lang)}"></span>
             <span style="color:rgba(255,255,255,.6)">${lang}</span>
             <span style="color:rgba(255,255,255,.3)">${count}</span>`);
  });
}

// ── Treemap ───────────────────────────────────────────

function renderTreemap(r) {
  const container = document.getElementById('treemapChart');
  if (!container) return;
  container.innerHTML = '';

  const files = r.manifest.files || [];
  if (!files.length) { container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">No file data</div>'; return; }

  // Build hierarchy from file paths
  const root = { name: 'root', children: [] };
  const dirMap = new Map();

  files.forEach(f => {
    const parts = (f.relative_path || f.path || '').split('/');
    if (parts.length < 2) {
      root.children.push({ name: parts[0], size: f.lines || 1, language: f.language });
      return;
    }
    const dirKey = parts.slice(0, -1).join('/');
    if (!dirMap.has(dirKey)) {
      dirMap.set(dirKey, { name: dirKey, children: [] });
    }
    dirMap.get(dirKey).children.push({
      name: parts[parts.length - 1], size: f.lines || 1, language: f.language,
    });
  });

  // Top dirs only
  const dirs = [...dirMap.values()].sort((a, b) =>
    b.children.reduce((s, c) => s + c.size, 0) - a.children.reduce((s, c) => s + c.size, 0)
  ).slice(0, 30);

  root.children.push(...dirs);

  const width = container.clientWidth;
  const height = Math.min(380, width * 0.7);

  const hierarchy = d3.hierarchy(root).sum(d => d.size || 0).sort((a, b) => b.value - a.value);
  d3.treemap().size([width, height]).paddingInner(2).paddingOuter(3).round(true)(hierarchy);

  const svg = d3.select(container).append('svg').attr('width', width).attr('height', height);

  const leaves = svg.selectAll('g').data(hierarchy.leaves()).enter().append('g')
    .attr('transform', d => `translate(${d.x0},${d.y0})`);

  leaves.append('rect')
    .attr('width', d => Math.max(0, d.x1 - d.x0))
    .attr('height', d => Math.max(0, d.y1 - d.y0))
    .attr('fill', d => langColor(d.data.language))
    .attr('rx', 2).attr('opacity', 0.75)
    .on('mouseover', function (evt, d) {
      d3.select(this).attr('opacity', 1).attr('stroke', '#fff').attr('stroke-width', 1);
      tip.show(`<strong>${d.data.name}</strong><br>${(d.data.size || 0).toLocaleString()} lines<br>${d.data.language || 'Unknown'}`, evt);
    })
    .on('mouseout', function () {
      d3.select(this).attr('opacity', 0.75).attr('stroke', 'none');
      tip.hide();
    });

  leaves.filter(d => (d.x1 - d.x0) > 40 && (d.y1 - d.y0) > 16)
    .append('text')
    .attr('x', 4).attr('y', 12)
    .attr('fill', 'rgba(0,0,0,.7)').attr('font-size', '9px').attr('font-weight', '600')
    .text(d => d.data.name.length > 12 ? d.data.name.slice(0, 11) + '…' : d.data.name);
}

// ── Sunburst ──────────────────────────────────────────

function renderSunburst(r) {
  const container = document.getElementById('sunburstChart');
  if (!container) return;
  container.innerHTML = '';

  const dirs = r.manifest.directories || {};
  const entries = Object.entries(dirs);
  if (!entries.length) { container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">No directory data</div>'; return; }

  // Build hierarchy
  const root = { name: '.', children: [] };
  const map = new Map();

  entries.forEach(([dir, count]) => {
    const parts = dir.split('/').filter(Boolean);
    let parent = root;
    parts.forEach((p, i) => {
      const key = parts.slice(0, i + 1).join('/');
      if (!map.has(key)) {
        const node = { name: p, children: [] };
        map.set(key, node);
        parent.children.push(node);
      }
      parent = map.get(key);
    });
    // Assign value to leaf
    parent.value = count;
    delete parent.children;
  });

  const width = container.clientWidth;
  const height = Math.min(380, width * 0.8);
  const radius = Math.min(width, height) / 2;

  const hierarchy = d3.hierarchy(root)
    .sum(d => d.value || 0)
    .sort((a, b) => b.value - a.value);

  const partition = d3.partition().size([2 * Math.PI, radius]);
  partition(hierarchy);

  const color = d3.scaleOrdinal(d3.schemeTableau10);

  const svg = d3.select(container).append('svg')
    .attr('width', width).attr('height', height)
    .append('g').attr('transform', `translate(${width / 2},${height / 2})`);

  const arc = d3.arc()
    .startAngle(d => d.x0).endAngle(d => d.x1)
    .innerRadius(d => d.y0 * 0.6).outerRadius(d => d.y1 * 0.6 - 1);

  svg.selectAll('path')
    .data(hierarchy.descendants().filter(d => d.depth))
    .enter().append('path')
    .attr('d', arc)
    .attr('fill', d => color(d.ancestors().find(a => a.depth === 1)?.data.name || d.data.name))
    .attr('opacity', 0.8).attr('stroke', '#0d0f17').attr('stroke-width', 0.5)
    .on('mouseover', function (evt, d) {
      d3.select(this).attr('opacity', 1);
      const ancestors = d.ancestors().reverse().slice(1).map(a => a.data.name).join('/');
      tip.show(`<strong>${ancestors || d.data.name}</strong><br>${(d.value || 0)} files`, evt);
    })
    .on('mouseout', function () {
      d3.select(this).attr('opacity', 0.8);
      tip.hide();
    });

  // Center label
  svg.append('text').attr('text-anchor', 'middle').attr('dy', '.35em')
    .attr('fill', 'rgba(255,255,255,.5)').attr('font-size', '11px')
    .text('Directories');
}

// ── Commit Timeline ───────────────────────────────────

function _drawTimeline(container, r) {
  const git = r.manifest.git_history;
  if (!git || !git.commits_by_month) {
    container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">No git history</div>';
    return;
  }

  const data = Object.entries(git.commits_by_month)
    .map(([m, c]) => ({ month: m, count: c }))
    .sort((a, b) => a.month.localeCompare(b.month));

  if (!data.length) { container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">No commit data</div>'; return; }

  const margin = { top: 20, right: 20, bottom: 40, left: 45 };
  const width = container.clientWidth - margin.left - margin.right;
  const height = 240 - margin.top - margin.bottom;

  const svg = d3.select(container).append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand().domain(data.map(d => d.month)).range([0, width]).padding(0.3);
  const y = d3.scaleLinear().domain([0, d3.max(data, d => d.count) * 1.15]).range([height, 0]);

  // Grid
  svg.selectAll('.grid').data(y.ticks(5)).enter()
    .append('line').attr('x1', 0).attr('x2', width).attr('y1', d => y(d)).attr('y2', d => y(d))
    .attr('stroke', 'rgba(255,255,255,.06)');

  // Bars with gradient
  const grad = svg.append('defs').append('linearGradient').attr('id', 'tbar')
    .attr('x1', '0%').attr('y1', '0%').attr('x2', '0%').attr('y2', '100%');
  grad.append('stop').attr('offset', '0%').attr('stop-color', '#ee6018');
  grad.append('stop').attr('offset', '100%').attr('stop-color', '#22c55e');

  svg.selectAll('.bar').data(data).enter()
    .append('rect')
    .attr('x', d => x(d.month)).attr('width', x.bandwidth())
    .attr('y', height).attr('height', 0)
    .attr('fill', 'url(#tbar)').attr('rx', 3).attr('opacity', 0.85)
    .on('mouseover', function (evt, d) {
      d3.select(this).attr('opacity', 1);
      tip.show(`<strong>${d.month}</strong><br>${d.count} commits`, evt);
    })
    .on('mouseout', function () {
      d3.select(this).attr('opacity', 0.85);
      tip.hide();
    })
    .transition().duration(500).delay((d, i) => i * 30)
    .attr('y', d => y(d.count)).attr('height', d => height - y(d.count));

  // X Axis — show only every Nth label
  const labelEvery = Math.max(1, Math.ceil(data.length / 12));
  svg.append('g').attr('transform', `translate(0,${height})`)
    .call(d3.axisBottom(x).tickValues(data.filter((_, i) => i % labelEvery === 0).map(d => d.month)))
    .selectAll('text').attr('fill', 'rgba(255,255,255,.4)').attr('font-size', '9px')
    .attr('transform', 'rotate(-35)').style('text-anchor', 'end');
  svg.selectAll('.domain,.tick line').attr('stroke', 'rgba(255,255,255,.1)');

  // Y Axis
  svg.append('g')
    .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format('~s')))
    .selectAll('text').attr('fill', 'rgba(255,255,255,.4)').attr('font-size', '9px');
  svg.selectAll('.domain,.tick line').attr('stroke', 'rgba(255,255,255,.1)');

  // Contributor badges
  if (git.top_contributors?.length) {
    const grid = document.getElementById('contribGrid');
    if (grid) {
      grid.innerHTML = git.top_contributors.slice(0, 8).map(c => `
        <div class="contrib">
          <div class="contrib-avatar">${(c.name || '?')[0].toUpperCase()}</div>
          <div class="contrib-info">
            <div class="contrib-name">${c.name}</div>
            <div class="contrib-stat">${c.commit_count} commits</div>
          </div>
        </div>
      `).join('');
      document.getElementById('contribBadge').textContent = `${git.top_contributors.length}`;
    }
  }
}

// ═══════════════════════════════════════════════════════
// 5. Dependency Galaxy — Force-Directed Graph
// ═══════════════════════════════════════════════════════

function renderDepGalaxy(r) {
  const container = document.getElementById('depGalaxy');
  if (!container) return;
  container.innerHTML = '';

  const deps = r.dependency_report.dependencies || [];
  if (deps.length < 2) {
    container.innerHTML = '<div style="color:rgba(255,255,255,.3);font-size:12px;display:flex;align-items:center;justify-content:center;height:100%">Not enough dependencies for galaxy view</div>';
    return;
  }

  const w = container.clientWidth || 700;
  const h = Math.max(450, Math.min(600, deps.length * 6));

  // Build nodes & links
  const ecoColors = {
    pypi: '#3776ab', npm: '#cb3837', cargo: '#dea584', go: '#00add8',
    gem: '#cc342d', maven: '#ed8b00', nuget: '#239120', composer: '#777bb4',
    pip: '#3776ab', unknown: '#555555',
  };

  // Central node = the repo
  const nodes = [{ id: '__repo__', label: r.repo.name || 'Repo', group: 'repo', r: 16 }];
  const links = [];
  const ecosystems = new Set();

  deps.slice(0, 60).forEach((d, i) => {
    const eco = (d.ecosystem || 'unknown').toLowerCase();
    ecosystems.add(eco);
    nodes.push({
      id: `dep-${i}`,
      label: d.name,
      group: eco,
      version: d.display_version,
      scope: d.scope,
      icon: d.ecosystem_icon,
      r: d.scope === 'dev' ? 5 : 7,
    });
    links.push({ source: '__repo__', target: `dep-${i}`, value: 1 });
  });

  // Add ecosystem hub nodes
  ecosystems.forEach(eco => {
    nodes.push({ id: `eco-${eco}`, label: eco.toUpperCase(), group: eco, r: 11, isHub: true });
    links.push({ source: '__repo__', target: `eco-${eco}`, value: 3 });
  });
  // Connect deps to their ecosystem hub
  deps.slice(0, 60).forEach((d, i) => {
    const eco = (d.ecosystem || 'unknown').toLowerCase();
    links.push({ source: `eco-${eco}`, target: `dep-${i}`, value: 2 });
  });

  const svg = d3.select(container).append('svg')
    .attr('width', w).attr('height', h)
    .attr('viewBox', [0, 0, w, h]);

  // Defs for glow
  const defs = svg.append('defs');
  const filter = defs.append('filter').attr('id', 'galaxy-glow');
  filter.append('feGaussianBlur').attr('stdDeviation', '3').attr('result', 'coloredBlur');
  const feMerge = filter.append('feMerge');
  feMerge.append('feMergeNode').attr('in', 'coloredBlur');
  feMerge.append('feMergeNode').attr('in', 'SourceGraphic');

  const simulation = d3.forceSimulation(nodes)
    .force('link', d3.forceLink(links).id(d => d.id).distance(d => d.value === 3 ? 80 : d.value === 2 ? 50 : 120))
    .force('charge', d3.forceManyBody().strength(d => d.id === '__repo__' ? -300 : d.isHub ? -120 : -40))
    .force('center', d3.forceCenter(w / 2, h / 2))
    .force('collision', d3.forceCollide().radius(d => d.r + 3));

  const link = svg.append('g')
    .selectAll('line')
    .data(links)
    .join('line')
    .attr('stroke', 'rgba(238,96,24,.12)')
    .attr('stroke-width', d => d.value === 3 ? 1.5 : .7);

  const node = svg.append('g')
    .selectAll('g')
    .data(nodes)
    .join('g')
    .call(d3.drag()
      .on('start', (e, d) => { if (!e.active) simulation.alphaTarget(.3).restart(); d.fx = d.x; d.fy = d.y; })
      .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; })
      .on('end', (e, d) => { if (!e.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; })
    );

  node.append('circle')
    .attr('r', d => d.r)
    .attr('fill', d => d.id === '__repo__' ? '#ee6018' : d.isHub ? (ecoColors[d.group] || '#555') : (ecoColors[d.group] || '#555'))
    .attr('opacity', d => d.id === '__repo__' ? 1 : d.isHub ? .85 : .5)
    .attr('filter', d => (d.id === '__repo__' || d.isHub) ? 'url(#galaxy-glow)' : null)
    .attr('stroke', d => d.id === '__repo__' ? '#fff' : 'none')
    .attr('stroke-width', d => d.id === '__repo__' ? 2 : 0);

  // Labels for hubs + repo
  node.filter(d => d.id === '__repo__' || d.isHub)
    .append('text')
    .text(d => d.label)
    .attr('text-anchor', 'middle')
    .attr('dy', d => d.r + 14)
    .attr('fill', d => d.id === '__repo__' ? '#ffffff' : 'rgba(255,255,255,.5)')
    .attr('font-size', d => d.id === '__repo__' ? '11px' : '9px')
    .attr('font-weight', d => d.id === '__repo__' ? '700' : '500')
    .attr('font-family', "'Inter', sans-serif");

  // Tooltip interaction
  const tooltip = d3.select('#tooltip');
  node.on('mouseover', (e, d) => {
    if (d.id === '__repo__' || d.isHub) return;
    tooltip.classed('show', true)
      .html(`<div class="tt-label">${d.icon || ''} ${d.group}</div><div class="tt-value">${d.label}</div><div style="font-size:10px;color:#888;margin-top:3px">${d.version || ''} • ${d.scope || ''}</div>`)
      .style('left', e.pageX + 12 + 'px')
      .style('top', e.pageY - 20 + 'px');
    d3.select(e.currentTarget).select('circle').attr('opacity', 1).attr('r', d.r + 2);
  })
    .on('mouseout', (e, d) => {
      tooltip.classed('show', false);
      d3.select(e.currentTarget).select('circle').attr('opacity', d.isHub ? .85 : .5).attr('r', d.r);
    });

  simulation.on('tick', () => {
    link.attr('x1', d => d.source.x).attr('y1', d => d.source.y)
      .attr('x2', d => d.target.x).attr('y2', d => d.target.y);
    node.attr('transform', d => `translate(${d.x},${d.y})`);
  });
}

// ═══════════════════════════════════════════════════════
// 6. Code DNA — Radar/Spider Chart
// ═══════════════════════════════════════════════════════

function renderCodeDNA(r) {
  const container = document.getElementById('codeDNA');
  if (!container) return;
  container.innerHTML = '';

  const health = r.analysis.health;
  const sec = r.analysis.security;
  const qual = r.analysis.quality;
  const arch = r.analysis.architecture;

  // 6 axes of the code DNA
  const axes = [
    { axis: 'Health', value: health.total / 100 },
    { axis: 'Security', value: sec.score / 100 },
    { axis: 'Quality', value: qual.quality_score / 100 },
    { axis: 'Testing', value: Math.min(1, qual.test_ratio * 5) },   // scale up (20% tests = 100%)
    { axis: 'Documentation', value: Math.min(1, qual.doc_ratio * 3) },    // scale up
    { axis: 'Architecture', value: arch.confidence || 0.5 },
  ];

  const w = container.clientWidth || 500;
  const h = Math.min(420, w * 0.85);
  const cx = w / 2;
  const cy = h / 2;
  const maxR = Math.min(cx, cy) - 50;
  const levels = 5;
  const total = axes.length;
  const angleSlice = (Math.PI * 2) / total;

  const svg = d3.select(container).append('svg')
    .attr('width', w).attr('height', h);

  // Defs — glow filter + gradient
  const defs = svg.append('defs');
  const glowFilter = defs.append('filter').attr('id', 'dna-glow');
  glowFilter.append('feGaussianBlur').attr('stdDeviation', '4').attr('result', 'blur');
  const feMerge = glowFilter.append('feMerge');
  feMerge.append('feMergeNode').attr('in', 'blur');
  feMerge.append('feMergeNode').attr('in', 'SourceGraphic');

  const areaGrad = defs.append('radialGradient').attr('id', 'dna-area-grad')
    .attr('cx', '50%').attr('cy', '50%').attr('r', '50%');
  areaGrad.append('stop').attr('offset', '0%').attr('stop-color', '#ee6018').attr('stop-opacity', .35);
  areaGrad.append('stop').attr('offset', '100%').attr('stop-color', '#22c55e').attr('stop-opacity', .12);

  const g = svg.append('g').attr('transform', `translate(${cx},${cy})`);

  // ── Grid rings ──
  for (let lv = 1; lv <= levels; lv++) {
    const r = (maxR / levels) * lv;
    const pts = [];
    for (let i = 0; i < total; i++) {
      const a = angleSlice * i - Math.PI / 2;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    g.append('polygon')
      .attr('points', pts.map(p => p.join(',')).join(' '))
      .attr('fill', 'none')
      .attr('stroke', `rgba(238,96,24,${0.04 + lv * 0.03})`)
      .attr('stroke-width', lv === levels ? 1 : 0.5);
    // Level label
    if (lv % 2 === 0 || lv === levels) {
      g.append('text').attr('x', 4).attr('y', -r + 4)
        .attr('fill', 'rgba(255,255,255,.15)').attr('font-size', '8px')
        .attr('font-family', "'JetBrains Mono', monospace")
        .text(`${(lv / levels * 100).toFixed(0)}%`);
    }
  }

  // ── Axis lines + labels ──
  axes.forEach((d, i) => {
    const a = angleSlice * i - Math.PI / 2;
    const x2 = maxR * Math.cos(a);
    const y2 = maxR * Math.sin(a);

    g.append('line')
      .attr('x1', 0).attr('y1', 0).attr('x2', x2).attr('y2', y2)
      .attr('stroke', 'rgba(238,96,24,.12)').attr('stroke-width', 0.8);

    // Label
    const labelR = maxR + 22;
    const lx = labelR * Math.cos(a);
    const ly = labelR * Math.sin(a);
    const anchor = Math.abs(lx) < 5 ? 'middle' : lx > 0 ? 'start' : 'end';

    g.append('text').attr('x', lx).attr('y', ly + 4)
      .attr('text-anchor', anchor)
      .attr('fill', 'rgba(255,255,255,.55)')
      .attr('font-size', '11px').attr('font-weight', '600')
      .attr('font-family', "'Inter', sans-serif")
      .text(d.axis);

    // Value label on axis
    const valR = maxR * d.value;
    const vx = valR * Math.cos(a);
    const vy = valR * Math.sin(a);
    g.append('text').attr('x', vx).attr('y', vy - 10)
      .attr('text-anchor', 'middle')
      .attr('fill', '#ee6018').attr('font-size', '10px').attr('font-weight', '700')
      .attr('font-family', "'JetBrains Mono', monospace")
      .attr('opacity', 0)
      .transition().delay(800 + i * 100).duration(400).attr('opacity', 1)
      .text(`${Math.round(d.value * 100)}`);
  });

  // ── Data polygon (animated) ──
  const dataPoints = axes.map((d, i) => {
    const a = angleSlice * i - Math.PI / 2;
    return [maxR * d.value * Math.cos(a), maxR * d.value * Math.sin(a)];
  });

  // Glow layer
  g.append('polygon')
    .attr('points', dataPoints.map(p => '0,0').join(' '))
    .attr('fill', 'url(#dna-area-grad)')
    .attr('stroke', '#ee6018').attr('stroke-width', 2)
    .attr('filter', 'url(#dna-glow)')
    .transition().duration(1200).ease(d3.easeCubicOut)
    .attr('points', dataPoints.map(p => p.join(',')).join(' '));

  // Solid overlay
  g.append('polygon')
    .attr('points', dataPoints.map(p => '0,0').join(' '))
    .attr('fill', 'url(#dna-area-grad)')
    .attr('stroke', '#ee6018').attr('stroke-width', 1.5)
    .attr('stroke-opacity', .8)
    .transition().duration(1200).ease(d3.easeCubicOut)
    .attr('points', dataPoints.map(p => p.join(',')).join(' '));

  // Data points (dots)
  dataPoints.forEach(([px, py], i) => {
    // Outer glow dot
    g.append('circle').attr('cx', 0).attr('cy', 0).attr('r', 6)
      .attr('fill', '#ee6018').attr('opacity', 0)
      .transition().delay(600 + i * 80).duration(500)
      .attr('cx', px).attr('cy', py).attr('opacity', .2);
    // Inner dot
    g.append('circle').attr('cx', 0).attr('cy', 0).attr('r', 3.5)
      .attr('fill', '#ee6018').attr('stroke', '#fff').attr('stroke-width', 1.5)
      .attr('opacity', 0)
      .transition().delay(600 + i * 80).duration(500)
      .attr('cx', px).attr('cy', py).attr('opacity', 1);
  });

  // ── Center score ──
  const avgScore = Math.round(axes.reduce((s, a) => s + a.value, 0) / axes.length * 100);
  const scoreColor = avgScore >= 80 ? '#00b894' : avgScore >= 60 ? '#fdcb6e' : '#d63031';

  g.append('text').attr('text-anchor', 'middle').attr('dy', '-0.2em')
    .attr('fill', scoreColor).attr('font-size', '24px').attr('font-weight', '900')
    .attr('font-family', "'Inter', sans-serif")
    .attr('opacity', 0)
    .transition().delay(1400).duration(500).attr('opacity', 1)
    .text(avgScore);
  g.append('text').attr('text-anchor', 'middle').attr('dy', '1.3em')
    .attr('fill', 'rgba(255,255,255,.3)').attr('font-size', '8px')
    .attr('font-family', "'JetBrains Mono', monospace").attr('letter-spacing', '2px')
    .attr('opacity', 0)
    .transition().delay(1500).duration(500).attr('opacity', 1)
    .text('CODE DNA');
}

// ═══════════════════════════════════════════════════════
// 7. Health Score Waterfall Chart
// ═══════════════════════════════════════════════════════

function renderHealthWaterfall(r) {
  const container = document.getElementById('healthWaterfall');
  if (!container) return;
  container.innerHTML = '';

  const health = r.analysis.health;
  const sec = r.analysis.security;
  const qual = r.analysis.quality;
  const arch = r.analysis.architecture;

  // Break down the score into contributing factors
  // These are estimated from the scoring rubric
  const factors = [];

  // Positive factors
  if (health.total >= 20) factors.push({ label: 'Base Score', value: 20, type: 'positive' });
  if (r.manifest.total_files > 0) factors.push({ label: 'Has Files', value: 5, type: 'positive' });
  if (arch.pattern !== 'Unknown') factors.push({ label: 'Architecture', value: Math.round(arch.confidence * 10), type: 'positive' });
  if (qual.has_linter) factors.push({ label: 'Linter', value: 5, type: 'positive' });
  if (qual.has_formatter) factors.push({ label: 'Formatter', value: 5, type: 'positive' });
  if (qual.has_type_checking) factors.push({ label: 'Type Checking', value: 5, type: 'positive' });
  if (qual.test_ratio > 0) factors.push({ label: 'Tests', value: Math.min(10, Math.round(qual.test_ratio * 50)), type: 'positive' });
  if (qual.doc_ratio > 0) factors.push({ label: 'Documentation', value: Math.min(8, Math.round(qual.doc_ratio * 30)), type: 'positive' });
  if (arch.has_ci) factors.push({ label: 'CI/CD', value: 5, type: 'positive' });
  if (arch.has_docker) factors.push({ label: 'Docker', value: 3, type: 'positive' });
  if (r.dependency_report.pinned_ratio > 0.5) factors.push({ label: 'Pinned Deps', value: Math.round(r.dependency_report.pinned_ratio * 5), type: 'positive' });

  // Negative factors
  if (sec.critical_count > 0) factors.push({ label: 'Critical Issues', value: -sec.critical_count * 8, type: 'negative' });
  if (sec.high_count > 0) factors.push({ label: 'High Issues', value: -sec.high_count * 4, type: 'negative' });
  if (sec.medium_count > 0) factors.push({ label: 'Medium Issues', value: -sec.medium_count * 2, type: 'negative' });
  if (!sec.has_gitignore_env) factors.push({ label: 'No .env ignore', value: -3, type: 'negative' });
  if (!arch.has_tests) factors.push({ label: 'No Tests', value: -8, type: 'negative' });
  if (!arch.has_docs) factors.push({ label: 'No Docs', value: -5, type: 'negative' });

  if (!factors.length) {
    container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">No score breakdown available</div>';
    return;
  }

  // Sort: positives first, then negatives
  factors.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'positive' ? -1 : 1;
    return Math.abs(b.value) - Math.abs(a.value);
  });

  // Add the total bar
  factors.push({ label: 'TOTAL', value: health.total, type: 'total' });

  const margin = { top: 24, right: 30, bottom: 40, left: 110 };
  const width = (container.clientWidth || 600) - margin.left - margin.right;
  const barHeight = 26;
  const gap = 6;
  const height = factors.length * (barHeight + gap);

  const svg = d3.select(container).append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const maxAbs = Math.max(d3.max(factors, d => Math.abs(d.value)), health.total);
  const x = d3.scaleLinear().domain([-maxAbs * 0.5, maxAbs * 1.1]).range([0, width]);

  // Zero line
  svg.append('line')
    .attr('x1', x(0)).attr('x2', x(0))
    .attr('y1', -10).attr('y2', height + 10)
    .attr('stroke', 'rgba(255,255,255,.1)').attr('stroke-width', 1);

  // Bars
  const bars = svg.selectAll('.wf-bar').data(factors).enter().append('g')
    .attr('transform', (d, i) => `translate(0, ${i * (barHeight + gap)})`);

  // Bar gradient defs
  const defs = svg.append('defs');
  const posGrad = defs.append('linearGradient').attr('id', 'wf-pos').attr('x1', '0%').attr('y1', '0%').attr('x2', '100%').attr('y2', '0%');
  posGrad.append('stop').attr('offset', '0%').attr('stop-color', '#00b894');
  posGrad.append('stop').attr('offset', '100%').attr('stop-color', '#06b6d4');
  const negGrad = defs.append('linearGradient').attr('id', 'wf-neg').attr('x1', '100%').attr('y1', '0%').attr('x2', '0%').attr('y2', '0%');
  negGrad.append('stop').attr('offset', '0%').attr('stop-color', '#d63031');
  negGrad.append('stop').attr('offset', '100%').attr('stop-color', '#e17055');
  const totGrad = defs.append('linearGradient').attr('id', 'wf-tot').attr('x1', '0%').attr('y1', '0%').attr('x2', '100%').attr('y2', '0%');
  totGrad.append('stop').attr('offset', '0%').attr('stop-color', '#ee6018');
  totGrad.append('stop').attr('offset', '100%').attr('stop-color', '#22c55e');

  bars.append('rect')
    .attr('x', d => d.value >= 0 ? x(0) : x(d.value))
    .attr('y', 0)
    .attr('width', 0)
    .attr('height', barHeight)
    .attr('rx', 4)
    .attr('fill', d => d.type === 'total' ? 'url(#wf-tot)' : d.type === 'positive' ? 'url(#wf-pos)' : 'url(#wf-neg)')
    .attr('opacity', d => d.type === 'total' ? 1 : 0.8)
    .transition().duration(600).delay((d, i) => i * 50)
    .attr('width', d => Math.abs(x(d.value) - x(0)));

  // Labels (left side)
  bars.append('text')
    .attr('x', -8).attr('y', barHeight / 2 + 1)
    .attr('text-anchor', 'end')
    .attr('fill', d => d.type === 'total' ? '#ffffff' : d.type === 'positive' ? '#22c55e' : '#d63031')
    .attr('font-size', d => d.type === 'total' ? '12px' : '11px')
    .attr('font-weight', d => d.type === 'total' ? '800' : '500')
    .attr('font-family', "'Inter', sans-serif")
    .attr('dominant-baseline', 'middle')
    .text(d => d.label);

  // Value labels (on bars)
  bars.append('text')
    .attr('x', d => d.value >= 0 ? x(d.value) + 6 : x(d.value) - 6)
    .attr('y', barHeight / 2 + 1)
    .attr('text-anchor', d => d.value >= 0 ? 'start' : 'end')
    .attr('fill', d => d.type === 'total' ? '#fff' : 'rgba(255,255,255,.6)')
    .attr('font-size', '10px').attr('font-weight', '700')
    .attr('font-family', "'JetBrains Mono', monospace")
    .attr('dominant-baseline', 'middle')
    .attr('opacity', 0)
    .transition().delay((d, i) => 300 + i * 50).duration(300).attr('opacity', 1)
    .text(d => (d.value > 0 && d.type !== 'total' ? '+' : '') + d.value);
}

// ═══════════════════════════════════════════════════════
// 8. Scan Comparison Radar Overlay
// ═══════════════════════════════════════════════════════

function renderComparisonRadar(current, previous, container) {
  if (!container) return;
  container.innerHTML = '';

  function extractAxes(r) {
    return [
      { axis: 'Health', value: r.analysis.health.total / 100 },
      { axis: 'Security', value: r.analysis.security.score / 100 },
      { axis: 'Quality', value: r.analysis.quality.quality_score / 100 },
      { axis: 'Testing', value: Math.min(1, r.analysis.quality.test_ratio * 5) },
      { axis: 'Docs', value: Math.min(1, r.analysis.quality.doc_ratio * 3) },
      { axis: 'Arch', value: r.analysis.architecture.confidence || 0.5 },
    ];
  }

  const curAxes = extractAxes(current);
  const prevAxes = extractAxes(previous);

  const w = container.clientWidth || 450;
  const h = Math.min(380, w * 0.8);
  const cx = w / 2;
  const cy = h / 2;
  const maxR = Math.min(cx, cy) - 45;
  const total = curAxes.length;
  const angleSlice = (Math.PI * 2) / total;

  const svg = d3.select(container).append('svg').attr('width', w).attr('height', h);
  const defs = svg.append('defs');

  // Gradient for current
  const curGrad = defs.append('radialGradient').attr('id', 'cmp-cur')
    .attr('cx', '50%').attr('cy', '50%').attr('r', '50%');
  curGrad.append('stop').attr('offset', '0%').attr('stop-color', '#ee6018').attr('stop-opacity', .3);
  curGrad.append('stop').attr('offset', '100%').attr('stop-color', '#22c55e').attr('stop-opacity', .08);

  // Gradient for previous
  const prevGrad = defs.append('radialGradient').attr('id', 'cmp-prev')
    .attr('cx', '50%').attr('cy', '50%').attr('r', '50%');
  prevGrad.append('stop').attr('offset', '0%').attr('stop-color', '#e17055').attr('stop-opacity', .2);
  prevGrad.append('stop').attr('offset', '100%').attr('stop-color', '#fdcb6e').attr('stop-opacity', .05);

  const g = svg.append('g').attr('transform', `translate(${cx},${cy})`);

  // Grid
  for (let lv = 1; lv <= 5; lv++) {
    const r = (maxR / 5) * lv;
    const pts = [];
    for (let i = 0; i < total; i++) {
      const a = angleSlice * i - Math.PI / 2;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    g.append('polygon').attr('points', pts.map(p => p.join(',')).join(' '))
      .attr('fill', 'none').attr('stroke', 'rgba(238,96,24,.06)').attr('stroke-width', 0.5);
  }

  // Axis lines + labels
  curAxes.forEach((d, i) => {
    const a = angleSlice * i - Math.PI / 2;
    g.append('line').attr('x1', 0).attr('y1', 0)
      .attr('x2', maxR * Math.cos(a)).attr('y2', maxR * Math.sin(a))
      .attr('stroke', 'rgba(238,96,24,.1)').attr('stroke-width', 0.5);
    const lr = maxR + 20;
    g.append('text').attr('x', lr * Math.cos(a)).attr('y', lr * Math.sin(a) + 4)
      .attr('text-anchor', Math.abs(lr * Math.cos(a)) < 5 ? 'middle' : lr * Math.cos(a) > 0 ? 'start' : 'end')
      .attr('fill', 'rgba(255,255,255,.5)').attr('font-size', '10px').attr('font-weight', '600')
      .text(d.axis);
  });

  // Previous polygon (orange)
  const prevPts = prevAxes.map((d, i) => {
    const a = angleSlice * i - Math.PI / 2;
    return [maxR * d.value * Math.cos(a), maxR * d.value * Math.sin(a)];
  });
  g.append('polygon').attr('points', prevPts.map(p => p.join(',')).join(' '))
    .attr('fill', 'url(#cmp-prev)').attr('stroke', '#e17055').attr('stroke-width', 1.5)
    .attr('stroke-dasharray', '4,3').attr('opacity', .7);

  // Current polygon (purple)
  const curPts = curAxes.map((d, i) => {
    const a = angleSlice * i - Math.PI / 2;
    return [maxR * d.value * Math.cos(a), maxR * d.value * Math.sin(a)];
  });
  g.append('polygon').attr('points', curPts.map(p => p.join(',')).join(' '))
    .attr('fill', 'url(#cmp-cur)').attr('stroke', '#ee6018').attr('stroke-width', 2);

  // Dots for current
  curPts.forEach(([px, py]) => {
    g.append('circle').attr('cx', px).attr('cy', py).attr('r', 3.5)
      .attr('fill', '#ee6018').attr('stroke', '#fff').attr('stroke-width', 1.5);
  });

  // Legend
  const legend = d3.select(container).append('div')
    .style('display', 'flex').style('justify-content', 'center').style('gap', '24px').style('margin-top', '12px');
  legend.append('div').style('font-size', '11px').style('display', 'flex').style('align-items', 'center').style('gap', '6px')
    .html('<span style="width:12px;height:3px;background:#ee6018;border-radius:2px;display:inline-block"></span><span style="color:rgba(255,255,255,.6)">Current</span>');
  legend.append('div').style('font-size', '11px').style('display', 'flex').style('align-items', 'center').style('gap', '6px')
    .html('<span style="width:12px;height:3px;background:#e17055;border-radius:2px;display:inline-block;border-top:1px dashed #e17055"></span><span style="color:rgba(255,255,255,.6)">Previous</span>');
}

// ═══════════════════════════════════════════════════════
// 9. Complexity Heatmap — File Hotspot Grid
// ═══════════════════════════════════════════════════════

function renderComplexityHeatmap(r) {
  const container = document.getElementById('complexityHeatmap');
  if (!container) return;
  container.innerHTML = '';

  const files = r.manifest.files || [];
  if (files.length < 3) {
    container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">Not enough files for heatmap</div>';
    return;
  }

  // Take top 100 files by lines, sorted descending
  const sorted = files.filter(f => f.lines > 0).sort((a, b) => b.lines - a.lines).slice(0, 100);
  const maxLines = d3.max(sorted, d => d.lines) || 1;

  const w = container.clientWidth || 700;
  const cellSize = Math.max(14, Math.min(28, Math.floor((w - 60) / Math.ceil(Math.sqrt(sorted.length)))));
  const cols = Math.floor((w - 40) / (cellSize + 3));
  const rows = Math.ceil(sorted.length / cols);
  const h = rows * (cellSize + 3) + 80;

  // Color scale: cool → hot (green → yellow → red → magenta)
  const colorScale = d3.scaleSequential()
    .domain([0, maxLines])
    .interpolator(d3.interpolateInferno);

  const svg = d3.select(container).append('svg')
    .attr('width', w).attr('height', h);

  // Title
  svg.append('text')
    .attr('x', w / 2).attr('y', 18)
    .attr('text-anchor', 'middle')
    .attr('fill', 'rgba(255,255,255,.5)')
    .attr('font-size', '11px')
    .attr('font-family', "'Inter', sans-serif")
    .text(`Top ${sorted.length} files by complexity (lines of code)`);

  const g = svg.append('g').attr('transform', 'translate(20, 36)');

  // Cells
  sorted.forEach((file, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * (cellSize + 3);
    const y = row * (cellSize + 3);

    const cell = g.append('rect')
      .attr('x', x).attr('y', y)
      .attr('width', cellSize).attr('height', cellSize)
      .attr('rx', 3)
      .attr('fill', colorScale(file.lines))
      .attr('opacity', 0)
      .attr('stroke', 'transparent')
      .attr('stroke-width', 1.5)
      .style('cursor', 'pointer');

    cell.transition()
      .duration(300)
      .delay(i * 8)
      .attr('opacity', 0.85);

    cell.on('mouseover', function (evt) {
      d3.select(this).attr('opacity', 1).attr('stroke', '#fff');
      const name = file.relative_path || file.name || '?';
      const shortName = name.length > 40 ? '...' + name.slice(-37) : name;
      tip.show(
        `<strong>${shortName}</strong><br>` +
        `<span style="color:#fdcb6e">${file.lines.toLocaleString()} lines</span><br>` +
        `<span style="color:${langColor(file.language)}">${file.language || 'Unknown'}</span>`,
        evt
      );
    });
    cell.on('mouseout', function () {
      d3.select(this).attr('opacity', 0.85).attr('stroke', 'transparent');
      tip.hide();
    });
  });

  // Legend gradient
  const legendW = Math.min(200, w * 0.4);
  const legendH = 10;
  const legendY = rows * (cellSize + 3) + 20;
  const legendX = (w - legendW) / 2 - 20;

  const defs = svg.append('defs');
  const grad = defs.append('linearGradient').attr('id', 'heatmap-grad')
    .attr('x1', '0%').attr('y1', '0%').attr('x2', '100%').attr('y2', '0%');
  const stops = [0, 0.25, 0.5, 0.75, 1];
  stops.forEach(s => {
    grad.append('stop')
      .attr('offset', `${s * 100}%`)
      .attr('stop-color', colorScale(s * maxLines));
  });

  const lg = svg.append('g').attr('transform', `translate(${legendX}, ${legendY})`);
  lg.append('rect')
    .attr('width', legendW).attr('height', legendH)
    .attr('rx', 3)
    .attr('fill', 'url(#heatmap-grad)');

  lg.append('text')
    .attr('x', 0).attr('y', legendH + 14)
    .attr('fill', 'rgba(255,255,255,.4)')
    .attr('font-size', '9px')
    .attr('font-family', "'JetBrains Mono', monospace")
    .text('0');

  lg.append('text')
    .attr('x', legendW).attr('y', legendH + 14)
    .attr('text-anchor', 'end')
    .attr('fill', 'rgba(255,255,255,.4)')
    .attr('font-size', '9px')
    .attr('font-family', "'JetBrains Mono', monospace")
    .text(maxLines.toLocaleString() + ' lines');

  lg.append('text')
    .attr('x', legendW / 2).attr('y', legendH + 14)
    .attr('text-anchor', 'middle')
    .attr('fill', 'rgba(255,255,255,.3)')
    .attr('font-size', '9px')
    .text('Complexity');
}

// ═══════════════════════════════════════════════════════
// 10. Contribution Flame Chart — Phase 5F
// ═══════════════════════════════════════════════════════

function renderContribFlame(r) {
  const container = document.getElementById('contribFlame');
  if (!container) return;
  container.innerHTML = '';

  const git = r.manifest.git_history;
  if (!git || !git.top_contributors || !git.commits_by_month) {
    container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">No contributor data for flame chart</div>';
    return;
  }

  const contributors = git.top_contributors.slice(0, 8);
  const months = Object.keys(git.commits_by_month).sort();

  if (!months.length || !contributors.length) {
    container.innerHTML = '<div style="color:var(--text-muted);padding:30px;text-align:center;font-size:12px">Insufficient data for flame chart</div>';
    return;
  }

  // Build simulated contribution data per contributor per month
  // Since we only have total commits_by_month and per-contributor totals,
  // we'll distribute proportionally
  const totalCommits = contributors.reduce((s, c) => s + c.commit_count, 0);
  const data = [];

  months.forEach(month => {
    const monthTotal = git.commits_by_month[month] || 0;
    contributors.forEach(contrib => {
      const ratio = contrib.commit_count / totalCommits;
      const estimated = Math.round(monthTotal * ratio);
      data.push({ month, contributor: contrib.name, value: estimated });
    });
  });

  // Colors for contributors
  const contribColors = [
    '#ee6018', '#06b6d4', '#ee6018', '#fdcb6e',
    '#00b894', '#e17055', '#22c55e', '#d63031',
  ];

  const margin = { top: 20, right: 120, bottom: 40, left: 50 };
  const w = (container.clientWidth || 700) - margin.left - margin.right;
  const h = Math.min(320, Math.max(200, months.length * 4)) - margin.top - margin.bottom;

  // Stack the data
  const stackData = months.map(month => {
    const row = { month };
    contributors.forEach(c => {
      const entry = data.find(d => d.month === month && d.contributor === c.name);
      row[c.name] = entry ? entry.value : 0;
    });
    return row;
  });

  const keys = contributors.map(c => c.name);
  const stack = d3.stack().keys(keys).order(d3.stackOrderInsideOut);
  const series = stack(stackData);

  const svg = d3.select(container).append('svg')
    .attr('width', w + margin.left + margin.right)
    .attr('height', h + margin.top + margin.bottom)
    .append('g').attr('transform', `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(months)
    .range([0, w])
    .padding(0.05);

  const maxY = d3.max(series, s => d3.max(s, d => d[1])) || 1;
  const y = d3.scaleLinear()
    .domain([0, maxY * 1.1])
    .range([h, 0]);

  const color = d3.scaleOrdinal()
    .domain(keys)
    .range(contribColors);

  // Grid lines
  svg.selectAll('.grid')
    .data(y.ticks(5))
    .enter().append('line')
    .attr('x1', 0).attr('x2', w)
    .attr('y1', d => y(d)).attr('y2', d => y(d))
    .attr('stroke', 'rgba(255,255,255,.04)');

  // Stacked bars with flame-like rounded tops
  const groups = svg.selectAll('.flame-group')
    .data(series)
    .enter().append('g')
    .attr('class', 'flame-group')
    .attr('fill', d => color(d.key));

  groups.selectAll('rect')
    .data(d => d)
    .enter().append('rect')
    .attr('class', 'flame-cell')
    .attr('x', d => x(d.data.month))
    .attr('width', x.bandwidth())
    .attr('y', h)
    .attr('height', 0)
    .attr('rx', 2)
    .attr('opacity', 0.8)
    .on('mouseover', function (evt, d) {
      d3.select(this).attr('opacity', 1).attr('stroke', '#fff').attr('stroke-width', 1);
      const key = d3.select(this.parentNode).datum().key;
      const val = d[1] - d[0];
      tip.show(`<strong>${key}</strong><br>${d.data.month}<br>${val} commits`, evt);
    })
    .on('mouseout', function () {
      d3.select(this).attr('opacity', 0.8).attr('stroke', 'none');
      tip.hide();
    })
    .transition()
    .duration(600)
    .delay((d, i) => i * 15)
    .attr('y', d => y(d[1]))
    .attr('height', d => Math.max(0, y(d[0]) - y(d[1])));

  // X Axis
  const labelEvery = Math.max(1, Math.ceil(months.length / 10));
  svg.append('g')
    .attr('transform', `translate(0,${h})`)
    .call(d3.axisBottom(x).tickValues(months.filter((_, i) => i % labelEvery === 0)))
    .selectAll('text')
    .attr('fill', 'rgba(255,255,255,.4)')
    .attr('font-size', '9px')
    .attr('transform', 'rotate(-35)')
    .style('text-anchor', 'end');
  svg.selectAll('.domain,.tick line').attr('stroke', 'rgba(255,255,255,.08)');

  // Y Axis
  svg.append('g')
    .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format('~s')))
    .selectAll('text')
    .attr('fill', 'rgba(255,255,255,.4)')
    .attr('font-size', '9px');
  svg.selectAll('.domain,.tick line').attr('stroke', 'rgba(255,255,255,.08)');

  // Legend (right side)
  const legend = svg.append('g')
    .attr('transform', `translate(${w + 16}, 0)`);

  keys.forEach((key, i) => {
    const g = legend.append('g')
      .attr('transform', `translate(0, ${i * 22})`);

    g.append('rect')
      .attr('width', 12).attr('height', 12)
      .attr('rx', 3)
      .attr('fill', color(key))
      .attr('opacity', 0.85);

    g.append('text')
      .attr('x', 18).attr('y', 10)
      .attr('fill', 'rgba(255,255,255,.55)')
      .attr('font-size', '10px')
      .attr('font-family', "'Inter', sans-serif")
      .text(key.length > 12 ? key.slice(0, 11) + '…' : key);
  });

  // Title
  svg.append('text')
    .attr('x', w / 2).attr('y', -6)
    .attr('text-anchor', 'middle')
    .attr('fill', 'rgba(255,255,255,.4)')
    .attr('font-size', '10px')
    .attr('font-family', "'Inter', sans-serif")
    .text('Contributor activity distribution over time');
}
