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
  // Saved reading font scale (reader.js), site-wide font scale (#fsize), and reading font: applied before paint so there is no layout jump.
  var FONTS = { amiri: 1, zar: 1, uthman: 1, kitab: 1, scheherazade: 1, sfarabic: 1 };
  try {
    var fs = parseFloat(localStorage.getItem('fs'));
    if (fs >= 0.8 && fs <= 2.25) root.style.setProperty('--fs', String(fs));
    var uifs = parseFloat(localStorage.getItem('uifs'));
    if (uifs >= 0.8 && uifs <= 1.6) root.style.setProperty('--uifs', String(uifs));
    var sf = localStorage.getItem('font');
    if (sf && FONTS[sf]) root.dataset.font = sf;
  } catch (e) {}
  // Single white (light) theme and single dark theme.
  var syncNativeTheme = function (dark) {
    try {
      var classic = root.dataset.look === 'classic';
      var bg = dark ? (classic ? '#161412' : '#151412') : (classic ? '#faf6ee' : '#f6f2ea');
      var mc = document.querySelector('meta[name="theme-color"]');
      if (mc) mc.setAttribute('content', bg);
      var cs = document.querySelector('meta[name="color-scheme"]');
      if (cs) cs.setAttribute('content', dark ? 'dark' : 'only light');
      if (window.MashkulaNative && window.MashkulaNative.setThemeColor) {
        window.MashkulaNative.setThemeColor(bg, !!dark);
      }
    } catch (e) {}
  };
  var applyTheme = function (dark) {
    if (dark) root.dataset.theme = 'dark'; else delete root.dataset.theme;
    delete root.dataset.palette;
    syncNativeTheme(dark);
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
    var tr = function (k, fb) {
      if (window.KM_I18N && window.KM_I18N.t) {
        var v = window.KM_I18N.t(k);
        if (v && v !== k) return v;
      }
      return fb;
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
      var snap = function () {
        var r = anc.el.getBoundingClientRect();
        var prev = root.style.scrollBehavior;
        root.style.scrollBehavior = 'auto';
        window.scrollTo({ top: Math.max(0, window.scrollY + r.top + r.height * anc.f), left: 0, behavior: 'instant' });
        root.style.scrollBehavior = prev;
      };
      snap();
      requestAnimationFrame(snap);
    };
    var fbtn = document.getElementById('font');
    if (fbtn) {
      var FONT_LIST = [
        ['lotus', 'لُوتُس لَايْنُوتَايْب', 'خَطُّ الْمَطْبُوعَاتِ الْعِلْمِيَّةِ', 'font_lotus', 'font_lotus_sub'],
        ['amiri', 'الْخَطُّ الْأَمِيرِيُّ', 'طِرَازُ مَطْبَعَةِ بُولَاقَ', 'font_amiri', 'font_amiri_sub'],
        ['zar', 'طِرَازُ لُوتُس (زَرّ)', 'طَبَعَاتُ الْكُتُبِ الْعِلْمِيَّةِ', 'font_zar', 'font_zar_sub'],
        ['uthman', 'نَسْخُ عُثْمَانَ طَهَ', 'مَجْمَعُ الْمَلِكِ فَهْدٍ', 'font_uthman', 'font_uthman_sub'],
        ['kitab', 'خَطُّ كِتَاب', 'نَسْخُ الْكُتُبِ الشَّرْعِيَّةِ', 'font_kitab', 'font_kitab_sub'],
        ['scheherazade', 'النَّسْخُ التَّقْلِيدِيُّ', 'طِرَازُ شَهْرَزَادَ التُّرَاثِيُّ', 'font_scheherazade', 'font_scheherazade_sub'],
        ['sfarabic', 'خَطُّ SF Arabic', 'عَصْرِيٌّ عَلَى أَجْهِزَةِ Apple', 'font_sfarabic', 'font_sfarabic_sub']
      ];
      var SAMPLE = 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ';
      var curFont = function () { return root.dataset.font || 'lotus'; };
      var fontInfo = function (id) {
        for (var j = 0; j < FONT_LIST.length; j++) if (FONT_LIST[j][0] === id) return FONT_LIST[j];
        return FONT_LIST[0];
      };
      var fpop = null;
      var syncFont = function () {
        var cur = curFont();
        var info = fontInfo(cur);
        var name = tr(info[3], info[1]);
        var lbl = tr('font_prefix', 'الْخَطُّ') + ': ' + name;
        fbtn.setAttribute('aria-pressed', String(cur !== 'lotus'));
        fbtn.setAttribute('aria-haspopup', 'menu');
        fbtn.setAttribute('aria-expanded', String(!!fpop));
        fbtn.setAttribute('aria-label', lbl);
        fbtn.title = lbl;
      };
      var closeFontPop = function (refocus) {
        if (!fpop) return;
        fpop.remove();
        fpop = null;
        fbtn.setAttribute('aria-expanded', 'false');
        if (refocus) fbtn.focus();
      };
      var pickFont = function (id) {
        var anc = anchorPara();
        if (id && FONTS[id]) root.dataset.font = id; else delete root.dataset.font;
        try {
          if (id && FONTS[id]) localStorage.setItem('font', id);
          else localStorage.removeItem('font');
        } catch (e) {}
        closeFontPop(true);
        syncFont();
        document.dispatchEvent(new CustomEvent('km:font', { detail: curFont() }));
        restoreAnchor(anc);
        if (anc && document.fonts && document.fonts.ready) document.fonts.ready.then(function () { restoreAnchor(anc); });
      };
      var openFontPop = function () {
        document.dispatchEvent(new CustomEvent('km:pop', { detail: 'font' }));
        fpop = document.createElement('div');
        fpop.id = 'font-pop';
        fpop.setAttribute('role', 'menu');
        fpop.setAttribute('aria-label', tr('font_menu', 'اخْتَرْ خَطَّ الْقِرَاءَةِ'));
        var hdr = document.createElement('div');
        hdr.className = 'fp-hdr';
        hdr.textContent = tr('font_menu', 'اخْتَرْ خَطَّ الْقِرَاءَةِ');
        fpop.appendChild(hdr);
        var cur = curFont();
        FONT_LIST.forEach(function (f) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'fp-opt';
          b.dataset.f = f[0];
          b.setAttribute('role', 'menuitemradio');
          var active = f[0] === cur;
          b.setAttribute('aria-checked', String(active));
          var top = document.createElement('span');
          top.className = 'fp-top';
          var nm = document.createElement('span');
          nm.className = 'fp-name';
          nm.textContent = tr(f[3], f[1]);
          var meta = document.createElement('span');
          meta.className = 'fp-meta';
          meta.textContent = tr(f[4], f[2]);
          if (active) {
            var chk = document.createElement('span');
            chk.className = 'fp-chk';
            chk.setAttribute('aria-hidden', 'true');
            chk.textContent = '✓';
            meta.appendChild(chk);
          }
          top.appendChild(nm);
          top.appendChild(meta);
          var samp = document.createElement('span');
          samp.className = 'fp-sample';
          samp.setAttribute('dir', 'rtl');
          samp.textContent = SAMPLE;
          b.appendChild(top);
          b.appendChild(samp);
          b.addEventListener('click', function () { pickFont(f[0]); });
          fpop.appendChild(b);
        });
        fpop.addEventListener('keydown', function (e) {
          var items = fpop.querySelectorAll('.fp-opt');
          if (!items.length) return;
          var idx = Array.prototype.indexOf.call(items, document.activeElement);
          if (e.key === 'ArrowDown') { e.preventDefault(); items[(idx + 1) % items.length].focus(); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); items[(idx - 1 + items.length) % items.length].focus(); }
          else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
          else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
        });
        fbtn.parentNode.appendChild(fpop);
        fbtn.setAttribute('aria-expanded', 'true');
        var act = fpop.querySelector('[aria-checked=true]') || fpop.querySelector('.fp-opt');
        if (act) act.focus();
      };
      syncFont();
      fbtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (fpop) closeFontPop(false); else openFontPop();
      });
      document.addEventListener('km:pop', function (e) { if (e.detail !== 'font') closeFontPop(false); });
      document.addEventListener('km:lang', function () { syncFont(); if (fpop) { closeFontPop(false); openFontPop(); } });
      document.addEventListener('click', function (e) { if (fpop && !fpop.contains(e.target) && e.target !== fbtn) closeFontPop(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && fpop) closeFontPop(true); });
    }
    var sbtn = document.getElementById('fsize');
    if (sbtn) {
      var UI_STEPS = [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6];
      var UI_PRESETS = [
        [0.9, 'fsize_sm', 'صَغِيرٌ'],
        [1, 'fsize_md', 'عَادِيٌّ'],
        [1.2, 'fsize_lg', 'كَبِيرٌ'],
        [1.4, 'fsize_xl', 'كَبِيرٌ جِدًّا']
      ];
      var AR_DIG = '٠١٢٣٤٥٦٧٨٩';
      var fmtPct = function (v) {
        var n = Math.round(v * 100);
        var lang = (window.KM_I18N && window.KM_I18N.lang) ? window.KM_I18N.lang() : 'ar';
        if (lang === 'ar') return String(n).replace(/[0-9]/g, function (d) { return AR_DIG[d]; }) + '٪';
        return n + '%';
      };
      var curUiScale = function () {
        var v = parseFloat(root.style.getPropertyValue('--uifs'));
        return (v >= 0.8 && v <= 1.6) ? v : 1;
      };
      var uiStepIdx = function (v) {
        var best = 2, diff = 9;
        for (var j = 0; j < UI_STEPS.length; j++) {
          var d = Math.abs(UI_STEPS[j] - v);
          if (d < diff) { diff = d; best = j; }
        }
        return best;
      };
      var spop = null;
      var sDec = null, sInc = null, sVal = null, sRange = null, sPreBtns = [];
      var syncSizeBtn = function () {
        var v = curUiScale();
        var lbl = tr('fsize_prefix', 'حَجْمُ الْخَطِّ') + ': ' + fmtPct(v);
        sbtn.textContent = tr('fsize_badge', 'أ±');
        sbtn.setAttribute('aria-pressed', String(Math.abs(v - 1) > 0.001));
        sbtn.setAttribute('aria-haspopup', 'dialog');
        sbtn.setAttribute('aria-expanded', String(!!spop));
        sbtn.setAttribute('aria-label', lbl);
        sbtn.title = lbl;
      };
      var syncSizePop = function () {
        if (!spop) return;
        var v = curUiScale();
        var idx = uiStepIdx(v);
        if (sDec) sDec.disabled = idx <= 0;
        if (sInc) sInc.disabled = idx >= UI_STEPS.length - 1;
        if (sVal) {
          sVal.textContent = fmtPct(v);
          sVal.disabled = Math.abs(v - 1) <= 0.001;
        }
        if (sRange) sRange.value = String(idx);
        for (var j = 0; j < sPreBtns.length; j++) {
          var pv = parseFloat(sPreBtns[j].dataset.v);
          sPreBtns[j].setAttribute('aria-pressed', String(Math.abs(v - pv) <= 0.001));
        }
      };
      var setUiScale = function (v) {
        v = Math.max(UI_STEPS[0], Math.min(UI_STEPS[UI_STEPS.length - 1], Math.round(v * 100) / 100));
        var anc = anchorPara();
        if (Math.abs(v - 1) <= 0.001) {
          root.style.removeProperty('--uifs');
          try { localStorage.removeItem('uifs'); } catch (e) {}
        } else {
          root.style.setProperty('--uifs', String(v));
          try { localStorage.setItem('uifs', String(v)); } catch (e) {}
        }
        syncSizeBtn();
        syncSizePop();
        document.dispatchEvent(new CustomEvent('km:uifs', { detail: curUiScale() }));
        restoreAnchor(anc);
      };
      var closeSizePop = function (refocus) {
        if (!spop) return;
        spop.remove();
        spop = null;
        sDec = sInc = sVal = sRange = null;
        sPreBtns = [];
        sbtn.setAttribute('aria-expanded', 'false');
        if (refocus) sbtn.focus();
      };
      var openSizePop = function () {
        document.dispatchEvent(new CustomEvent('km:pop', { detail: 'fsize' }));
        spop = document.createElement('div');
        spop.id = 'size-pop';
        spop.setAttribute('role', 'dialog');
        spop.setAttribute('aria-label', tr('fsize_menu', 'حَجْمُ الْخَطِّ'));
        var hdr = document.createElement('div');
        hdr.className = 'sp-hdr';
        hdr.textContent = tr('fsize_menu', 'حَجْمُ الْخَطِّ');
        spop.appendChild(hdr);
        var row = document.createElement('div');
        row.className = 'sp-row';
        sInc = document.createElement('button');
        sInc.type = 'button';
        sInc.className = 'sp-step';
        sInc.textContent = tr('fsize_inc_btn', 'أ+');
        sInc.setAttribute('aria-label', tr('fsize_inc', 'تَكْبِيرُ الْخَطِّ'));
        sInc.title = tr('fsize_inc', 'تَكْبِيرُ الْخَطِّ');
        sInc.addEventListener('click', function () {
          var i = uiStepIdx(curUiScale());
          if (i < UI_STEPS.length - 1) setUiScale(UI_STEPS[i + 1]);
        });
        sVal = document.createElement('button');
        sVal.type = 'button';
        sVal.className = 'sp-val';
        sVal.setAttribute('aria-label', tr('fsize_reset', 'إِعَادَةُ الْحَجْمِ الِافْتِرَاضِيِّ'));
        sVal.title = tr('fsize_reset', 'إِعَادَةُ الْحَجْمِ الِافْتِرَاضِيِّ');
        sVal.addEventListener('click', function () { setUiScale(1); });
        sDec = document.createElement('button');
        sDec.type = 'button';
        sDec.className = 'sp-step';
        sDec.textContent = tr('fsize_dec_btn', 'أ−');
        sDec.setAttribute('aria-label', tr('fsize_dec', 'تَصْغِيرُ الْخَطِّ'));
        sDec.title = tr('fsize_dec', 'تَصْغِيرُ الْخَطِّ');
        sDec.addEventListener('click', function () {
          var i = uiStepIdx(curUiScale());
          if (i > 0) setUiScale(UI_STEPS[i - 1]);
        });
        row.appendChild(sDec);
        row.appendChild(sVal);
        row.appendChild(sInc);
        spop.appendChild(row);
        sRange = document.createElement('input');
        sRange.type = 'range';
        sRange.className = 'sp-range';
        sRange.min = '0';
        sRange.max = String(UI_STEPS.length - 1);
        sRange.step = '1';
        sRange.setAttribute('aria-label', tr('fsize_menu', 'حَجْمُ الْخَطِّ'));
        sRange.addEventListener('input', function () {
          var idx = parseInt(sRange.value, 10);
          if (idx >= 0 && idx < UI_STEPS.length) setUiScale(UI_STEPS[idx]);
        });
        spop.appendChild(sRange);
        var pres = document.createElement('div');
        pres.className = 'sp-presets';
        sPreBtns = [];
        UI_PRESETS.forEach(function (p) {
          var pb = document.createElement('button');
          pb.type = 'button';
          pb.className = 'sp-pre';
          pb.dataset.v = String(p[0]);
          pb.textContent = tr(p[1], p[2]);
          pb.addEventListener('click', function () { setUiScale(p[0]); });
          sPreBtns.push(pb);
          pres.appendChild(pb);
        });
        spop.appendChild(pres);
        sbtn.parentNode.appendChild(spop);
        sbtn.setAttribute('aria-expanded', 'true');
        syncSizePop();
        sInc.focus();
      };
      syncSizeBtn();
      sbtn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (spop) closeSizePop(false); else openSizePop();
      });
      document.addEventListener('km:pop', function (e) { if (e.detail !== 'fsize') closeSizePop(false); });
      document.addEventListener('km:lang', function () { syncSizeBtn(); if (spop) { closeSizePop(false); openSizePop(); } });
      document.addEventListener('click', function (e) { if (spop && !spop.contains(e.target) && e.target !== sbtn) closeSizePop(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && spop) closeSizePop(true); });
    }
    var btn = document.getElementById('theme');
    if (!btn) return;
    var syncTheme = function () {
      var dark = root.dataset.theme === 'dark';
      var lbl = dark ? tr('theme_light', 'الْوَضْعُ النَّهَارِيُّ') : tr('theme_dark', 'الْوَضْعُ اللَّيْلِيُّ');
      btn.setAttribute('aria-pressed', String(dark));
      btn.setAttribute('aria-label', lbl);
      btn.title = lbl;
    };
    syncTheme();
    document.addEventListener('km:lang', syncTheme);
    btn.addEventListener('click', function () {
      var dark = root.dataset.theme !== 'dark';
      applyTheme(dark);
      try { localStorage.setItem('theme', dark ? 'dark' : 'light'); localStorage.removeItem('palette'); } catch (e) {}
      syncTheme();
    });
  });
})();
