// Reading progress + reader accounts (hand-edited; on every page, before progress.js).
// - Progress of each book lives in this browser: localStorage "reading" = {slug: {s, p, d, t}}
//   (s = place "paragraph:fraction" for progress.js, p = 0..1 how far, d = read to the end, t = time).
// - Signed in with Google (functions/api/auth.js), the same data is kept on the server
//   (functions/api/progress.js, D1): merged on every page load, newest wins, sent while reading.
// - Home page and author pages: a thin bar + «٪» under each started book; the home page also gets
//   «متابعة القراءة» (the last books opened and not finished) above «أُضيفت حديثًا».
// - Header: round account button next to the moon (hidden until sign-in is set up on the server).
(function () {
  var KEY = 'reading', ACCT = 'acct', READY = 'acct-ready';
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var store = {};
  try { store = JSON.parse(ls.get(KEY) || '{}') || {}; } catch (e) { store = {}; }
  // places saved before this file existed ("place-<slug>" = "i:f"); t = 0 so any newer copy wins
  try {
    for (var i = localStorage.length - 1; i >= 0; i--) {
      var k = localStorage.key(i);
      if (k && k.indexOf('place-') === 0) {
        var slug = k.slice(6);
        if (!store[slug]) store[slug] = { s: localStorage.getItem(k), p: null, d: 0, t: 0 };
        localStorage.removeItem(k);
      }
    }
  } catch (e) {}
  function save() { ls.set(KEY, JSON.stringify(store)); }
  save();

  var user = null;
  try { user = JSON.parse(ls.get(ACCT) || 'null'); } catch (e) {}
  var dirty = {}, timer = null;

  function post(items, keepalive) {
    return fetch('/api/progress', { method: 'POST', credentials: 'same-origin', keepalive: !!keepalive,
      headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ items: items }) });
  }
  function flush(keepalive) {
    clearTimeout(timer); timer = null;
    if (!user) { dirty = {}; return; }
    var items = {}, n = 0;
    for (var s in dirty) if (store[s]) { items[s] = store[s]; n++; }
    dirty = {};
    if (n) post(items, keepalive).catch(function () {});
  }

  function ensureFab() {
    var f = document.getElementById('fab');
    if (!f) {
      f = document.createElement('div');
      f.id = 'fab';
      document.body.appendChild(f);
    }
    return f;
  }

  function t(k, fb) {
    return (window.KM_I18N && window.KM_I18N.t(k)) || fb || k;
  }

  function scheduleFlush(delay) {
    if (!user) return;
    if (timer) {
      if (delay < 15000) { clearTimeout(timer); timer = setTimeout(flush, delay); }
      return;
    }
    timer = setTimeout(flush, delay);
  }

  var KM = window.KM = {
    get: function (slug) { return store[slug] || null; },
    all: function () { return store; },
    put: function (slug, e) {
      var prev = store[slug];
      e.t = Date.now();
      if (prev && e.bt === undefined && prev.bt !== undefined) {
        e.b = prev.b; e.bp = prev.bp; e.bt = prev.bt;
      }
      store[slug] = e; save();
      if (user) { dirty[slug] = 1; scheduleFlush(15000); }
    },
    getBookmark: function (slug) {
      var e = store[slug];
      return (e && e.b) ? { b: e.b, bp: e.bp, bt: e.bt || 0 } : null;
    },
    setBookmark: function (slug, b, bp) {
      var prev = store[slug] || { s: '', p: null, d: 0, t: 0 };
      var next = { s: prev.s || '', p: prev.p == null ? null : prev.p, d: prev.d ? 1 : 0, t: prev.t || 0 };
      next.b = b || '';
      next.bp = bp == null ? null : +bp;
      next.bt = Date.now();
      store[slug] = next; save();
      if (user) { dirty[slug] = 1; scheduleFlush(2000); }
      render();
      document.dispatchEvent(new CustomEvent('km:bookmark', { detail: { slug: slug } }));
    },
    clearBookmark: function (slug) {
      KM.setBookmark(slug, '', null);
    },
    clearProgress: function (slug) {
      if (!slug || !store[slug]) return;
      var prev = store[slug];
      var next = { s: '', p: 0, d: 0, t: Date.now() };
      if (prev.bt !== undefined) {
        next.b = prev.b; next.bp = prev.bp; next.bt = prev.bt;
      }
      store[slug] = next; save();
      if (user) { dirty[slug] = 1; scheduleFlush(2000); }
      render();
      document.dispatchEvent(new CustomEvent('km:reading', { detail: { slug: slug } }));
    },
    flush: flush,
    signedIn: function () { return !!user; },
    render: render,
    fab: ensureFab
  };
  addEventListener('pagehide', function () { flush(true); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });

  function changed() {
    render();
    document.dispatchEvent(new CustomEvent('km:reading'));
    document.dispatchEvent(new CustomEvent('km:bookmark'));
  }
  function mergeEntry(loc, srv) {
    var out = { s: '', p: null, d: 0, t: 0 };
    var lt = (loc && loc.t) || 0, st = (srv && srv.t) || 0;
    var takeS = srv && (!loc || st > lt);
    var src = takeS ? srv : (loc || out);
    out.s = src.s || ''; out.p = src.p == null ? null : src.p; out.d = src.d ? 1 : 0; out.t = src.t || 0;
    var lbt = (loc && loc.bt) || 0, sbt = (srv && srv.bt) || 0;
    var takeB = srv && sbt > lbt;
    var bsrc = takeB ? srv : loc;
    if (bsrc && bsrc.bt !== undefined) {
      out.b = bsrc.b || ''; out.bp = bsrc.bp == null ? null : bsrc.bp; out.bt = bsrc.bt;
    }
    var gotFromSrv = !loc || st > lt || sbt > lbt;
    var needPush = !srv || lt > st || lbt > sbt;
    return { entry: out, got: gotFromSrv, push: needPush };
  }
  function sync() {
    if (!user) return Promise.resolve();
    return fetch('/api/progress', { credentials: 'same-origin' }).then(function (r) {
      if (r.status === 401) { setUser(null); throw 0; }
      return r.json();
    }).then(function (d) {
      var srv = d.items || {}, up = {}, n = 0, got = false, seen = {};
      var k;
      for (k in srv) seen[k] = 1;
      for (k in store) seen[k] = 1;
      for (k in seen) {
        var m = mergeEntry(store[k], srv[k]);
        if (m.got) { store[k] = m.entry; got = true; }
        if (m.push) { up[k] = store[k]; n++; }
      }
      if (got) { save(); changed(); }
      if (n) return post(up);
    }).catch(function () {});
  }

  // ---- progress on the book lists ----
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function arN(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[d]; }); }
  var BM_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/></svg>';
  function slugOf(li) {
    if (li.dataset && li.dataset.slug) return li.dataset.slug;
    var a = li.querySelector('.info .book-title a, .info h3 a');
    var m = a && a.getAttribute('href').match(/([a-z0-9-]+)\/$/);
    return m && m[1];
  }
  function started(e) { return e && (e.d || e.p > 0 || (e.p == null && e.s) || e.b); }
  function bar(e, href, slug) {
    var hasP = e.p != null && (e.d || e.p > 0);
    var full = !hasP ? null : (e.p >= 0.99 || (e.d && !(e.p > 0)) ? 1 : e.p);
    var div = document.createElement('div');
    div.className = 'prog' + (full === 1 ? ' done' : '');
    if (full != null) {
      var pct = Math.max(1, Math.round(full * 100));
      div.innerHTML = '<span class="track"><i style="width:' + pct + '%"></i></span><span class="pct">' + (full === 1 ? '✓' : arN(pct) + '٪') + '</span>';
      if (full === 1 && slug) {
        var clr = document.createElement('button');
        clr.type = 'button';
        clr.className = 'prog-clear';
        var clrLbl = t('done_remove', 'إِزَالَةُ عَلَامَةِ الْإِتْمَامِ');
        clr.setAttribute('aria-label', clrLbl);
        clr.title = clrLbl;
        clr.textContent = '×';
        clr.onclick = function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          KM.clearProgress(slug);
        };
        div.appendChild(clr);
      }
    }
    if (e.b && href) {
      var a = document.createElement('a');
      a.className = 'bm-chip';
      a.href = href + '#bm';
      var lbl = t('bm_short', 'فَاصِلٌ');
      var bpTxt = (e.bp != null && Number.isFinite(+e.bp)) ? ' · ' + arN(Math.max(1, Math.round(+e.bp * 100))) + '٪' : '';
      a.title = t('bm_go', 'الذَّهَابُ إِلَى الْفَاصِلِ');
      a.innerHTML = BM_SVG + '<span>' + lbl + bpTxt + '</span>';
      div.appendChild(a);
    }
    return div;
  }
  function decorateList(root) {
    var lis = (root || document).querySelectorAll('li.book');
    for (var i = 0; i < lis.length; i++) {
      var li = lis[i], slug = slugOf(li), old = li.querySelector('.prog');
      if (old) old.remove();
      if (!slug) continue;
      var e = store[slug];
      if (started(e) && ((e.p != null && (e.d || e.p > 0)) || e.b)) {
        var a = li.querySelector('.info .book-title a, .info h3 a');
        li.querySelector('.info').appendChild(bar(e, a ? a.getAttribute('href') : '', slug));
      }
    }
  }
  function render() {
    var lis = document.querySelectorAll('li.book'), first = {};
    for (var i = 0; i < lis.length; i++) {
      var li = lis[i], slug = slugOf(li);
      if (slug && !li.closest('#reading') && (!first[slug] || li.closest('section.v-author'))) first[slug] = li;
    }
    decorateList(document);
    readingSection(first);
    if (window.applyFilter) window.applyFilter();
  }
  // «متابعة القراءة» on the home page: up to 6 books opened most recently (or bookmarked) and not finished
  function readingSection(first) {
    var nav = document.querySelector('nav.authors');
    var sec = document.getElementById('reading');
    if (!nav || !document.querySelector('main.home-page')) return;  // home page only
    var cat = window.KM_CATALOG;
    var list = Object.keys(store).filter(function (s) {
      var e = store[s];
      if ((!first[s] && !(cat && cat.has(s))) || !started(e)) return false;
      if (e.b) return true;
      return !(e.p >= 0.99) && !(e.d && !(e.p > 0));
    }).sort(function (a, b) {
      var ta = Math.max(store[a].t || 0, store[a].bt || 0);
      var tb = Math.max(store[b].t || 0, store[b].bt || 0);
      return tb - ta;
    }).slice(0, 6);
    if (!list.length) { if (sec) sec.remove(); return; }
    if (!sec) {
      sec = document.createElement('section');
      sec.className = 'recent'; sec.id = 'reading';
      var det = document.createElement('details');
      if (ls.get('fold-reading') !== '1') det.open = true;
      det.addEventListener('toggle', function () {
        if (det.open) ls.del('fold-reading'); else ls.set('fold-reading', '1');
      });
      det.innerHTML = '<summary><h2>' + t('continue_reading', 'مُتَابَعَةُ الْقِرَاءَةِ') + ' <span></span></h2></summary><ul></ul>';
      sec.appendChild(det);
      var before = document.querySelector('.recents') || document.querySelector('section.recent') || nav;
      before.parentNode.insertBefore(sec, before);
    }
    var h2 = sec.querySelector('h2');
    if (h2) {
      var sp = h2.querySelector(':scope > span') || document.createElement('span');
      h2.textContent = t('continue_reading', 'مُتَابَعَةُ الْقِرَاءَةِ') + ' ';
      h2.appendChild(sp);
    }
    var ul = sec.querySelector('ul');
    ul.textContent = '';
    for (var i = 0; i < list.length; i++) {
      var slug = list[i], li = null;
      if (cat && cat.buildLi) {
        li = cat.buildLi(slug, { who: true });
      } else if (first[slug]) {
        li = first[slug].cloneNode(true);
        var from = first[slug].closest('section.v-author'), meta = li.querySelector('.meta');
        if (from && meta) meta.insertBefore(document.createTextNode(from.querySelector('h2').textContent.trim() + ' · '), meta.firstChild);
      }
      if (!li) continue;
      li.removeAttribute('hidden');
      var e = store[slug];
      if (started(e) && ((e.p != null && (e.d || e.p > 0)) || e.b)) {
        var oldP = li.querySelector('.prog');
        if (oldP) oldP.remove();
        var a = li.querySelector('.info .book-title a, .info h3 a');
        li.querySelector('.info').appendChild(bar(e, a ? a.getAttribute('href') : '', slug));
      }
      ul.appendChild(li);
    }
    sec.querySelector('h2 > span').textContent = '(' + arN(list.length) + ')';
  }

  // ---- account button ----
  var PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4 4.4-6 8-6s6.8 2 8 6"/></svg>';
  var btn, pop, clientId = null, gisLoading = false;
  function setUser(u) {
    var was = !!user;
    user = u;
    if (u) ls.set(ACCT, JSON.stringify(u)); else ls.del(ACCT);
    drawButton();
    if (pop && !pop.hidden) drawPop();
    if (was !== !!u) document.dispatchEvent(new CustomEvent('km:auth', { detail: { signedIn: !!u } }));
  }
  function drawButton() {
    if (!btn) return;
    btn.textContent = '';
    if (user && user.pic && /^https?:\/\//.test(user.pic)) {
      var img = document.createElement('img');
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.src = user.pic;
      img.onerror = function () { btn.innerHTML = PERSON; };
      btn.appendChild(img);
    } else {
      btn.innerHTML = PERSON;
    }
    var l = user ? (user.name || t('account_label', 'الْحِسَابُ')) : t('sign_in', 'تَسْجِيلُ الدُّخُولِ');
    btn.setAttribute('aria-label', l); btn.title = l;
    btn.classList.toggle('in', !!user);
  }
  function closePop(focusBtn) {
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    if (btn) {
      btn.setAttribute('aria-expanded', 'false');
      if (focusBtn) btn.focus();
    }
  }
  function drawPop() {
    pop.textContent = '';
    var lang = (window.KM_I18N && window.KM_I18N.lang) ? window.KM_I18N.lang() : 'ar';
    var titleTxt = user ? t('account_label', 'الْحِسَابُ') : t('sign_in', 'تَسْجِيلُ الدُّخُولِ');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', titleTxt);
    var hdr = document.createElement('div');
    hdr.className = 'acct-hdr';
    var ttl = document.createElement('span');
    ttl.className = 'acct-ttl';
    ttl.textContent = titleTxt;
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'acct-x';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', t('close_label', 'إِغْلَاقٌ'));
    closeBtn.onclick = function () { closePop(true); };
    hdr.appendChild(ttl);
    hdr.appendChild(closeBtn);
    pop.appendChild(hdr);
    if (user) {
      var who = document.createElement('p');
      who.className = 'who';
      who.textContent = user.name || '';
      var out = document.createElement('button');
      out.type = 'button'; out.className = 'btn light'; out.textContent = t('sign_out', 'تَسْجِيلُ الْخُرُوجِ');
      out.onclick = function () {
        flush();
        fetch('/api/auth', { method: 'DELETE', credentials: 'same-origin' }).finally(function () { setUser(null); closePop(true); });
      };
      pop.appendChild(who); pop.appendChild(out);
    } else {
      var hint = document.createElement('p');
      hint.className = 'acct-hint';
      hint.textContent = t('account_sync_hint', 'سَجِّلْ دُخُولَكَ لِمُزَامَنَةِ مَوَاضِعِ الْقِرَاءَةِ وَالْفَوَاصِلِ بَيْنَ أَجْهِزَتِكَ.');
      pop.appendChild(hint);
      var g = document.createElement('div');
      g.className = 'gbtn';
      pop.appendChild(g);
      withGis(function () {
        google.accounts.id.renderButton(g, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: lang, width: 240 });
      });
    }
  }
  function withGis(f) {
    if (window.google && google.accounts && google.accounts.id) return f();
    document.addEventListener('km:gis', f, { once: true });
    if (gisLoading) return;
    gisLoading = true;
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client?hl=ar'; s.async = true;
    s.onload = function () {
      google.accounts.id.initialize({ client_id: clientId, callback: signedIn, ux_mode: 'popup', auto_select: false, itp_support: true });
      document.dispatchEvent(new CustomEvent('km:gis'));
    };
    document.head.appendChild(s);
  }
  function signedIn(r) {
    fetch('/api/auth', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ credential: r.credential }) })
      .then(function (x) { return x.json(); })
      .then(function (d) {
        if (!d.ok) return;
        setUser(d.user); closePop(false);
        sync();
      }).catch(function () {});
  }
  function setupButton() {
    btn = document.getElementById('acct');
    if (!btn) return;
    btn.setAttribute('aria-expanded', 'false');
    if (ls.get(READY) === '1') btn.hidden = false;
    drawButton();
    pop = document.createElement('div');
    pop.id = 'acct-pop'; pop.hidden = true;
    btn.parentNode.appendChild(pop);
    document.addEventListener('km:pop', function (ev) { if (ev.detail !== 'acct') closePop(false); });
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      if (!pop.hidden) return closePop(false);
      document.dispatchEvent(new CustomEvent('km:pop', { detail: 'acct' }));
      pop.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      drawPop();
    });
    document.addEventListener('click', function (ev) { if (!pop.hidden && !pop.contains(ev.target)) closePop(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !pop.hidden) closePop(true); });
    fetch('/api/auth', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d.ready) { btn.hidden = true; ls.del(READY); if (user) setUser(null); return; }
      clientId = d.clientId; ls.set(READY, '1'); btn.hidden = false;
      if (!d.user && user) setUser(null);       // cookie gone or expired
      else if (d.user) { var was = !!user; setUser(d.user); if (!was) sync(); }
    }).catch(function () {});
  }

  // round ↑ button on long pages (lists, books, ibtida), shown after scrolling down;
  // clicking it saves the previous place and flips to ↓ so clicking again returns right back.
  function toTop() {
    var b = document.createElement('button');
    b.id = 'totop'; b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
    ensureFab().appendChild(b);

    var on = false, backMode = false, savedY = 0, savedAnchor = null;
    var jumping = false, jumpTimer = null;

    function captureAnchor() {
      var art = document.querySelector('article.text');
      if (!art || art.getBoundingClientRect().top > 0) return null;
      var ps = art.querySelectorAll(':scope > p, :scope > h2, :scope > h3');
      if (!ps.length) return null;
      var lo = 0, hi = ps.length - 1;
      while (lo < hi) {
        var mid = (lo + hi) >> 1;
        if (ps[mid].getBoundingClientRect().bottom > 1) hi = mid; else lo = mid + 1;
      }
      var r = ps[lo].getBoundingClientRect();
      return { el: ps[lo], f: r.height ? Math.max(0, Math.min(1, -r.top / r.height)) : 0 };
    }

    function syncLabel() {
      var lbl = backMode ? t('to_prev', 'الْعَوْدَةُ إِلَى مَوْضِعِكَ') : t('to_top', 'أعلى الصفحة');
      b.setAttribute('aria-label', lbl);
      b.title = lbl;
      b.classList.toggle('back', backMode);
    }

    function settleJump(ms) {
      jumping = true;
      clearTimeout(jumpTimer);
      jumpTimer = setTimeout(function () { jumping = false; vis(); }, ms || 220);
    }

    function clearBack() {
      if (!backMode) return;
      backMode = false;
      savedY = 0;
      savedAnchor = null;
      syncLabel();
    }

    function vis() {
      if (backMode && !jumping) {
        var clearAt = Math.min(innerHeight * 1.1, Math.max(innerHeight * 0.65, savedY * 0.55));
        if (scrollY > clearAt) clearBack();
      }
      var v = backMode || scrollY > innerHeight * 1.5;
      if (v !== on) { on = v; b.classList.toggle('on', v); }
    }

    b.onclick = function () {
      if (backMode) {
        var anc = savedAnchor;
        var targetY = savedY;
        clearBack();
        if (anc && anc.el && anc.el.isConnected) {
          settleJump(300);
          var root = document.documentElement, tries = 0, stable = 0;
          var snap = function () {
            var r = anc.el.getBoundingClientRect();
            var diff = r.top + r.height * anc.f, before = scrollY;
            var prev = root.style.scrollBehavior;
            root.style.scrollBehavior = 'auto';
            scrollTo({ top: Math.max(0, before + diff), left: 0, behavior: 'instant' });
            root.style.scrollBehavior = prev;
            return Math.abs(diff) <= 1.5 || Math.abs(scrollY - before) < 1;
          };
          snap();
          (function step() {
            if (!anc.el.isConnected) return;
            stable = snap() ? stable + 1 : 0;
            if (++tries < 6 && stable < 2) requestAnimationFrame(step);
          })();
        } else {
          settleJump(650);
          scrollTo({ top: targetY, behavior: 'smooth' });
        }
      } else {
        savedY = scrollY;
        savedAnchor = captureAnchor();
        backMode = true;
        syncLabel();
        if (!on) { on = true; b.classList.add('on'); }
        settleJump(650);
        scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    addEventListener('scroll', function () {
      if (jumping) { settleJump(180); return; }
      vis();
    }, { passive: true });
    document.addEventListener('km:jump', function () {
      if (backMode) { clearBack(); vis(); }
    });
    document.addEventListener('km:lang', function () {
      syncLabel();
      drawButton();
      if (pop && !pop.hidden) drawPop();
      render();
    });
    syncLabel();
    vis();
  }

  function start() {
    toTop();
    if (window.KM_CATALOG && window.KM_CATALOG.decorate) {
      window.KM_CATALOG.decorate(decorateList);
    }
    render();
    setupButton();
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
