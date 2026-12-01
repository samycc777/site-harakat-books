// Dark theme is opt-in through the moon/sun button, remembered in this browser; the site opens light (white).
// Loaded in <head> without defer so the saved look, theme, view and font scale apply before the page paints.
// Two looks: "paper" (everyone) and "classic" (Bilal only): ?look=classic remembers it, ?look=paper undoes it.
(function () {
  var root = document.documentElement;
  try {
    var m = location.search.match(/[?&]look=(classic|paper)\b/);
    if (m) {
      if (m[1] === 'classic') localStorage.setItem('look', 'classic'); else localStorage.removeItem('look');
      history.replaceState(null, '', location.pathname + location.hash);
    }
    if (localStorage.getItem('look') === 'classic') root.dataset.look = 'classic';
  } catch (e) {}
  // Dev preview mode (Bilal only): ?dev=1 enables /dev/ monetization UI in this browser; ?dev=0 hides it.
  try {
    var dm = location.search.match(/[?&]dev=(1|0)\b/);
    if (dm) {
      if (dm[1] === '1') localStorage.setItem('dev', '1'); else localStorage.removeItem('dev');
      var usp = new URLSearchParams(location.search);
      usp.delete('dev');
      var qs = usp.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    }
    if (localStorage.getItem('dev') === '1') root.dataset.dev = '1';
  } catch (e) {}
  // Saved reading font scale (reader.js) and secondary font (Amiri): applied before paint so there is no layout jump.
  try {
    var fs = parseFloat(localStorage.getItem('fs'));
    if (fs >= 0.8 && fs <= 2.25) root.style.setProperty('--fs', String(fs));
    if (localStorage.getItem('font') === 'amiri') root.dataset.font = 'amiri';
  } catch (e) {}
  // Single white (light) theme and single dark theme.
  var applyTheme = function (dark) {
    if (dark) root.dataset.theme = 'dark'; else delete root.dataset.theme;
    delete root.dataset.palette;
  };
  try {
    localStorage.removeItem('palette');
    applyTheme(localStorage.getItem('theme') === 'dark');
  } catch (e) {}
  // Home page: books by author (default) or by subject («حسب العلم»), remembered in this browser.
  try { if (localStorage.getItem('view') === 'science') root.dataset.view = 'science'; } catch (e) {}
  // Author pages: books by kind/group (default) or by subject («حسب العلم»), remembered in this browser.
  try { if (localStorage.getItem('aview') === 'science') root.dataset.aview = 'science'; } catch (e) {}
  document.addEventListener('DOMContentLoaded', function () {
    var views = document.querySelectorAll('.views button[data-view]');
    var mark = function () {
      var v = root.dataset.view || 'author';
      for (var i = 0; i < views.length; i++) views[i].setAttribute('aria-pressed', views[i].dataset.view === v);
    };
    for (var i = 0; i < views.length; i++) views[i].addEventListener('click', function () {
      var v = this.dataset.view;
      if (v === 'science') root.dataset.view = 'science'; else delete root.dataset.view;
      try { if (v === 'science') localStorage.setItem('view', 'science'); else localStorage.removeItem('view'); } catch (e) {}
      mark();
      document.dispatchEvent(new CustomEvent('km:view', { detail: v }));
    });
    if (views.length) mark();
    var aviews = document.querySelectorAll('.views button[data-aview]');
    var markA = function () {
      var v = root.dataset.aview || 'kind';
      for (var i = 0; i < aviews.length; i++) aviews[i].setAttribute('aria-pressed', aviews[i].dataset.aview === v);
    };
    for (var i = 0; i < aviews.length; i++) aviews[i].addEventListener('click', function () {
      var v = this.dataset.aview;
      if (v === 'science') root.dataset.aview = 'science'; else delete root.dataset.aview;
      try { if (v === 'science') localStorage.setItem('aview', 'science'); else localStorage.removeItem('aview'); } catch (e) {}
      markA();
      document.dispatchEvent(new CustomEvent('km:aview', { detail: v }));
    });
    if (aviews.length) markA();
    var fbtn = document.getElementById('font');
    if (fbtn) {
      var syncFont = function () {
        var amiri = root.dataset.font === 'amiri';
        var lbl = amiri ? 'الخط الرئيسي (النسخ)' : 'الخط الأميري';
        fbtn.setAttribute('aria-pressed', String(amiri));
        fbtn.setAttribute('aria-label', lbl);
        fbtn.title = lbl;
      };
      var anchorPara = function () {
        var art = document.querySelector('article.text');
        if (!art || art.getBoundingClientRect().top > 0) return null;
        var ps = art.querySelectorAll(':scope > p, :scope > h2, :scope > h3');
        var lo = 0, hi = ps.length - 1;
        if (hi < 0) return null;
        while (lo < hi) {
          var mid = (lo + hi) >> 1;
          if (ps[mid].getBoundingClientRect().bottom > 1) hi = mid; else lo = mid + 1;
        }
        var r = ps[lo].getBoundingClientRect();
        return { el: ps[lo], f: r.height ? Math.max(0, Math.min(1, -r.top / r.height)) : 0 };
      };
      var restoreAnchor = function (anc) {
        if (!anc) return;
        var r = anc.el.getBoundingClientRect();
        window.scrollTo(0, window.scrollY + r.top + r.height * anc.f);
      };
      syncFont();
      fbtn.addEventListener('click', function () {
        var anc = anchorPara();
        var amiri = root.dataset.font !== 'amiri';
        if (amiri) root.dataset.font = 'amiri'; else delete root.dataset.font;
        try { if (amiri) localStorage.setItem('font', 'amiri'); else localStorage.removeItem('font'); } catch (e) {}
        syncFont();
        restoreAnchor(anc);
        if (anc && document.fonts && document.fonts.ready) document.fonts.ready.then(function () { restoreAnchor(anc); });
      });
    }
    var btn = document.getElementById('theme');
    if (!btn) return;
    var syncTheme = function () {
      var dark = root.dataset.theme === 'dark';
      var lbl = dark ? 'الوضع النهاري' : 'الوضع الليلي';
      btn.setAttribute('aria-pressed', String(dark));
      btn.setAttribute('aria-label', lbl);
      btn.title = lbl;
    };
    syncTheme();
    btn.addEventListener('click', function () {
      var dark = root.dataset.theme !== 'dark';
      applyTheme(dark);
      try { localStorage.setItem('theme', dark ? 'dark' : 'light'); localStorage.removeItem('palette'); } catch (e) {}
      syncTheme();
    });
  });
})();
