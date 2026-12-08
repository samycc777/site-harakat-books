// Reading place: on each book page, the paragraph at the top of the screen is remembered (account.js:
// localStorage "reading", and the reader's account when signed in) while reading; opening the book
// again scrolls back to it. Saved as paragraph number + how far into it, so it still fits after a font
// or screen-size change, plus how far through the book (p, 0..1) for the bars on the book lists, and
// d = 1 once the end was reached. A thin bar at the top of the screen shows how far the reader is.
// A link with #… (a heading) is left alone; back at the title forgets the place (but not "finished").
(function () {
  var art = document.querySelector('article.text');
  if (!art || !window.KM) return;
  var slug = location.pathname.replace(/^\/|\/$/g, '');
  var paras = art.querySelectorAll(':scope > p, :scope > h2, :scope > h3');
  if (paras.length < 2) return;

  var line = document.createElement('div');
  line.id = 'readbar';
  line.setAttribute('aria-hidden', 'true');
  line.innerHTML = '<i></i>';
  document.body.appendChild(line);

  function top() {  // first paragraph whose bottom is below the screen's top
    var lo = 0, hi = paras.length - 1;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (paras[mid].getBoundingClientRect().bottom > 1) hi = mid; else lo = mid + 1;
    }
    return lo;
  }
  function far() {  // 0 at the start of the text, 1 when its end is on screen
    var r = art.getBoundingClientRect();
    var h = r.height - innerHeight;
    return h <= 0 ? 1 : Math.max(0, Math.min(1, -r.top / h));
  }
  function drawBar() {
    var r = art.getBoundingClientRect();
    line.firstChild.style.width = (r.top > 0 ? 0 : far() * 100) + '%';
  }

  function store() {
    var old = KM.get(slug) || {};
    var p = far(), done = old.d || p >= 0.99 ? 1 : 0;
    if (art.getBoundingClientRect().top > 0) {  // back at the title
      if (old.s || old.p) KM.put(slug, { s: '', p: 0, d: done, t: 0 });
      return;
    }
    var i = top(), r = paras[i].getBoundingClientRect();
    var f = r.height ? Math.max(0, Math.min(1, -r.top / r.height)) : 0;
    KM.put(slug, { s: i + ':' + f.toFixed(3), p: +p.toFixed(3), d: done, t: 0 });
  }
  var timer;
  function save() { clearTimeout(timer); timer = setTimeout(store, 300); }

  function instantScroll(y) {
    var root = document.documentElement, prev = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    window.scrollTo({ top: Math.max(0, y), left: 0, behavior: 'instant' });
    root.style.scrollBehavior = prev;
  }

  var moved = false, userActed = false, goingBack = false;
  var backTimer = null, rafId = 0;
  var loaded = document.readyState === 'complete';
  var fontsReady = !(document.fonts && document.fonts.ready) || document.fonts.status === 'loaded';
  var settled = loaded && fontsReady;

  function cancelRestore() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    clearTimeout(backTimer);
    goingBack = false;
  }
  function checkSettled() {
    if (loaded && fontsReady && !rafId && !goingBack) settled = true;
  }
  function markUserMove() {
    if (moved) return;
    userActed = true;
    moved = true;
    cancelRestore();
  }

  function restore() {
    if (moved) { checkSettled(); return; }
    if (location.hash) { settled = true; return; }
    var e = KM.get(slug);
    var src = e && (e.s || e.b);
    var m = src && src.match(/^(\d+):([\d.]+)$/);
    if (!m) { settled = true; return; }
    var p = paras[Math.min(+m[1], paras.length - 1)], frac = +m[2];
    cancelRestore();
    goingBack = true;

    var r0 = p.getBoundingClientRect();
    instantScroll(window.scrollY + r0.top + r0.height * frac);
    var tries = 0, stable = 0;
    function settle() {
      rafId = 0;
      if (moved) { cancelRestore(); return; }
      var r = p.getBoundingClientRect();
      var diff = r.top + r.height * frac;
      if (Math.abs(diff) <= 1.5) {
        stable++;
      } else {
        var before = window.scrollY;
        instantScroll(before + diff);
        stable = Math.abs(window.scrollY - before) < 1 ? stable + 1 : 0;
      }
      if (++tries < 8 && stable < 2) {
        rafId = requestAnimationFrame(settle);
      } else {
        drawBar();
        backTimer = setTimeout(function () {
          goingBack = false;
          drawBar();
          checkSettled();
        }, 120);
      }
    }
    rafId = requestAnimationFrame(settle);
  }

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  restore();
  // Fonts arriving late change the layout: go back again unless the reader has already scrolled.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { fontsReady = true; restore(); });
  }
  if (!loaded) {
    window.addEventListener('load', function () { loaded = true; restore(); });
    setTimeout(function () { if (!settled && !goingBack && !rafId) settled = true; }, 3000);
  }
  // the place from the account (another device) arrived after the page opened
  document.addEventListener('km:reading', restore);
  document.addEventListener('km:jump', markUserMove);
  window.addEventListener('hashchange', markUserMove);
  window.addEventListener('wheel', markUserMove, { passive: true });
  window.addEventListener('touchmove', markUserMove, { passive: true });
  window.addEventListener('keydown', function (ev) {
    var t = ev.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'PageDown' || ev.key === 'PageUp' || ev.key === 'Home' || ev.key === 'End' || ev.key === ' ') {
      markUserMove();
    }
  });
  window.addEventListener('scroll', function () {
    drawBar();
    if (goingBack) return;
    if (!settled && !userActed) return;
    moved = true;
    save();
  }, { passive: true });
  window.addEventListener('pagehide', function () { if (moved) { clearTimeout(timer); store(); KM.flush(true); } });
  drawBar();
})();
