// Book page reading tools (hand-edited, defer):
// - Font size controls (أ− / أ+) in .actions, remembered in localStorage "fs" (applied before paint by theme.js).
// - Harakat-insensitive in-book search bar (#findbar), opened from .actions, floating #findbtn, or "/".
// - Short passage deep links (#p12 or #p12-16, 1-based over direct p/h2/h3 in article.text).
(function () {
  var art = document.querySelector('article.text');
  if (!art) return;

  var AR = '٠١٢٣٤٥٦٧٨٩';
  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[d]; }); }

  // ---- Font size controls ----
  var DEFAULT_FS = 1.5;
  var STEPS = [0.8, 0.9, 1, 1.12, 1.25, 1.38, 1.5, 1.65, 1.85, 2.05, 2.25];
  var DEFAULT_IDX = STEPS.indexOf(DEFAULT_FS);
  var root = document.documentElement;
  function curScale() {
    var v = parseFloat(root.style.getPropertyValue('--fs'));
    return (v >= STEPS[0] && v <= STEPS[STEPS.length - 1]) ? v : DEFAULT_FS;
  }
  function stepIndex(v) {
    var best = DEFAULT_IDX, diff = 9;
    for (var i = 0; i < STEPS.length; i++) {
      var d = Math.abs(STEPS[i] - v);
      if (d < diff) { diff = d; best = i; }
    }
    return best;
  }
  function anchorPara() {
    if (art.getBoundingClientRect().top > 0) return null;
    var ps = art.querySelectorAll(':scope > p, :scope > h2, :scope > h3');
    var lo = 0, hi = ps.length - 1;
    if (hi < 0) return null;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (ps[mid].getBoundingClientRect().bottom > 1) hi = mid; else lo = mid + 1;
    }
    var r = ps[lo].getBoundingClientRect();
    return { el: ps[lo], f: r.height ? Math.max(0, Math.min(1, -r.top / r.height)) : 0 };
  }
  var idx = stepIndex(curScale());
  var bDec, bInc;
  function setScale(newIdx) {
    newIdx = Math.max(0, Math.min(STEPS.length - 1, newIdx));
    if (newIdx === idx) return;
    var anc = anchorPara();
    idx = newIdx;
    var v = STEPS[idx];
    if (v === DEFAULT_FS) {
      root.style.removeProperty('--fs');
      try { localStorage.removeItem('fs'); } catch (e) {}
    } else {
      root.style.setProperty('--fs', String(v));
      try { localStorage.setItem('fs', String(v)); } catch (e) {}
    }
    syncFsButtons();
    if (anc) {
      var r0 = anc.el.getBoundingClientRect();
      instantScroll(window.scrollY + r0.top + r0.height * anc.f);
      requestAnimationFrame(function () {
        var r = anc.el.getBoundingClientRect();
        instantScroll(window.scrollY + r.top + r.height * anc.f);
      });
    }
  }
  function instantScroll(y) {
    var prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo({ top: Math.max(0, y), left: 0, behavior: 'instant' });
    root.style.scrollBehavior = prev;
  }
  function settleToEl(el, pad, onDone) {
    var tries = 0, stable = 0;
    function jump() {
      var r = el.getBoundingClientRect();
      var diff = r.top - pad;
      var before = window.scrollY;
      instantScroll(before + diff);
      return Math.abs(diff) <= 1.5 || Math.abs(window.scrollY - before) < 1;
    }
    jump();
    function step() {
      if (!el.isConnected) { if (onDone) onDone(); return; }
      stable = jump() ? stable + 1 : 0;
      if (++tries < 6 && stable < 2) requestAnimationFrame(step);
      else if (onDone) onDone();
    }
    requestAnimationFrame(step);
  }
  function syncFsButtons() {
    if (bDec) bDec.disabled = idx <= 0;
    if (bInc) bInc.disabled = idx >= STEPS.length - 1;
  }

  var SEARCH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';
  var actions = document.querySelector('.actions');
  if (actions) {
    var tools = document.createElement('div');
    tools.className = 'read-tools';
    tools.setAttribute('role', 'group');
    tools.setAttribute('aria-label', 'أدوات القراءة');
    bInc = document.createElement('button');
    bInc.type = 'button'; bInc.className = 'tool-btn'; bInc.textContent = 'أ+';
    bInc.setAttribute('aria-label', 'تكبير الخط'); bInc.title = 'تكبير الخط';
    bInc.onclick = function () { setScale(idx + 1); };
    bDec = document.createElement('button');
    bDec.type = 'button'; bDec.className = 'tool-btn'; bDec.textContent = 'أ−';
    bDec.setAttribute('aria-label', 'تصغير الخط'); bDec.title = 'تصغير الخط';
    bDec.onclick = function () { setScale(idx - 1); };
    var bFindTop = document.createElement('button');
    bFindTop.type = 'button'; bFindTop.className = 'tool-btn find-trigger';
    bFindTop.setAttribute('aria-label', 'بحث في الكتاب'); bFindTop.title = 'بحث في الكتاب (/)';
    bFindTop.innerHTML = SEARCH_SVG;
    bFindTop.onclick = function () { openFind(bFindTop); };
    tools.appendChild(bInc);
    tools.appendChild(bDec);
    tools.appendChild(bFindTop);
    var meta = actions.querySelector('.meta');
    if (meta) actions.insertBefore(tools, meta); else actions.appendChild(tools);
    var syncToolsLang = function () {
      var tr = function (k, fb) { return (window.KM_I18N && window.KM_I18N.t && window.KM_I18N.t(k) !== k) ? window.KM_I18N.t(k) : fb; };
      bInc.textContent = tr('fsize_inc_btn', 'أ+');
      bInc.setAttribute('aria-label', tr('fsize_inc', 'تكبير الخط')); bInc.title = tr('fsize_inc', 'تكبير الخط');
      bDec.textContent = tr('fsize_dec_btn', 'أ−');
      bDec.setAttribute('aria-label', tr('fsize_dec', 'تصغير الخط')); bDec.title = tr('fsize_dec', 'تصغير الخط');
      var fl = tr('find_book', 'بحث في الكتاب');
      bFindTop.setAttribute('aria-label', fl); bFindTop.title = fl + ' (/)';
      if (fabBtn) { fabBtn.setAttribute('aria-label', fl); fabBtn.title = fl + ' (/)'; }
      if (input) { input.placeholder = fl; input.setAttribute('aria-label', fl); }
    };
    document.addEventListener('km:lang', syncToolsLang);
    syncFsButtons();
    syncToolsLang();
  }

  // ---- Floating search button in .fab ----
  var fabBtn = document.createElement('button');
  fabBtn.id = 'findbtn'; fabBtn.type = 'button';
  var _fl = (window.KM_I18N && window.KM_I18N.t && window.KM_I18N.t('find_book') !== 'find_book') ? window.KM_I18N.t('find_book') : 'بحث في الكتاب';
  fabBtn.setAttribute('aria-label', _fl); fabBtn.title = _fl + ' (/)';
  fabBtn.innerHTML = SEARCH_SVG;
  fabBtn.onclick = function () { openFind(fabBtn); };
  var fab = (window.KM && window.KM.fab) ? window.KM.fab() : document.body;
  var totop = document.getElementById('totop');
  if (totop && totop.parentNode === fab) fab.insertBefore(fabBtn, totop); else fab.appendChild(fabBtn);
  var fabOn = false;
  function fabVis() {
    var v = scrollY > innerHeight * 0.6;
    if (v !== fabOn) { fabOn = v; fabBtn.classList.toggle('on', v); }
  }
  addEventListener('scroll', fabVis, { passive: true });
  fabVis();

  // ---- Harakat-insensitive in-book search ----
  var STRIP = /[\u064B-\u065F\u0670\u0640]/;
  var STRIP_G = /[\u064B-\u065F\u0670\u0640]/g;
  function normChar(ch) {
    if (STRIP.test(ch)) return '';
    if (ch === 'أ' || ch === 'إ' || ch === 'آ' || ch === 'ٱ') return 'ا';
    if (ch === 'ة') return 'ه';
    if (ch === 'ى') return 'ي';
    return ch.toLowerCase();
  }
  function normStr(s) {
    return s.replace(STRIP_G, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
  }

  var bar = null, input = null, cntEl = null, prevBtn = null, nextBtn = null, opener = null;
  var blocks = null;       // [{ el, text }] built lazily on first open
  var matches = [];        // [{ bi, start, end }]
  var curMatch = -1;
  var markedEls = [];      // elements currently containing <mark class="hit">
  var debounce = null;
  var MAX_ALL_MARKS = 300; // above this, highlight only the active block so 1-letter queries on 5MB books stay instant

  function textNodes(el) {
    var out = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      var n = w.currentNode, p = n.parentNode;
      if (p && p.classList && p.classList.contains('nref')) continue;
      out.push(n);
    }
    return out;
  }
  function buildIndex() {
    if (blocks) return;
    blocks = [];
    var els = art.querySelectorAll('p, h2, h3, td, th, .tree .node');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.querySelector('p, h2, h3')) continue;
      var nodes = textNodes(el), s = '';
      for (var j = 0; j < nodes.length; j++) s += nodes[j].nodeValue;
      var n = normStr(s);
      if (n) blocks.push({ el: el, norm: n });
    }
  }

  function clearMarks() {
    for (var i = 0; i < markedEls.length; i++) {
      var el = markedEls[i];
      var ms = el.querySelectorAll('mark.hit');
      for (var j = 0; j < ms.length; j++) {
        var m = ms[j], p = m.parentNode;
        while (m.firstChild) p.insertBefore(m.firstChild, m);
        p.removeChild(m);
      }
      el.normalize();
    }
    markedEls = [];
  }

  // Highlight normalized ranges [{start, end, active}] inside a single block element while keeping harakat intact.
  function highlightBlock(el, ranges) {
    var nodes = textNodes(el);
    var map = []; // normalized index -> { node, start, end }
    for (var ni = 0; ni < nodes.length; ni++) {
      var node = nodes[ni], val = node.nodeValue, len = val.length;
      for (var ci = 0; ci < len; ci++) {
        var nc = normChar(val[ci]);
        if (!nc) {
          if (map.length && map[map.length - 1].node === node) map[map.length - 1].end = ci + 1;
          continue;
        }
        map.push({ node: node, start: ci, end: ci + 1 });
      }
    }
    // Group per-node slices to wrap in reverse document order so offsets stay valid.
    var slices = [];
    for (var ri = 0; ri < ranges.length; ri++) {
      var r = ranges[ri];
      if (r.start >= map.length || r.end > map.length || r.end <= r.start) continue;
      var curNode = null, sOff = 0, eOff = 0;
      for (var k = r.start; k < r.end; k++) {
        var entry = map[k];
        if (entry.node !== curNode) {
          if (curNode) slices.push({ node: curNode, start: sOff, end: eOff, active: r.active, mi: r.mi });
          curNode = entry.node; sOff = entry.start; eOff = entry.end;
        } else {
          eOff = entry.end;
        }
      }
      if (curNode) slices.push({ node: curNode, start: sOff, end: eOff, active: r.active, mi: r.mi });
    }
    var firstActive = null;
    for (var si = slices.length - 1; si >= 0; si--) {
      var sl = slices[si], tNode = sl.node;
      if (sl.end < tNode.nodeValue.length) tNode.splitText(sl.end);
      var mid = sl.start > 0 ? tNode.splitText(sl.start) : tNode;
      var mark = document.createElement('mark');
      mark.className = sl.active ? 'hit cur' : 'hit';
      mark.dataset.mi = String(sl.mi);
      mid.parentNode.insertBefore(mark, mid);
      mark.appendChild(mid);
      if (sl.active) firstActive = mark;
    }
    if (slices.length) markedEls.push(el);
    return firstActive;
  }

  function renderMatch(scroll) {
    if (!matches.length) {
      clearMarks();
      cntEl.textContent = input.value.trim() ? '٠' : '';
      prevBtn.disabled = nextBtn.disabled = true;
      return;
    }
    prevBtn.disabled = nextBtn.disabled = matches.length < 2;
    cntEl.textContent = arN(curMatch + 1) + ' / ' + arN(matches.length);

    var targetEl = null;
    if (matches.length <= MAX_ALL_MARKS && markedEls.length) {
      var prev = art.querySelectorAll('mark.hit.cur');
      for (var i = 0; i < prev.length; i++) prev[i].classList.remove('cur');
      var curMarks = art.querySelectorAll('mark.hit[data-mi="' + curMatch + '"]');
      for (var j = 0; j < curMarks.length; j++) curMarks[j].classList.add('cur');
      targetEl = curMarks[0] || blocks[matches[curMatch].bi].el;
    } else {
      clearMarks();
      if (matches.length <= MAX_ALL_MARKS) {
        var byBlock = {};
        for (var k = 0; k < matches.length; k++) {
          var m = matches[k];
          (byBlock[m.bi] = byBlock[m.bi] || []).push({ start: m.start, end: m.end, active: k === curMatch, mi: k });
        }
        for (var bi in byBlock) {
          var hit = highlightBlock(blocks[bi].el, byBlock[bi]);
          if (hit) targetEl = hit;
        }
      } else {
        var am = matches[curMatch];
        var same = [];
        for (var k2 = 0; k2 < matches.length; k2++) {
          if (matches[k2].bi === am.bi) same.push({ start: matches[k2].start, end: matches[k2].end, active: k2 === curMatch, mi: k2 });
        }
        targetEl = highlightBlock(blocks[am.bi].el, same) || blocks[am.bi].el;
      }
    }
    if (scroll && targetEl) {
      var pad = Math.max(bar ? bar.offsetHeight + 18 : 64, innerHeight * 0.25);
      settleToEl(targetEl, pad);
    }
  }

  function runSearch(scroll) {
    buildIndex();
    clearMarks();
    matches = [];
    curMatch = -1;
    var q = normStr(input.value).trim();
    if (!q) { renderMatch(false); return; }
    var qLen = q.length;
    for (var bi = 0; bi < blocks.length; bi++) {
      var txt = blocks[bi].norm, pos = 0, at;
      while ((at = txt.indexOf(q, pos)) !== -1) {
        matches.push({ bi: bi, start: at, end: at + qLen });
        pos = at + qLen;
      }
    }
    if (matches.length) {
      // Pick the first match at or below the current viewport top
      curMatch = 0;
      for (var i = 0; i < matches.length; i++) {
        if (blocks[matches[i].bi].el.getBoundingClientRect().bottom > 60) { curMatch = i; break; }
      }
    }
    renderMatch(scroll);
  }

  function step(dir) {
    if (!matches.length) return;
    curMatch = (curMatch + dir + matches.length) % matches.length;
    renderMatch(true);
  }

  function buildBar() {
    if (bar) return;
    bar = document.createElement('div');
    bar.id = 'findbar'; bar.hidden = true; bar.setAttribute('role', 'search');
    var _fl2 = (window.KM_I18N && window.KM_I18N.t && window.KM_I18N.t('find_book') !== 'find_book') ? window.KM_I18N.t('find_book') : 'بحث في الكتاب';
    var _cl2 = (window.KM_I18N && window.KM_I18N.t && window.KM_I18N.t('close_label') !== 'close_label') ? window.KM_I18N.t('close_label') : 'إغلاق';
    bar.innerHTML =
      '<input type="search" dir="auto" placeholder="' + _fl2 + '" aria-label="' + _fl2 + '" autocomplete="off">' +
      '<span class="cnt" aria-live="polite"></span>' +
      '<button type="button" class="nav prev" aria-label="▲" title="Shift+Enter" disabled>▲</button>' +
      '<button type="button" class="nav next" aria-label="▼" title="Enter" disabled>▼</button>' +
      '<button type="button" class="x" aria-label="' + _cl2 + '" title="' + _cl2 + ' (Esc)">×</button>';
    document.body.appendChild(bar);
    input = bar.querySelector('input');
    cntEl = bar.querySelector('.cnt');
    prevBtn = bar.querySelector('.prev');
    nextBtn = bar.querySelector('.next');
    prevBtn.onclick = function () { step(-1); };
    nextBtn.onclick = function () { step(1); };
    bar.querySelector('.x').onclick = function () { closeFind(true); };
    input.addEventListener('input', function () {
      clearTimeout(debounce);
      if (!input.value.trim()) { runSearch(false); return; }
      debounce = setTimeout(function () { runSearch(true); }, 120);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(debounce);
        if (!matches.length && input.value.trim()) runSearch(true);
        else step(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeFind(true);
      }
    });
  }

  function openFind(fromEl) {
    buildBar();
    document.dispatchEvent(new CustomEvent('km:pop', { detail: 'find' }));
    opener = fromEl || document.activeElement;
    bar.hidden = false;
    input.focus();
    input.select();
    if (input.value.trim() && !matches.length) runSearch(false);
  }
  function closeFind(focusOpener) {
    if (!bar || bar.hidden) return;
    clearTimeout(debounce);
    clearMarks();
    matches = []; curMatch = -1;
    bar.hidden = true;
    if (focusOpener && opener && typeof opener.focus === 'function') opener.focus();
  }

  document.addEventListener('km:pop', function (e) { if (e.detail !== 'find' && bar && !bar.hidden) closeFind(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && bar && !bar.hidden) { closeFind(true); return; }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var t = document.activeElement, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
      e.preventDefault();
      openFind(t);
    }
  });

  // ---- Short passage deep links (#p12 or #p12-16) ----
  var pinTarget = null, pinMoved = false, pinJumping = false, pinTimer = null;
  function clearPin() {
    var prev = art.querySelectorAll('.hl');
    for (var i = 0; i < prev.length; i++) prev[i].classList.remove('hl');
    pinTarget = null;
  }
  function scrollToPin() {
    if (!pinTarget || pinMoved) return;
    var pad = Math.min(72, Math.round(innerHeight * 0.12));
    pinJumping = true;
    clearTimeout(pinTimer);
    settleToEl(pinTarget, pad, function () {
      pinTimer = setTimeout(function () { pinJumping = false; }, 140);
    });
  }
  function applyPin() {
    clearPin();
    var m = location.hash.match(/^#p(\d+)(?:-(\d+))?$/i);
    if (!m) return;
    var ps = art.querySelectorAll(':scope > p, :scope > h2, :scope > h3');
    var a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
    if (a > b) { var tmp = a; a = b; b = tmp; }
    if (a < 1 || a > ps.length) return;
    b = Math.min(b, ps.length);
    for (var i = a - 1; i < b; i++) ps[i].classList.add('hl');
    pinTarget = ps[a - 1];
    pinMoved = false;
    scrollToPin();
  }
  window.addEventListener('scroll', function () { if (pinTarget && !pinJumping) pinMoved = true; }, { passive: true });
  window.addEventListener('hashchange', applyPin);
  if (location.hash) {
    applyPin();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scrollToPin);
    window.addEventListener('load', scrollToPin);
  }

  // ---- Manual Bookmark ("marque-page") ----
  if (window.KM && KM.getBookmark) (function () {
    var slug = location.pathname.replace(/^\/|\/$/g, '');
    if (!slug) return;
    var BM_OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/></svg>';
    var BM_FILL = '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/></svg>';
    var PICK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V6a2 2 0 1 1 4 0v5"/><path d="M13 10a2 2 0 1 1 4 0v2"/><path d="M17 11a2 2 0 1 1 4 0v4a6 6 0 0 1-6 6h-3a6 6 0 0 1-5-2.7L4.4 15a1.8 1.8 0 0 1 2.5-2.5L9 14"/></svg>';
    var GO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>';
    var TRASH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>';

    function t(k, fb) { return (window.KM_I18N && window.KM_I18N.t(k)) || fb || k; }
    function getParas() { return art.querySelectorAll(':scope > p, :scope > h2, :scope > h3'); }
    function cleanText(el) {
      var c = el.cloneNode(true);
      [].forEach.call(c.querySelectorAll('sup, button, .fn'), function (x) { x.remove(); });
      return c.textContent.replace(/\s+/g, ' ').trim();
    }
    function snippet(el, max) {
      var s = cleanText(el);
      return s.length > max ? s.slice(0, max - 1).trim() + '…' : s;
    }
    function headingAbove(ps, idx) {
      for (var i = idx; i >= 0; i--) {
        if (ps[i].tagName === 'H2' && !ps[i].classList.contains('basmala')) {
          var s = cleanText(ps[i]);
          if (s) return s;
        }
      }
      return '';
    }
    function readBm() {
      var raw = KM.getBookmark(slug);
      if (!raw || !raw.b) return null;
      var m = raw.b.match(/^(\d+):([\d.]+)$/);
      if (!m) return null;
      var ps = getParas();
      if (!ps.length) return null;
      var idx = Math.min(parseInt(m[1], 10), ps.length - 1);
      return { idx: idx, f: parseFloat(m[2]) || 0, bp: raw.bp, bt: raw.bt, el: ps[idx], total: ps.length };
    }
    function currentParaIdx() {
      var ps = getParas();
      if (!ps.length) return { idx: 0, f: 0 };
      var lo = 0, hi = ps.length - 1;
      while (lo < hi) {
        var mid = (lo + hi) >> 1;
        if (ps[mid].getBoundingClientRect().bottom > 16) hi = mid; else lo = mid + 1;
      }
      var r = ps[lo].getBoundingClientRect();
      var f = r.height ? Math.max(0, Math.min(1, -r.top / r.height)) : 0;
      return { idx: lo, f: f };
    }
    function progressOfPara(el, idx, total) {
      var ar = art.getBoundingClientRect(), er = el.getBoundingClientRect();
      var h = ar.height - innerHeight;
      if (h > 0) return Math.max(0, Math.min(1, (er.top - ar.top) / h));
      return total > 1 ? idx / (total - 1) : 1;
    }

    // Toast feedback
    var toastEl = null, toastTimer = null;
    function showToast(msg) {
      if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.id = 'bm-toast';
        toastEl.setAttribute('role', 'status');
        toastEl.setAttribute('aria-live', 'polite');
        document.body.appendChild(toastEl);
      }
      toastEl.textContent = msg;
      toastEl.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 2200);
    }

    // Top .read-tools button
    var topBtn = null;
    var toolsEl = document.querySelector('.read-tools');
    if (toolsEl) {
      topBtn = document.createElement('button');
      topBtn.type = 'button';
      topBtn.id = 'bm-top-btn';
      topBtn.className = 'tool-btn bm-trigger';
      topBtn.setAttribute('aria-pressed', 'false');
      topBtn.setAttribute('aria-expanded', 'false');
      topBtn.onclick = function (e) {
        e.stopPropagation();
        togglePop(topBtn);
      };
      toolsEl.appendChild(topBtn);
    }

    // Floating #bmbtn in #fab (before #totop)
    var bmFab = document.createElement('button');
    bmFab.id = 'bmbtn';
    bmFab.type = 'button';
    bmFab.setAttribute('aria-expanded', 'false');
    bmFab.onclick = function (e) {
      e.stopPropagation();
      togglePop(bmFab);
    };
    var fabEl = KM.fab();
    var tt = document.getElementById('totop');
    if (tt && tt.parentNode === fabEl) fabEl.insertBefore(bmFab, tt); else fabEl.appendChild(bmFab);

    // Popover (#bm-pop) + backdrop
    var popBack = document.createElement('div');
    popBack.id = 'bm-back';
    popBack.hidden = true;
    var pop = document.createElement('div');
    pop.id = 'bm-pop';
    pop.hidden = true;
    pop.setAttribute('role', 'dialog');
    document.body.appendChild(popBack);
    document.body.appendChild(pop);

    // Top banner strip below .actions (shown only when a bookmark exists)
    var strip = document.createElement('div');
    strip.className = 'bm-strip';
    strip.hidden = true;
    var actionsEl = document.querySelector('.actions');
    if (actionsEl && actionsEl.parentNode) {
      actionsEl.parentNode.insertBefore(strip, actionsEl.nextSibling);
    }

    // Paragraph marker element
    var markerEl = null, markedPara = null;
    function clearMarkerDom() {
      if (markerEl && markerEl.parentNode) markerEl.parentNode.removeChild(markerEl);
      markerEl = null;
      if (markedPara) { markedPara.classList.remove('bm-mark', 'bm-pulse'); markedPara = null; }
    }

    function syncFabVis() {
      var has = !!readBm();
      var v = has || !pop.hidden || scrollY > innerHeight * 0.45 || art.getBoundingClientRect().top < innerHeight * 0.35;
      bmFab.classList.toggle('on', v);
    }

    function syncUI() {
      var bm = readBm();
      var has = !!bm;
      var lbl = has ? t('bm_title', 'الْفَاصِلُ (مَوْضِعُ التَّوَقُّفِ)') : t('bm_set_here', 'ضَعِ الْفَاصِلَ هُنَا');
      bmFab.innerHTML = has ? BM_FILL : BM_OUT;
      bmFab.classList.toggle('has-bm', has);
      bmFab.title = lbl;
      bmFab.setAttribute('aria-label', lbl);
      if (topBtn) {
        topBtn.innerHTML = has ? BM_FILL : BM_OUT;
        topBtn.setAttribute('aria-pressed', String(has));
        topBtn.title = lbl;
        topBtn.setAttribute('aria-label', lbl);
      }

      clearMarkerDom();
      if (has && bm.el && bm.el.parentNode) {
        markedPara = bm.el;
        markedPara.classList.add('bm-mark');
        markerEl = document.createElement('div');
        markerEl.className = 'bm-marker';
        markerEl.innerHTML =
          '<button type="button" class="bm-pill">' + BM_FILL + '<span></span></button>' +
          '<button type="button" class="bm-del" aria-label="' + t('bm_remove', 'إِزَالَةُ الْفَاصِلِ') + '" title="' + t('bm_remove', 'إِزَالَةُ الْفَاصِلِ') + '">×</button>';
        markerEl.querySelector('.bm-pill span').textContent = t('bm_tag', 'فَاصِلُ التَّوَقُّفِ');
        markerEl.querySelector('.bm-pill').onclick = function (e) {
          e.stopPropagation();
          openPop(markerEl.querySelector('.bm-pill'));
        };
        markerEl.querySelector('.bm-del').onclick = function (e) {
          e.stopPropagation();
          removeBm();
        };
        bm.el.parentNode.insertBefore(markerEl, bm.el);

        // Update top bookmark strip
        var ps = getParas();
        var hd = headingAbove(ps, bm.idx);
        var sn = snippet(bm.el, 74);
        var pctVal = bm.bp != null ? Math.max(1, Math.round(bm.bp * 100)) : Math.max(1, Math.round(progressOfPara(bm.el, bm.idx, bm.total) * 100));
        strip.hidden = false;
        strip.innerHTML =
          '<button type="button" class="bm-strip-go">' +
            BM_FILL +
            '<span class="bm-strip-txt"><strong></strong> <em class="bm-strip-sn"></em></span>' +
            '<span class="bm-strip-pct">' + arN(pctVal) + '٪</span>' +
            '<span class="bm-strip-cta"></span>' +
          '</button>' +
          '<button type="button" class="bm-strip-x" aria-label="' + t('bm_remove', 'إِزَالَةُ الْفَاصِلِ') + '" title="' + t('bm_remove', 'إِزَالَةُ الْفَاصِلِ') + '">×</button>';
        strip.querySelector('.bm-strip-txt strong').textContent = t('bm_tag', 'فَاصِلُ التَّوَقُّفِ') + (hd ? ' · ' + hd : '');
        strip.querySelector('.bm-strip-sn').textContent = sn ? '«' + sn + '»' : '';
        strip.querySelector('.bm-strip-cta').textContent = t('bm_go_short', 'الذَّهَابُ');
        strip.querySelector('.bm-strip-go').onclick = function () { goToBm(true); };
        strip.querySelector('.bm-strip-x').onclick = function () { removeBm(); };
      } else {
        strip.hidden = true;
        strip.textContent = '';
      }

      if (!pop.hidden) drawPop();
      syncFabVis();
    }

    function setBookmarkPara(idx, frac) {
      var ps = getParas();
      if (!ps.length) return;
      idx = Math.max(0, Math.min(ps.length - 1, idx));
      var f = Number.isFinite(frac) ? Math.max(0, Math.min(1, frac)) : 0;
      var bp = +progressOfPara(ps[idx], idx, ps.length).toFixed(3);
      KM.setBookmark(slug, idx + ':' + f.toFixed(3), bp);
      syncUI();
      if (markedPara) {
        markedPara.classList.remove('bm-pulse');
        void markedPara.offsetWidth;
        markedPara.classList.add('bm-pulse');
      }
      showToast(t('bm_saved_toast', 'وُضِعَ الْفَاصِلُ هُنَا ✓'));
    }

    function removeBm() {
      KM.clearBookmark(slug);
      closePop(false);
      syncUI();
      showToast(t('bm_removed_toast', 'أُزِيلَ الْفَاصِلُ'));
    }

    function goToBm(smooth) {
      var bm = readBm();
      if (!bm || !bm.el) return;
      closePop(false);
      document.dispatchEvent(new CustomEvent('km:jump'));
      var target = markerEl || bm.el;
      var r = target.getBoundingClientRect();
      var pad = Math.min(92, Math.round(innerHeight * 0.14));
      if (smooth && Math.abs(r.top) <= innerHeight * 1.5) {
        window.scrollTo({ top: Math.max(0, window.scrollY + r.top - pad), behavior: 'smooth' });
      } else {
        settleToEl(target, pad);
      }
      bm.el.classList.remove('bm-pulse');
      void bm.el.offsetWidth;
      bm.el.classList.add('bm-pulse');
    }

    function isAtBm(bm) {
      if (!bm || !bm.el) return false;
      var r = bm.el.getBoundingClientRect();
      return r.top >= -40 && r.top <= innerHeight * 0.65;
    }

    function drawPop() {
      var bm = readBm();
      var inText = art.getBoundingClientRect().top < innerHeight * 0.35;
      pop.textContent = '';

      var hdr = document.createElement('div');
      hdr.className = 'bm-pop-hdr';
      hdr.innerHTML = BM_FILL + '<span></span>';
      hdr.querySelector('span').textContent = t('bm_title', 'الْفَاصِلُ (مَوْضِعُ التَّوَقُّفِ)');
      pop.appendChild(hdr);

      if (bm) {
        var ps = getParas();
        var hd = headingAbove(ps, bm.idx);
        var sn = snippet(bm.el, 96);
        var pctVal = bm.bp != null ? Math.max(1, Math.round(bm.bp * 100)) : Math.max(1, Math.round(progressOfPara(bm.el, bm.idx, bm.total) * 100));
        var card = document.createElement('div');
        card.className = 'bm-pop-card';
        var meta = document.createElement('div');
        meta.className = 'bm-pop-meta';
        meta.textContent = (hd ? hd + ' · ' : '') + arN(pctVal) + '٪';
        var snEl = document.createElement('p');
        snEl.className = 'bm-pop-sn';
        snEl.textContent = sn ? '«' + sn + '»' : '';
        card.appendChild(meta);
        if (sn) card.appendChild(snEl);
        pop.appendChild(card);

        var acts = document.createElement('div');
        acts.className = 'bm-pop-acts';

        if (!isAtBm(bm)) {
          var bGo = document.createElement('button');
          bGo.type = 'button';
          bGo.className = 'bm-act primary';
          bGo.innerHTML = GO_SVG + '<span></span>';
          bGo.querySelector('span').textContent = t('bm_go', 'الذَّهَابُ إِلَى الْفَاصِلِ');
          bGo.onclick = function () { goToBm(true); };
          acts.appendChild(bGo);

          if (inText) {
            var bMove = document.createElement('button');
            bMove.type = 'button';
            bMove.className = 'bm-act';
            bMove.innerHTML = BM_FILL + '<span></span>';
            bMove.querySelector('span').textContent = t('bm_move_here', 'انْقُلِ الْفَاصِلَ إِلَى هُنَا');
            bMove.onclick = function () {
              var cur = currentParaIdx();
              closePop(false);
              setBookmarkPara(cur.idx, 0);
            };
            acts.appendChild(bMove);
          }
        } else {
          var hereNote = document.createElement('div');
          hereNote.className = 'bm-here-note';
          hereNote.textContent = '✓ ' + t('bm_at_mark', 'أَنْتَ عِنْدَ الْفَاصِلِ');
          acts.appendChild(hereNote);
        }

        var bPick2 = document.createElement('button');
        bPick2.type = 'button';
        bPick2.className = 'bm-act';
        bPick2.innerHTML = PICK_SVG + '<span></span>';
        bPick2.querySelector('span').textContent = t('bm_pick_other', 'اخْتَرْ فَقْرَةً أُخْرَى');
        bPick2.onclick = function () { closePop(false); enterPickMode(); };
        acts.appendChild(bPick2);

        var bRem = document.createElement('button');
        bRem.type = 'button';
        bRem.className = 'bm-act danger';
        bRem.innerHTML = TRASH_SVG + '<span></span>';
        bRem.querySelector('span').textContent = t('bm_remove', 'إِزَالَةُ الْفَاصِلِ');
        bRem.onclick = removeBm;
        acts.appendChild(bRem);

        pop.appendChild(acts);
      } else {
        var acts0 = document.createElement('div');
        acts0.className = 'bm-pop-acts';

        if (inText) {
          var bHere = document.createElement('button');
          bHere.type = 'button';
          bHere.className = 'bm-act primary';
          bHere.innerHTML = BM_FILL + '<span></span>';
          bHere.querySelector('span').textContent = t('bm_set_here', 'ضَعِ الْفَاصِلَ هُنَا');
          bHere.onclick = function () {
            var cur = currentParaIdx();
            closePop(false);
            setBookmarkPara(cur.idx, 0);
          };
          acts0.appendChild(bHere);
        }

        var bPick = document.createElement('button');
        bPick.type = 'button';
        bPick.className = 'bm-act' + (inText ? '' : ' primary');
        bPick.innerHTML = PICK_SVG + '<span></span>';
        bPick.querySelector('span').textContent = t('bm_pick', 'اخْتَرْ فَقْرَةً مُحَدَّدَةً');
        bPick.onclick = function () { closePop(false); enterPickMode(); };
        acts0.appendChild(bPick);

        pop.appendChild(acts0);
      }
    }

    var popOpener = null;
    function openPop(from) {
      exitPickMode();
      document.dispatchEvent(new CustomEvent('km:pop', { detail: 'bm' }));
      popOpener = from || bmFab;
      drawPop();
      pop.hidden = false;
      popBack.hidden = false;
      bmFab.setAttribute('aria-expanded', 'true');
      if (topBtn) topBtn.setAttribute('aria-expanded', 'true');
      syncFabVis();
      var firstBtn = pop.querySelector('button');
      if (firstBtn) firstBtn.focus({ preventScroll: true });
    }
    function closePop(focusBack) {
      if (pop.hidden) return;
      pop.hidden = true;
      popBack.hidden = true;
      bmFab.setAttribute('aria-expanded', 'false');
      if (topBtn) topBtn.setAttribute('aria-expanded', 'false');
      syncFabVis();
      if (focusBack && popOpener && typeof popOpener.focus === 'function') popOpener.focus();
    }
    function togglePop(from) {
      if (pop.hidden) openPop(from); else closePop(false);
    }

    // Pick-a-paragraph mode
    var picking = false, pickBar = null;
    function findDirectPara(target) {
      if (!target || !art.contains(target)) return -1;
      var el = target.nodeType === 1 ? target : target.parentElement;
      if (!el || el.closest('.bm-marker')) return -1;
      var block = el.closest('article.text > p, article.text > h2, article.text > h3');
      if (!block) {
        // Walk up to direct child of article.text, then find nearest sibling p/h2/h3
        var cur = el;
        while (cur && cur.parentElement !== art) cur = cur.parentElement;
        var prev = cur, next = cur;
        while (prev && !prev.matches('p, h2, h3')) prev = prev.previousElementSibling;
        while (next && !next.matches('p, h2, h3')) next = next.nextElementSibling;
        block = prev || next;
      }
      if (!block) return -1;
      var ps = getParas();
      for (var i = 0; i < ps.length; i++) if (ps[i] === block) return i;
      return -1;
    }
    function onPickClick(e) {
      if (!picking) return;
      if (pickBar && pickBar.contains(e.target)) return;
      if (!art.contains(e.target)) return;
      var idx = findDirectPara(e.target);
      if (idx < 0) return;
      e.preventDefault();
      e.stopPropagation();
      exitPickMode();
      setBookmarkPara(idx, 0);
    }
    function enterPickMode() {
      if (picking) return;
      picking = true;
      art.classList.add('bm-picking');
      if (!pickBar) {
        pickBar = document.createElement('div');
        pickBar.id = 'bm-pick-bar';
        pickBar.setAttribute('role', 'status');
        document.body.appendChild(pickBar);
      }
      pickBar.innerHTML = BM_FILL + '<span class="bm-pick-msg"></span><button type="button" class="bm-pick-x"></button>';
      pickBar.querySelector('.bm-pick-msg').textContent = t('bm_pick_hint', 'انْقُرْ عَلَى الْفَقْرَةِ الَّتِي تَوَقَّفْتَ عِنْدَهَا');
      pickBar.querySelector('.bm-pick-x').textContent = t('bm_cancel', 'إِلْغَاءٌ');
      pickBar.querySelector('.bm-pick-x').onclick = exitPickMode;
      pickBar.hidden = false;
      art.addEventListener('click', onPickClick, true);
    }
    function exitPickMode() {
      if (!picking) return;
      picking = false;
      art.classList.remove('bm-picking');
      if (pickBar) pickBar.hidden = true;
      art.removeEventListener('click', onPickClick, true);
    }

    // #bm hash navigation
    var bmHashActive = false, bmHashMoved = false, bmHashJumping = false, bmHashTimer = null;
    function jumpToBmHash() {
      if (!bmHashActive || bmHashMoved) return;
      var bm = readBm();
      if (!bm || !bm.el) return;
      var target = markerEl || bm.el;
      var pad = Math.min(92, Math.round(innerHeight * 0.14));
      bmHashJumping = true;
      clearTimeout(bmHashTimer);
      bm.el.classList.add('bm-pulse');
      settleToEl(target, pad, function () {
        bmHashTimer = setTimeout(function () { bmHashJumping = false; }, 160);
      });
    }
    function checkBmHash() {
      if (location.hash.toLowerCase() === '#bm') {
        bmHashActive = true;
        bmHashMoved = false;
        jumpToBmHash();
      } else {
        bmHashActive = false;
      }
    }

    popBack.onclick = function () { closePop(true); };
    document.addEventListener('km:pop', function (e) { if (e.detail !== 'bm') closePop(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!pop.hidden) closePop(true);
        if (picking) exitPickMode();
      }
    });
    window.addEventListener('scroll', function () {
      if (bmHashActive && !bmHashJumping) bmHashMoved = true;
      syncFabVis();
    }, { passive: true });
    document.addEventListener('km:reading', function () { syncUI(); if (bmHashActive) jumpToBmHash(); });
    document.addEventListener('km:bookmark', syncUI);
    document.addEventListener('km:lang', syncUI);
    window.addEventListener('hashchange', checkBmHash);

    window.KM_BOOKMARK = {
      setPara: function (idx) { setBookmarkPara(idx, 0); },
      go: function () { goToBm(true); },
      open: function () { openPop(bmFab); }
    };

    syncUI();
    if (location.hash.toLowerCase() === '#bm') {
      checkBmHash();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(jumpToBmHash);
      window.addEventListener('load', jumpToBmHash);
    }
  })();
})();
