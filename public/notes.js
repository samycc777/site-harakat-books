// Footnotes as pop-ups: each «(n)» or «(٭)» in the text becomes a small button; tapping it opens
// that page's note in a box under the marker (close with ×, a tap outside, or Esc).
// Works on the .fn blocks sync.py writes after each page's text; notes it can't pair stay as they are.
// Runs immediately when loaded with defer (before progress.js) so removed .fn blocks never shift restored scroll.
(function () {
  var NUM = /\(([٠-٩0-9]+|[٭*]+)\)/g, LEAD = /^\s*\(([٠-٩0-9]+|[٭*]+)\)\s*/;
  var SOLO = /^\s*\([٠-٩0-9]+\)\s*$/;
  var SURAH_RANGE = /\([^()]{2,45}:\s*[^()0-9٠-٩]{0,18}([٠-٩0-9]+)\s*[-–—]\s*([٠-٩0-9]+)\s*\)/g;
  var HADITH_SUB = /(?:^|\s)[٠-٩0-9]+(?:\/[٠-٩0-9]+)?\s*[-–—]\s*$/;
  var SUSP_PRE = /(?:^|[\s«"(\[،؛:.ـ-])(?:البخاري|مسلم|أحمد|الترمذي|النسائي|أبو داود|ابن ماجه|الدارمي|مالك|الحاكم|الطبراني|الفصل|المسألة|الفقرة|الباب|الجزء|رقم|آية|سورة|صفحة|ص|المثال|ج)\s+$/;
  var DIAC = /[\u064B-\u065F\u0670\u0640]/g;
  var pop, cur, carry = null;  // carry = last note of the previous page (a note can run onto the next page)

  function toInt(s) {
    if (!/^[٠-٩0-9]+$/.test(s)) return NaN;
    return parseInt(s.replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x0660; }), 10);
  }

  function findVerseAyahs(txt) {
    var skip = {}, sm;
    SURAH_RANGE.lastIndex = 0;
    while ((sm = SURAH_RANGE.exec(txt))) {
      var a = toInt(sm[1]), b = toInt(sm[2]);
      if (isNaN(a) || isNaN(b) || a > b || b - a > 50) continue;
      var winStart = Math.max(0, sm.index - 1200), win = txt.slice(winStart, sm.index);
      var cands = [], nm;
      NUM.lastIndex = 0;
      while ((nm = NUM.exec(win))) {
        var v = toInt(nm[1]);
        if (!isNaN(v) && v >= a && v <= b) cands.push({ pos: winStart + nm.index, v: v });
      }
      if (!cands.length) continue;
      var chain = [cands[cands.length - 1]];
      for (var ci = cands.length - 2; ci >= 0; ci--) {
        var prev = chain[chain.length - 1];
        if (cands[ci].v < prev.v && prev.pos - cands[ci].pos < 350) chain.push(cands[ci]);
        else if (cands[ci].v >= prev.v) break;
      }
      if (sm.index - chain[0].pos <= 30 && chain.length >= 2) {
        for (var k = 0; k < chain.length; k++) skip[chain[k].pos] = true;
      }
    }
    return skip;
  }

  function close(focusCur) {
    if (!pop || pop.hidden) return;
    var wasInside = pop.contains(document.activeElement);
    pop.hidden = true;
    var prev = cur;
    if (cur) cur.setAttribute('aria-expanded', 'false');
    cur = null;
    if ((focusCur || wasInside) && prev) prev.focus();
  }

  function open(btn) {
    if (cur === btn) { close(false); return; }
    close(false);
    document.dispatchEvent(new CustomEvent('km:pop', { detail: 'note' }));
    if (!pop) {
      pop = document.createElement('div');
      pop.className = 'note-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'الحاشية'); pop.hidden = true;
      pop.innerHTML = '<button type="button" class="x" aria-label="إغلاق" title="إغلاق">×</button><div class="body"></div>';
      pop.querySelector('.x').addEventListener('click', function () { close(true); });
      document.body.appendChild(pop);
    }
    pop.querySelector('.body').innerHTML = '<span class="n">(' + btn.textContent + ')</span> ' + btn._note.html;
    pop.hidden = false;
    cur = btn; btn.setAttribute('aria-expanded', 'true');
    place();
  }

  function place() {
    if (!cur || !pop || pop.hidden) return;
    var r = cur.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    var w = pop.offsetWidth, h = pop.offsetHeight, mid = r.left + r.width / 2;
    var left = Math.max(8, Math.min(mid - w / 2, vw - w - 8));
    var below = vh - r.bottom > h + 16 || r.top < h + 16;
    pop.classList.toggle('up', !below);
    pop.style.left = (left + window.scrollX) + 'px';
    pop.style.top = (below ? r.bottom + 10 : r.top - h - 10) + window.scrollY + 'px';
    pop.style.setProperty('--ax', Math.max(14, Math.min(mid - left, w - 14)) + 'px');
  }

  function scan(els, notes, order, capKey) {
    var active = {}, numKeys = [], symKeys = [];
    order.forEach(function (k) {
      if (notes[k] && !notes[k].used) {
        active[k] = notes[k];
        if (!isNaN(toInt(k))) numKeys.push(k); else symKeys.push(k);
      }
    });
    if (!numKeys.length && !symKeys.length) return;

    var cands = [];
    els.forEach(function (el) {
      if (el.tagName === 'H2' && SOLO.test(el.textContent)) return;  // standalone numbered heading like «(١)»
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), entries = [], parts = [], off = 0;
      while (w.nextNode()) {
        var tn = w.currentNode, v = tn.nodeValue;
        entries.push({ node: tn, val: v, off: off });
        parts.push(v);
        off += v.length;
      }
      var elText = parts.join('');
      var verseSkip = findVerseAyahs(elText);
      entries.forEach(function (en) {
        var pn = en.node.parentNode;
        if (pn && pn.closest && (pn.closest('.nref') || pn.closest('.quran'))) return;
        var s = en.val, m;
        NUM.lastIndex = 0;
        while ((m = NUM.exec(s))) {
          var k = m[1];
          if (!active[k]) continue;
          var gStart = en.off + m.index, gEnd = gStart + m[0].length;
          var pre = elText.slice(0, gStart), after = elText.slice(gEnd);
          if (pre.split('\ufd3f').length > pre.split('\ufd3e').length) continue;  // a verse number inside ﴿ ﴾
          if (verseSkip[gStart]) continue;  // an ayah number inside a round-paren verse quote
          if (HADITH_SUB.test(pre) && /^\s*\[/.test(after)) continue;  // hadith sub-number like «٤ - (٤) [ضعيف]»
          var susp = 0;
          if (HADITH_SUB.test(pre)) susp++;
          if (SUSP_PRE.test(pre.slice(-45).replace(DIAC, ''))) susp++;
          if (!/\S/.test(pre) && /\S/.test(after)) susp++;
          if (/\ufd3e\s*$/.test(pre) && /^\s*\([٠-٩0-9]+\)/.test(after)) susp++;
          if (/\[[^\[\]]{2,35}:\s*$/.test(pre) && /^\s*\]/.test(after)) susp++;
          cands.push({ node: en.node, start: m.index, end: m.index + m[0].length, key: k, susp: susp });
        }
      });
    });

    if (!cands.length) return;
    if (capKey) {
      var cleanSeen = 0;
      for (var ci = 0; ci < cands.length; ci++) {
        if (cands[ci].key === capKey && cands[ci].susp === 0) {
          if (++cleanSeen === 2) { cands = cands.slice(0, ci); break; }
        }
      }
    }

    var chosen = [], usedIdx = {}, matchedKeys = {};
    var mLen = numKeys.length, cLen = cands.length;
    if (mLen && cLen) {
      var NEG = -1e15;
      var dp = new Array(mLen + 1), ch = new Array(mLen + 1);
      for (var r = 0; r <= mLen; r++) {
        dp[r] = new Array(cLen + 1); ch[r] = new Array(cLen + 1);
        for (var c = 0; c <= cLen; c++) { dp[r][c] = r === 0 ? 0 : (c === 0 ? 0 : NEG); ch[r][c] = r > 0 && c === 0 ? 1 : 0; }
      }
      for (var r = 1; r <= mLen; r++) {
        var keyR = numKeys[r - 1];
        for (var c = 1; c <= cLen; c++) {
          var best = dp[r][c - 1], pick = 0;
          if (dp[r - 1][c] > best) { best = dp[r - 1][c]; pick = 1; }
          if (cands[c - 1].key === keyR) {
            var sc = dp[r - 1][c - 1] + 1000 - 100 * cands[c - 1].susp + (cLen - c) / (cLen + 1);
            if (sc > best) { best = sc; pick = 2; }
          }
          dp[r][c] = best; ch[r][c] = pick;
        }
      }
      var ri = mLen, cj = cLen;
      while (ri > 0 && cj > 0) {
        if (ch[ri][cj] === 2) {
          usedIdx[cj - 1] = true; matchedKeys[cands[cj - 1].key] = true;
          chosen.push(cands[cj - 1]); ri--; cj--;
        } else if (ch[ri][cj] === 1) ri--;
        else cj--;
      }
    }

    numKeys.concat(symKeys).forEach(function (k) {
      if (matchedKeys[k]) return;
      var bestIdx = -1;
      for (var ci = 0; ci < cands.length; ci++) {
        if (usedIdx[ci] || cands[ci].key !== k) continue;
        if (bestIdx === -1 || cands[ci].susp < cands[bestIdx].susp) bestIdx = ci;
      }
      if (bestIdx !== -1) { usedIdx[bestIdx] = true; matchedKeys[k] = true; chosen.push(cands[bestIdx]); }
    });

    if (!chosen.length) return;
    var byNode = new Map();
    chosen.forEach(function (hit) {
      var list = byNode.get(hit.node);
      if (!list) { list = []; byNode.set(hit.node, list); }
      list.push(hit);
      active[hit.key].used = true;
    });
    byNode.forEach(function (hits, t) {
      hits.sort(function (a, b) { return a.start - b.start; });
      var s = t.nodeValue, i = 0, frag = document.createDocumentFragment();
      hits.forEach(function (hit) {
        frag.appendChild(document.createTextNode(s.slice(i, hit.start)));
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'nref'; b.textContent = hit.key;
        b.setAttribute('aria-label', 'الحاشية ' + hit.key); b.setAttribute('aria-expanded', 'false');
        b._note = active[hit.key];
        frag.appendChild(b);
        i = hit.end;
      });
      frag.appendChild(document.createTextNode(s.slice(i)));
      if (t.parentNode) t.parentNode.replaceChild(frag, t);
    });
  }

  function pair(r) {
    var fn = r.fn, notes = {}, order = [], prev = carry, last = carry;
    [].forEach.call(fn.querySelectorAll('p'), function (p) {
      var m = p.textContent.match(LEAD);
      if (m && !notes[m[1]]) {
        order.push(m[1]);
        last = notes[m[1]] = { html: p.innerHTML.replace(LEAD, ''), ps: [p] };
      } else if (last) { last.html += '<br>' + p.innerHTML; last.ps.push(p); }
    });
    carry = last;
    scan(r.els, notes, order, r.nextFirstKey);
    if (r.prev && order.some(function (k) { return !notes[k].used; })) scan([r.prev], notes, order, null);
    order.forEach(function (k) { var n = notes[k];
      if (n.used) n.ps.forEach(function (p) { p.remove(); });
    });
    if (prev && prev.used) prev.ps.forEach(function (p) { p.remove(); });
    if (last && last.used) last.ps.forEach(function (p) { p.remove(); });
    if (!fn.querySelector('p')) fn.remove();
  }

  function init() {
    var text = document.querySelector('.text');
    if (!text) return;
    // Collect each .fn's page slice before any .fn is removed, so removing one never widens the next scan.
    // Adjacent .fn blocks (e.g. long endnotes split across chunks) share the preceding body slice.
    var ranges = [].map.call(text.querySelectorAll('.fn'), function (fn) {
      var els = [], e = fn.previousElementSibling;
      while (e && e.classList.contains('fn')) e = e.previousElementSibling;
      for (; e && !e.classList.contains('fn'); e = e.previousElementSibling) els.unshift(e);
      while (e && e.classList.contains('fn')) e = e.previousElementSibling;
      return { fn: fn, els: els, prev: e, nextFirstKey: null };
    });
    for (var ri = 0; ri + 1 < ranges.length; ri++) {
      var a = ranges[ri], b = ranges[ri + 1];
      if (a.els.length && a.els.length === b.els.length && a.els[0] === b.els[0]) {
        var ps = b.fn.querySelectorAll('p');
        for (var pi = 0; pi < ps.length; pi++) {
          var mm = ps[pi].textContent.match(LEAD);
          if (mm) { a.nextFirstKey = mm[1]; break; }
        }
      }
    }
    ranges.forEach(pair);
    text.addEventListener('click', function (e) {
      var b = e.target.closest('.nref');
      if (b) { e.stopPropagation(); open(b); }
    });
    document.addEventListener('click', function (e) {
      if (pop && !pop.hidden && !pop.contains(e.target)) {
        if (e.target && e.target.closest && e.target.closest('#sel-pop, #quote-modal, verbace-card')) return;
        close(false);
      }
    });
    document.addEventListener('km:pop', function (e) { if (e.detail !== 'note') close(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(true); });
    window.addEventListener('resize', place);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', place);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
