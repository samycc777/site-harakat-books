// Book pages: a round button (bottom corner) opens the list of the book's own headings (.text h2);
// tapping one goes there. The heading being read is marked. Only on books with 3 headings or more.
// Jumps don't touch the address (#…), so progress.js keeps saving the reading place.
(function () {
  var hs = [].slice.call(document.querySelectorAll('.text h2')).filter(function (h) {
    return !h.classList.contains('basmala') && label(h);
  });
  if (hs.length < 3) return;

  function label(h) {
    var c = h.cloneNode(true);
    [].forEach.call(c.querySelectorAll('sup, button, .fn'), function (x) { x.remove(); });
    return c.textContent.replace(/\s+/g, ' ').trim();
  }

  var btn = document.createElement('button');
  btn.id = 'tocbtn'; btn.type = 'button'; btn.title = 'الفهرس';
  btn.setAttribute('aria-label', 'الفهرس'); btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/></svg>';
  var back = document.createElement('div'); back.id = 'toc-back'; back.hidden = true;
  var pop = document.createElement('nav'); pop.id = 'toc'; pop.hidden = true; pop.setAttribute('aria-label', 'الفهرس');
  var ol = document.createElement('ol');
  var items = hs.map(function (h) {
    var li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.textContent = label(h);
    b.onclick = function () {
      close(false);
      document.dispatchEvent(new CustomEvent('km:jump'));
      var root = document.documentElement, tries = 0, stable = 0;
      function snap() {
        var r = h.getBoundingClientRect(), diff = r.top - 16, before = scrollY;
        var prev = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        scrollTo({ top: Math.max(0, before + diff), left: 0, behavior: 'instant' });
        root.style.scrollBehavior = prev;
        return Math.abs(diff) <= 1.5 || Math.abs(scrollY - before) < 1;
      }
      snap();
      (function step() {
        stable = snap() ? stable + 1 : 0;
        if (++tries < 6 && stable < 2) requestAnimationFrame(step);
      })();
    };
    li.appendChild(b); ol.appendChild(li);
    return b;
  });
  pop.appendChild(ol);
  document.body.appendChild(back); document.body.appendChild(pop);
  var fab = (window.KM && window.KM.fab) ? window.KM.fab() : document.body;
  fab.insertBefore(btn, fab.firstChild);

  function current() {  // last heading above the upper third of the screen
    var n = -1;
    for (var i = 0; i < hs.length; i++) { if (hs[i].getBoundingClientRect().top < innerHeight / 3) n = i; else break; }
    return n;
  }
  function open() {
    document.dispatchEvent(new CustomEvent('km:pop', { detail: 'toc' }));
    var n = current();
    items.forEach(function (b, i) { if (i === n) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    pop.hidden = back.hidden = false; btn.setAttribute('aria-expanded', 'true');
    var t = items[Math.max(n, 0)];
    pop.scrollTop = t.offsetTop - pop.clientHeight / 2 + t.offsetHeight / 2;
    t.focus({ preventScroll: true });
  }
  function close(focusBtn) {
    if (pop.hidden) return;
    pop.hidden = back.hidden = true; btn.setAttribute('aria-expanded', 'false');
    if (focusBtn) btn.focus();
  }
  btn.onclick = function () { if (pop.hidden) open(); else close(false); };
  back.onclick = function () { close(true); };
  document.addEventListener('km:pop', function (e) { if (e.detail !== 'toc') close(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) close(true); });

  function syncTocLabel() {
    var lbl = (window.KM_I18N && window.KM_I18N.t && window.KM_I18N.t('toc')) || 'الفهرس';
    btn.title = lbl;
    btn.setAttribute('aria-label', lbl);
    pop.setAttribute('aria-label', lbl);
  }
  syncTocLabel();
  document.addEventListener('km:lang', syncTocLabel);

  // the button shows once the reader is past the title
  var on = false;
  function vis() {
    var v = scrollY > innerHeight * 0.6;
    if (v !== on) { on = v; btn.classList.toggle('on', v); }
  }
  addEventListener('scroll', vis, { passive: true }); vis();
})();
