// Dark and other colours are opt-in through the moon button, remembered in this browser; the site opens light.
// Loaded in <head> without defer so the saved look, theme, view and font scale apply before the page paints.
// Two looks: "paper" (everyone: white page in a red frame, like the المقالات الواضحات videos) and
// "classic" (Bilal only): opening any page with ?look=classic remembers it in this browser, ?look=paper undoes it.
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
  // Colours: the moon button opens a row of colour circles. "light"/"dark" are the first two looks;
  // the others set data-palette (CSS at the end of site.css), and the dark ones also data-theme=dark.
  var DARK = { dark: 1, blue: 1, black: 1, darkgreen: 1, nextjs: 1, gruvbox: 1, charcoal: 1 };
  var apply = function (t) {
    if (DARK[t]) root.dataset.theme = 'dark'; else delete root.dataset.theme;
    if (t === 'light' || t === 'dark') delete root.dataset.palette; else root.dataset.palette = t;
  };
  var saved = function () {
    try { return localStorage.getItem('palette') || (localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'); } catch (e) { return 'light'; }
  };
  apply(saved());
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
    var paper = root.dataset.look !== 'classic';
    var T = [ // name, label, circle colours
      ['light', 'نهاري', paper ? ['#f6f8fa', '#0f4c5c'] : ['#fbf8f1', '#8a6d3b']],
      ['dark', 'ليلي', paper ? ['#0c1017', '#7dc4d4'] : ['#1e1e1e', '#b8955a']],
      ['green', 'أخضر', ['#f3f7f4', '#216140']],
      ['blue', 'أزرق ليلي', ['#0b1220', '#7fb5e6']],
      ['black', 'أسود', ['#000', '#d6b36a']],
      ['darkgreen', 'أخضر ليلي', ['#0d1410', '#8ec89b']],
      ['nextjs', 'Next.js', ['#000', '#ededed']],
      ['gruvbox', 'Gruvbox', ['#282828', '#fe8019']],
      ['charcoal', 'فحمي ذهبي', ['#111217', '#d9b46d']]
    ];
    btn.setAttribute('aria-label', 'الألوان'); btn.title = 'الألوان';
    btn.setAttribute('aria-expanded', 'false');
    var pop = null;
    var close = function () { if (pop) { pop.remove(); pop = null; btn.setAttribute('aria-expanded', 'false'); } };
    document.addEventListener('km:pop', function (e) { if (e.detail !== 'theme') close(); });
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (pop) return close();
      document.dispatchEvent(new CustomEvent('km:pop', { detail: 'theme' }));
      pop = document.createElement('div'); pop.id = 'theme-pop'; pop.setAttribute('role', 'group'); pop.setAttribute('aria-label', 'الألوان');
      var cur = saved();
      T.forEach(function (t) {
        var b = document.createElement('button');
        b.type = 'button'; b.title = t[1]; b.setAttribute('aria-label', t[1]);
        b.setAttribute('aria-pressed', t[0] === cur);
        b.style.setProperty('--a', t[2][0]); b.style.setProperty('--b', t[2][1]);
        b.addEventListener('click', function () {
          apply(t[0]);
          try {
            localStorage.setItem('theme', DARK[t[0]] ? 'dark' : 'light');
            if (t[0] === 'light' || t[0] === 'dark') localStorage.removeItem('palette'); else localStorage.setItem('palette', t[0]);
          } catch (e) {}
          close(); btn.focus();
        });
        pop.appendChild(b);
      });
      btn.parentNode.appendChild(pop);
      btn.setAttribute('aria-expanded', 'true');
      var active = pop.querySelector('[aria-pressed=true]') || pop.firstChild;
      if (active) active.focus();
    });
    document.addEventListener('click', function (e) { if (pop && !pop.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop) { close(); btn.focus(); } });
  });
})();
