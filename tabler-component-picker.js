/**
 * tabler-component-picker.js
 * Located at: dashboard/tabler-component-picker.js (one level above dist/)
 *
 * Adds visual identification to components and sub-elements of Tabler HTML pages
 * to make it easier to extract exact snippets for migration (e.g. from BulmaCSS to Tabler).
 */
(() => {
  if (window.__tablerComponentPickerLoaded) return;
  window.__tablerComponentPickerLoaded = true;

  const CONFIG = {
    hotkey: { altKey: true, key: 'l' }, // Alt + L toggles inspection mode
    startActive: true,
    topSelectors: [
      '.card',
      '.table-responsive',
      '.modal',
      '.alert',
      '.offcanvas',
      '.nav-tabs',
      '.accordion',
      '.row > [class*="col-"]'
    ].join(','),
    subSelectors: [
      '.card-header',
      '.card-body',
      '.card-footer',
      '.row > [class*="col-"]',
      '.progress',
      '.chart',
      '[id*="chart"]',
      '[class*="chart"]',
      'svg',
      '.table',
      '.btn-list',
      '.list-group'
    ].join(','),
    ignoreSelectors: [
      '#tcp-root',
      '#tcp-badge',
      '#tcp-toast',
      '.tcp-ui',
      'script',
      'style',
      'link',
      'meta'
    ].join(',')
  };

  let isActive = CONFIG.startActive;
  let currentTarget = null;
  let lastCopiedEl = null;

  // --- Utilities ---
  const slugify = (text = '') =>
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 36);

  const getFileName = () => {
    const pathname = decodeURIComponent(window.location.pathname || '');
    const parts = pathname.split('/').filter(Boolean);
    if (!parts.length) return 'index.html';
    const last = parts[parts.length - 1];
    // Directory URL (e.g. /dashboard) → normalize to /dashboard/index.html
    if (!/\./.test(last)) return `${parts.join('/')}/index.html`;
    // If inside /dist/..., include the path relative to dist or the file name
    const distIdx = parts.indexOf('dist');
    if (distIdx !== -1 && distIdx < parts.length - 1) {
      return parts.slice(distIdx + 1).join('/');
    }
    return last;
  };

  const isIgnored = (el) => {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
    return Boolean(el.closest(CONFIG.ignoreSelectors));
  };

  // --- Isolated Picker styles ---
  const styleEl = document.createElement('style');
  styleEl.id = 'tcp-styles';
  styleEl.textContent = `
    .tcp-highlight {
      outline: 2px dashed #206bc4 !important;
      outline-offset: -2px;
      position: relative;
    }
    .tcp-highlight-sub {
      outline: 2px solid #0ca678 !important;
      outline-offset: -2px;
    }
    .tcp-copied-flash {
      outline: 3px solid #2fb344 !important;
      outline-offset: -2px;
      transition: outline-color 0.2s ease;
    }
    #tcp-badge {
      position: fixed;
      z-index: 999999;
      display: none;
      align-items: center;
      gap: 6px;
      background: #182433;
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 6px;
      padding: 4px 8px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      line-height: 1.2;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
      pointer-events: auto;
      user-select: none;
    }
    #tcp-badge .tcp-id-label {
      color: #74c0fc;
      font-weight: 600;
      max-width: 280px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    #tcp-badge .tcp-copy-btn {
      appearance: none;
      border: 0;
      border-radius: 4px;
      background: #206bc4;
      color: #ffffff;
      font-family: inherit;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 7px;
      cursor: pointer;
      transition: background 0.15s ease;
    }
    #tcp-badge .tcp-copy-btn:hover {
      background: #1c5ca8;
    }
    #tcp-badge .tcp-copy-btn.is-sub {
      background: #0ca678;
    }
    #tcp-badge .tcp-copy-btn.is-sub:hover {
      background: #099268;
    }
    #tcp-toast {
      position: fixed;
      right: 16px;
      bottom: 16px;
      z-index: 999999;
      background: #182433;
      color: #ffffff;
      border-left: 4px solid #2fb344;
      border-radius: 6px;
      padding: 10px 14px;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
      opacity: 0;
      transform: translateY(8px);
      transition: opacity 0.2s ease, transform 0.2s ease;
      pointer-events: none;
      max-width: 420px;
    }
    #tcp-toast.is-visible {
      opacity: 1;
      transform: translateY(0);
    }
    #tcp-status-pill {
      position: fixed;
      left: 16px;
      bottom: 16px;
      z-index: 999998;
      background: rgba(24, 36, 51, 0.92);
      color: #e2e8f0;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 999px;
      padding: 5px 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 11px;
      pointer-events: none;
      opacity: 0.85;
    }
  `;
  document.head.appendChild(styleEl);

  // --- Floating UI elements ---
  const badgeEl = document.createElement('div');
  badgeEl.id = 'tcp-badge';
  badgeEl.className = 'tcp-ui';
  badgeEl.innerHTML = `
    <span class="tcp-id-label"></span>
    <button type="button" class="tcp-copy-btn">Copy HTML</button>
  `;
  const badgeLabelEl = badgeEl.querySelector('.tcp-id-label');
  const badgeBtnEl = badgeEl.querySelector('.tcp-copy-btn');
  document.body.appendChild(badgeEl);

  const toastEl = document.createElement('div');
  toastEl.id = 'tcp-toast';
  toastEl.className = 'tcp-ui';
  document.body.appendChild(toastEl);

  const statusPillEl = document.createElement('div');
  statusPillEl.id = 'tcp-status-pill';
  statusPillEl.className = 'tcp-ui';
  document.body.appendChild(statusPillEl);

  let toastTimer = null;
  const showToast = (message) => {
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2400);
  };

  const updateStatusPill = () => {
    statusPillEl.textContent = isActive
      ? 'Picker ON (Alt+L) • Hover + Copy HTML'
      : 'Picker OFF (Alt+L)';
  };

  // --- Unique ID mapping per component ---
  const counters = new Map();
  const nextCounter = (key) => {
    const val = (counters.get(key) || 0) + 1;
    counters.set(key, val);
    return String(val).padStart(2, '0');
  };

  const inferRole = (el) => {
    if (el.matches('.card')) return 'card';
    if (el.matches('.table-responsive')) return 'table-wrapper';
    if (el.matches('.table')) return 'table';
    if (el.matches('.modal')) return 'modal';
    if (el.matches('.alert')) return 'alert';
    if (el.matches('.offcanvas')) return 'offcanvas';
    if (el.matches('.card-header')) return 'card-header';
    if (el.matches('.card-body')) return 'card-body';
    if (el.matches('.card-footer')) return 'card-footer';
    if (el.matches('.progress')) return 'progress';
    if (el.matches('svg')) return 'svg';
    if (el.matches('[id*="chart"], [class*="chart"], .chart')) return 'chart';
    if (el.matches('.btn-list')) return 'btn-list';
    if (el.matches('.list-group')) return 'list-group';
    if (el.matches('[class*="col-"]')) return 'col';
    return slugify(el.tagName.toLowerCase()) || 'block';
  };

  const inferTitleHint = (el) => {
    const heading = el.querySelector('.card-title, h1, h2, h3, h4, .h1, .h2, .h3, .h4');
    if (heading && heading.textContent) {
      return slugify(heading.textContent.trim());
    }
    if (el.id) return slugify(el.id);
    return '';
  };

  // A .col-* that only wraps a card/table is not a component — the component is the child.
  const isColWrapper = (el) =>
    el &&
    el.matches &&
    el.matches('[class*="col-"]') &&
    Boolean(el.querySelector('.card, .table-responsive'));

  const assignIds = () => {
    const tops = Array.from(document.querySelectorAll(CONFIG.topSelectors)).filter((el) => {
      if (isIgnored(el)) return false;
      // Skip .col-* wrappers that only wrap an already registered .card
      if (isColWrapper(el)) {
        return false;
      }
      // Avoid nested top-level duplicates inside another top-level.
      // EXCEPTION: the ignored .col-* wrapper above does not block its child (card inside col is the default dashboard case).
      const parentTop = el.parentElement ? el.parentElement.closest(CONFIG.topSelectors) : null;
      if (!parentTop || isIgnored(parentTop)) return true;
      if (isColWrapper(parentTop)) return true;
      return false;
    });

    tops.forEach((topEl) => {
      if (!topEl.dataset.tcpId) {
        const role = inferRole(topEl);
        const hint = inferTitleHint(topEl);
        const num = nextCounter(role);
        topEl.dataset.tcpId = hint ? `${role}-${num}-${hint}` : `${role}-${num}`;
        topEl.dataset.tcpRole = role;
      }

      const subCounters = new Map();
      const subs = Array.from(topEl.querySelectorAll(CONFIG.subSelectors)).filter((sub) => {
        if (isIgnored(sub) || sub === topEl) return false;
        // Skip sub-elements that are as large as (or larger than) the whole container.
        // Only applies when layout is measurable (offsetHeight 0 = DOM not painted yet).
        if (topEl.offsetHeight > 0 && topEl.offsetWidth > 0) {
          if (sub.offsetHeight >= topEl.offsetHeight * 0.95 && sub.offsetWidth >= topEl.offsetWidth * 0.95) {
            return false;
          }
        }
        return true;
      });

      subs.forEach((subEl) => {
        if (!subEl.dataset.tcpId) {
          const subRole = inferRole(subEl);
          const hint = inferTitleHint(subEl);
          const idx = (subCounters.get(subRole) || 0) + 1;
          subCounters.set(subRole, idx);
          const subName = hint ? `${subRole}-${idx}-${hint}` : `${subRole}-${idx}`;
          subEl.dataset.tcpId = `${topEl.dataset.tcpId} > ${subName}`;
          subEl.dataset.tcpRole = subRole;
          subEl.dataset.tcpIsSub = '1';
        }
      });
    });
  };

  // --- Pick the most specific target under the cursor ---
  const pickTargetFromPoint = (clientX, clientY) => {
    const stack = document.elementsFromPoint(clientX, clientY);
    for (const node of stack) {
      if (isIgnored(node)) continue;
      // Prefer the innermost annotated sub-elements
      const sub = node.closest('[data-tcp-is-sub="1"]');
      if (sub && !isIgnored(sub)) {
        return { el: sub, isSub: true };
      }
      const top = node.closest('[data-tcp-id]');
      if (top && !isIgnored(top)) {
        return { el: top, isSub: false };
      }
    }
    return null;
  };

  const clearHighlights = () => {
    document.querySelectorAll('.tcp-highlight, .tcp-highlight-sub').forEach((el) => {
      el.classList.remove('tcp-highlight', 'tcp-highlight-sub');
    });
  };

  const positionBadge = (el) => {
    const rect = el.getBoundingClientRect();
    const badgeHeight = 28;
    const badgeWidth = Math.min(380, window.innerWidth - 16);

    let top = rect.top - badgeHeight - 4;
    if (top < 8) {
      top = Math.min(window.innerHeight - badgeHeight - 8, rect.top + 6);
    }
    let left = Math.max(8, Math.min(rect.left + 6, window.innerWidth - badgeWidth - 8));

    badgeEl.style.top = `${Math.round(top)}px`;
    badgeEl.style.left = `${Math.round(left)}px`;
    badgeEl.style.display = 'flex';
  };

  // Grace period to reach the button: delayed hide, cancellable on badge hover.
  let hideTimer = null;
  const HIDE_DELAY = 700;
  const cancelHide = () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  };
  const scheduleHide = (delay = HIDE_DELAY) => {
    cancelHide();
    hideTimer = setTimeout(() => {
      clearHighlights();
      currentTarget = null;
      badgeEl.style.display = 'none';
      hideTimer = null;
    }, delay);
  };
  badgeEl.addEventListener('mouseenter', cancelHide);
  badgeEl.addEventListener('mouseleave', () => scheduleHide(350));

  const setHoveredTarget = (picked) => {
    if (!isActive || !picked) {
      // Don't hide immediately: give the pointer time to reach the button.
      if (currentTarget && !hideTimer) scheduleHide();
      return;
    }
    cancelHide();

    if (currentTarget && currentTarget.el === picked.el) {
      positionBadge(picked.el);
      return;
    }

    clearHighlights();
    currentTarget = picked;
    picked.el.classList.add(picked.isSub ? 'tcp-highlight-sub' : 'tcp-highlight');

    badgeLabelEl.textContent = picked.el.dataset.tcpId;
    if (hasChart(picked.el)) {
      badgeBtnEl.textContent = 'Copy for agent (HTML+JS)';
    } else {
      badgeBtnEl.textContent = picked.isSub ? 'Copy sub-block' : 'Copy component';
    }
    badgeBtnEl.classList.toggle('is-sub', picked.isSub);
    positionBadge(picked.el);
  };

  // --- Chart detection (for rich agent copy) ---
  const CHART_SEL = '[id*="chart"], [class*="chart"], .apexcharts, .apexcharts-canvas';
  const hasChart = (el) => {
    if (!el || !el.querySelector) return false;
    if (el.matches && el.matches(CHART_SEL)) return true;
    return Boolean(el.querySelector(CHART_SEL));
  };
  const isApexGeneratedId = (id) => /^apexcharts/i.test(id || '');
  const getChartIds = (root) => {
    const ids = [];
    // Source ids only: ignore Apex runtime-generated nodes (e.g. apexchartsactive-users)
    // and any id inside .apexcharts (rendered container, not source).
    const push = (n) => {
      if (!n.id || ids.includes(n.id)) return;
      if (!/chart/i.test(n.id)) return;
      if (isApexGeneratedId(n.id)) return;
      if (n.closest && n.closest('.apexcharts, .apexcharts-canvas, .apexcharts-svg')) {
        // If the node itself IS the source box containing .apexcharts, keep it; if it lives
        // inside the render, skip it. Typical source box: <div id="chart-x" class="..."> (no
        // .apexcharts ancestor inside the card). Since root is the card, an outside .apexcharts
        // ancestor does not count — only check inside root. Safe simplification: skip ids
        // starting with apexcharts (already done) and keep the rest.
      }
      ids.push(n.id);
    };
    if (root.id) push(root);
    root.querySelectorAll('[id*="chart"]').forEach((n) => {
      if (isApexGeneratedId(n.id)) return;
      // Skip generated mirrors inside the rendered canvas
      if (n.closest && n.closest('.apexcharts-canvas') && n.classList && n.classList.contains('apexcharts-canvas')) return;
      push(n);
    });
    return ids.filter((id) => !isApexGeneratedId(id));
  };
  const findChartLib = () => {
    const s = document.querySelector('script[src*="apexcharts"]');
    if (s) return s.getAttribute('src');
    if (window.ApexCharts) return 'apexcharts (global ApexCharts detected)';
    return 'apexcharts.min.js (not detected in <head> — check dist/libs)';
  };
  const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Exact id match: prevents 'chart-active-users' from matching 'chart-active-users-4'.
  // Accepts typical JS delimiters: quotes, #, ., =, :, (, ,, whitespace, end.
  const scriptMentionsId = (txt, id) => {
    const re = new RegExp(`['"#.]${escapeRegExp(id)}(?=['"\\s,\\)\\}:;]|$)`, 'm');
    return re.test(txt);
  };
  // Extract <script> blocks that initialize the chart ids (source, not rendered DOM)
  const extractChartScripts = (ids) => {
    if (!ids.length) return '';
    const chunks = [];
    document.querySelectorAll('script:not([src])').forEach((s) => {
      const txt = s.textContent || '';
      if (txt.includes('__tablerComponentPickerLoaded') || txt.includes('data-tcp-id')) return;
      const hit = ids.filter((id) => id && scriptMentionsId(txt, id));
      if (hit.length) chunks.push(`// init for: ${hit.map((h) => '#' + h).join(', ')}\n${txt.trim()}`);
    });
    return chunks.join('\n\n/* ---- */\n\n').trim();
  };

  // --- Clone cleanup and clipboard copy ---
  const formatHtmlSnippet = (el) => {
    const clone = el.cloneNode(true);
    const cleanNode = (node) => {
      node.removeAttribute('data-tcp-id');
      node.removeAttribute('data-tcp-role');
      node.removeAttribute('data-tcp-is-sub');
      node.classList.remove('tcp-highlight', 'tcp-highlight-sub', 'tcp-copied-flash');
      if (node.classList.length === 0) node.removeAttribute('class');
    };
    // querySelectorAll skips the root — clean the clone itself too
    cleanNode(clone);
    clone.querySelectorAll('.tcp-ui, [data-tcp-id], [data-tcp-role], [data-tcp-is-sub], .tcp-highlight, .tcp-highlight-sub, .tcp-copied-flash').forEach(cleanNode);
    clone.querySelectorAll('.tcp-ui').forEach((ui) => ui.remove());

    const file = getFileName();
    const id = el.dataset.tcpId || 'component';
    const chartIds = getChartIds(el);
    const isAgentMode = hasChart(el);

    if (!isAgentMode) {
      const html = clone.outerHTML.trim();
      return `<!-- file: ${file} | component: ${id} -->\n${html}`;
    }

    // Agent mode: replace rendered SVG (Apex) with svg-start/svg-end markers
    // so the agent/human can paste the SVG of their choice precisely.
    const boxes = [];
    if (clone.matches && clone.matches(CHART_SEL)) boxes.push(clone);
    clone.querySelectorAll(CHART_SEL).forEach((n) => {
      // Avoid nested markers: only the outermost box per chart
      if (!boxes.some((b) => b.contains(n))) boxes.push(n);
    });
    boxes.forEach((box) => {
      const label = box.id ? `#${box.id}` : `.${(box.className.baseVal !== undefined ? box.className.baseVal : box.className || '').toString().split(/\s+/)[0]}`;
      box.innerHTML = `\n<!-- svg-start: ${label} (original SVG/rendered chart area — paste your SVG here) -->\n<!-- svg-end: ${label} -->\n`;
    });

    const lib = findChartLib();
    const scripts = extractChartScripts(chartIds);
    const html = clone.outerHTML.trim();
    const chartList = chartIds.length ? chartIds.map((c) => `#${c}`).join(', ') : '(chart without id)';
    let out = `<!-- file: ${file} | component: ${id} -->\n`;
    out += `<!-- deps: ${lib} -->\n`;
    out += `<!-- chart: ${chartList} (rendered svg omitted — see svg-start/svg-end markers) -->\n`;
    out += html;
    if (scripts) {
      out += `\n\n<script>\n// init extracted from ${file} for ${chartList}\n${scripts}\n</script>`;
    } else {
      out += `\n\n<!-- init JS not auto-located for ${chartList} — search document.getElementById('${chartIds[0] || 'chart-x'}') in the page footer scripts -->`;
    }
    return out;
  };

  const copyToClipboard = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      // Fallback below for file:// or restricted contexts
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_) {
      ok = false;
    }
    document.body.removeChild(textarea);
    return ok;
  };

  badgeBtnEl.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!currentTarget || !currentTarget.el) return;

    const targetEl = currentTarget.el;
    const payload = formatHtmlSnippet(targetEl);
    const ok = await copyToClipboard(payload);

    if (ok) {
      if (lastCopiedEl) lastCopiedEl.classList.remove('tcp-copied-flash');
      targetEl.classList.add('tcp-copied-flash');
      lastCopiedEl = targetEl;
      setTimeout(() => targetEl.classList.remove('tcp-copied-flash'), 900);

      showToast(hasChart(targetEl) ? `Copied for agent (HTML+JS): ${targetEl.dataset.tcpId} (${getFileName()})` : `Copied: ${targetEl.dataset.tcpId} (${getFileName()})`);
    } else {
      showToast('Could not copy to the clipboard automatically.');
    }
  });

  // --- Mouse and keyboard listeners ---
  document.addEventListener(
    'mousemove',
    (event) => {
      if (!isActive) return;
      if (event.target && event.target.closest && event.target.closest('#tcp-badge')) return;
      const picked = pickTargetFromPoint(event.clientX, event.clientY);
      setHoveredTarget(picked);
    },
    { passive: true }
  );

  document.addEventListener('scroll', () => {
    if (isActive && currentTarget && currentTarget.el) {
      positionBadge(currentTarget.el);
    }
  }, { passive: true });

  document.addEventListener('keydown', (event) => {
    if (
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      event.key &&
      event.key.toLowerCase() === CONFIG.hotkey.key
    ) {
      event.preventDefault();
      isActive = !isActive;
      updateStatusPill();
      if (!isActive) {
        cancelHide();
        clearHighlights();
        currentTarget = null;
        badgeEl.style.display = 'none';
      }
      showToast(isActive ? 'Inspection mode enabled (Alt+L)' : 'Inspection mode disabled (Alt+L)');
    }
  });

  // --- Initialization ---
  const init = () => {
    assignIds();
    updateStatusPill();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  // Re-scan after full layout (charts/maps may change measurements)
  window.addEventListener('load', assignIds);

  // Minimal API for smoke tests: window.__tcp.count() / window.__tcp.rescan()
  window.__tcp = {
    rescan: assignIds,
    count: () => document.querySelectorAll('[data-tcp-id]').length,
    isActive: () => isActive,
    hasChart,
    preview: () => (currentTarget ? formatHtmlSnippet(currentTarget.el) : '(no target — hover a component)'),
  };
})();
