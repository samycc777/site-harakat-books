// Unified Offline Library manager (PWA Service Worker + Cache API in browsers;
// native persistent compressed storage via window.MashkulaNative in the Android APK).
(function () {
  var BOOKS_CACHE = 'km-books-v1';
  var META_KEY = 'km_offline_v1';
  var NATIVE = (typeof window.MashkulaNative === 'object' && window.MashkulaNative && window.MashkulaNative.isNative && window.MashkulaNative.isNative()) ? window.MashkulaNative : null;

  var ICO_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
  var ICO_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

  var catalog = null;
  var catalogPromise = null;
  var bookMap = null;
  var authorBySlug = null;
  var saved = {}; // slug -> { b: bytes, t: ts }
  var nativeTotalBytes = null;
  var persisted = !!NATIVE;
  var deferredInstall = null;
  var job = { active: false, label: '', done: 0, total: 0, failed: 0 };
  var abortFlag = false;
  var lastError = '';
  var modalEl = null;
  var activeTab = 'saved';
  var savedFilterOnly = false;
  var modalQuery = '';

  function lang() { return (window.KM_I18N && window.KM_I18N.lang) ? window.KM_I18N.lang() : 'ar'; }
  function t(k, fb) {
    if (window.KM_I18N && window.KM_I18N.t) {
      var v = window.KM_I18N.t(k);
      if (v && v !== k) return v;
    }
    return fb || k;
  }
  function fmtNum(n) {
    var s = String(n);
    return lang() === 'ar' ? s.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }) : s;
  }
  function fmtBytes(b) {
    if (!b || b <= 0) return fmtNum(0) + (lang() === 'ar' ? ' م.ب' : ' MB');
    if (b < 1024 * 1024) {
      var kb = Math.max(1, Math.round(b / 1024));
      return fmtNum(kb) + (lang() === 'ar' ? ' ك.ب' : ' KB');
    }
    var mb = b / (1024 * 1024);
    var txt = mb >= 100 ? String(Math.round(mb)) : mb.toFixed(1).replace(/\.0$/, '');
    return (lang() === 'ar' ? txt.replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }) : txt) + (lang() === 'ar' ? ' م.ب' : ' MB');
  }
  function norm(s) {
    return (s || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
  }
  function currentSlug() {
    var p = location.pathname.replace(/^\/|\/$/g, '');
    if (!p || p.indexOf('/') !== -1 || p === '404.html') return '';
    return p;
  }
  function savedCount() { return Object.keys(saved).length; }
  function totalSavedBytes() {
    if (NATIVE && typeof nativeTotalBytes === 'number') return nativeTotalBytes;
    var sum = 0;
    for (var k in saved) if (Object.prototype.hasOwnProperty.call(saved, k)) sum += (saved[k].b || 0);
    return sum;
  }
  function estSize(rawBytes) {
    // Android stores gzip-compressed HTML (~22% of raw size)
    return NATIVE ? Math.round(rawBytes * 0.22) : rawBytes;
  }

  function loadLocalMeta() {
    try {
      var raw = localStorage.getItem(META_KEY);
      if (raw) {
        var obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') saved = obj;
      }
    } catch (e) {}
  }
  function saveLocalMeta() {
    if (NATIVE) return;
    try { localStorage.setItem(META_KEY, JSON.stringify(saved)); } catch (e) {}
  }

  function syncFromNative() {
    if (!NATIVE) return;
    try {
      var st = JSON.parse(NATIVE.getStatusJson() || '{}');
      var map = {};
      var arr = st.savedSlugs || [];
      for (var i = 0; i < arr.length; i++) map[arr[i]] = { b: 0, t: 0 };
      saved = map;
      nativeTotalBytes = typeof st.totalBytes === 'number' ? st.totalBytes : 0;
      if (st.activeJob && st.activeJob.active) {
        job = {
          active: true,
          label: st.activeJob.label || '',
          done: st.activeJob.done || 0,
          total: st.activeJob.total || 0,
          failed: st.activeJob.failed || 0
        };
      } else {
        job = { active: false, label: '', done: 0, total: 0, failed: 0 };
      }
    } catch (e) {}
  }

  function reconcileBrowserCache() {
    if (NATIVE || !window.caches) return Promise.resolve();
    return caches.open(BOOKS_CACHE).then(function (cache) {
      return cache.keys().then(function (reqs) {
        var present = {};
        for (var i = 0; i < reqs.length; i++) {
          try {
            var u = new URL(reqs[i].url);
            var seg = u.pathname.replace(/^\/|\/$/g, '');
            if (seg && seg.indexOf('/') === -1) present[seg] = true;
          } catch (e) {}
        }
        var changed = false;
        for (var k in saved) {
          if (Object.prototype.hasOwnProperty.call(saved, k) && !present[k]) {
            delete saved[k];
            changed = true;
          }
        }
        if (changed) saveLocalMeta();
      });
    }).catch(function () {});
  }

  function loadCatalog() {
    if (catalog) return Promise.resolve(catalog);
    if (catalogPromise) return catalogPromise;
    catalogPromise = fetch('/catalog.json').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      catalog = d;
      bookMap = Object.create(null);
      authorBySlug = Object.create(null);
      for (var i = 0; i < d.authors.length; i++) {
        d.authors[i].books = [];
        d.authors[i].bytes = 0;
        authorBySlug[d.authors[i].s] = d.authors[i];
      }
      for (var j = 0; j < d.books.length; j++) {
        var b = d.books[j];
        bookMap[b.s] = b;
        var au = d.authors[b.a];
        if (au) { au.books.push(b); au.bytes += (b.b || 0); }
      }
      return d;
    }).catch(function (e) {
      catalogPromise = null;
      throw e;
    });
    return catalogPromise;
  }

  function requestPersistence() {
    if (NATIVE) { persisted = true; return; }
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().then(function (ok) {
        persisted = !!ok;
        if (modalEl) renderModalHeaderStats();
      }).catch(function () {});
    }
  }

  function downloadSlugs(slugs, label, extraAuthorSlug) {
    if (!slugs || !slugs.length) return Promise.resolve();
    lastError = '';
    if (NATIVE) {
      try {
        NATIVE.downloadBooks(JSON.stringify(slugs), label || '');
        if (extraAuthorSlug && NATIVE.cacheAuthorPage) NATIVE.cacheAuthorPage(extraAuthorSlug);
      } catch (e) {}
      return Promise.resolve();
    }
    if (!window.caches) return Promise.resolve();
    if (job.active) return Promise.resolve();

    requestPersistence();
    var pending = slugs.filter(function (s) { return !saved[s]; });
    if (!pending.length) { updateAllUI(); return Promise.resolve(); }

    abortFlag = false;
    job = { active: true, label: label || '', done: 0, total: pending.length, failed: 0 };
    updateAllUI();

    return caches.open(BOOKS_CACHE).then(function (cache) {
      var idx = 0;
      var concurrency = Math.min(4, pending.length);

      function cacheOne(slug) {
        var url = new URL('/' + slug + '/', location.origin).href;
        return fetch(url, { credentials: 'same-origin' }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          var cl = parseInt(res.headers.get('content-length') || '0', 10);
          var clone = res.clone();
          return cache.put(url, res).then(function () {
            if (cl > 0) return cl;
            return clone.text().then(function (txt) { return txt.length * 2; }).catch(function () { return 0; });
          });
        }).then(function (bytes) {
          var metaB = (bookMap && bookMap[slug] && bookMap[slug].b) || bytes || 0;
          saved[slug] = { b: metaB, t: Date.now() };
          saveLocalMeta();
          // Also cache exercise answer JSON if applicable
          if (bookMap && bookMap[slug] && bookMap[slug].e) {
            var exUrl = new URL('/exercises/' + slug + '.json', location.origin).href;
            fetch(exUrl).then(function (r) { if (r.ok) cache.put(exUrl, r); }).catch(function () {});
          }
        });
      }

      function worker() {
        if (abortFlag || idx >= pending.length) return Promise.resolve();
        var s = pending[idx++];
        return cacheOne(s).catch(function () {
          job.failed++;
        }).then(function () {
          job.done++;
          updateProgressUI();
          return worker();
        });
      }

      var workers = [];
      for (var w = 0; w < concurrency; w++) workers.push(worker());
      // Cache author page alongside author downloads
      if (extraAuthorSlug) {
        var aUrl = new URL('/' + extraAuthorSlug + '/', location.origin).href;
        fetch(aUrl).then(function (r) { if (r.ok) cache.put(aUrl, r); }).catch(function () {});
      }

      return Promise.all(workers).then(function () {
        var hadFail = job.failed > 0 && job.done === job.failed;
        job = { active: false, label: '', done: 0, total: 0, failed: 0 };
        if (hadFail && !abortFlag) lastError = t('off_err_offline');
        updateAllUI();
      });
    });
  }

  function cancelDownload() {
    if (NATIVE) {
      try { NATIVE.cancelDownload(); } catch (e) {}
      return;
    }
    abortFlag = true;
  }

  function removeSlugs(slugs) {
    if (!slugs || !slugs.length) return Promise.resolve();
    if (NATIVE) {
      try { NATIVE.removeBooks(JSON.stringify(slugs)); } catch (e) {}
      return Promise.resolve();
    }
    if (!window.caches) return Promise.resolve();
    return caches.open(BOOKS_CACHE).then(function (cache) {
      return Promise.all(slugs.map(function (s) {
        delete saved[s];
        var url = new URL('/' + s + '/', location.origin).href;
        return cache.delete(url);
      })).then(function () {
        saveLocalMeta();
        updateAllUI();
      });
    });
  }

  function clearAll() {
    if (NATIVE) {
      try { NATIVE.clearAllBooks(); } catch (e) {}
      return Promise.resolve();
    }
    if (!window.caches) return Promise.resolve();
    return caches.delete(BOOKS_CACHE).then(function () {
      saved = {};
      saveLocalMeta();
      updateAllUI();
    });
  }

  // ---- UI: Header button ----
  function updateHeaderBtn() {
    var btn = document.getElementById('offline-btn');
    if (!btn) return;
    var lbl = t('off_btn_title', 'الْمَكْتَبَةُ دُونَ إِنْتَرْنِت');
    var n = savedCount();
    var fullLbl = n > 0 ? (lbl + ' (' + fmtNum(n) + ')') : lbl;
    btn.title = fullLbl;
    btn.setAttribute('aria-label', fullLbl);
    btn.classList.toggle('is-offline', !navigator.onLine);
    btn.classList.toggle('is-busy', !!job.active);
    var badge = btn.querySelector('.off-badge');
    if (n > 0) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'off-badge';
        badge.setAttribute('aria-hidden', 'true');
        btn.appendChild(badge);
      }
      badge.textContent = n > 99 ? (fmtNum(99) + '+') : fmtNum(n);
    } else if (badge) {
      badge.remove();
    }
  }

  // ---- UI: Book page Save button ----
  function updateBookBtn() {
    var actions = document.querySelector('main.read .actions');
    if (!actions) return;
    var slug = currentSlug();
    if (!slug) return;
    var btn = document.getElementById('book-offline-btn');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'book-offline-btn';
      btn.className = 'btn light';
      btn.addEventListener('click', function () {
        if (btn.disabled) return;
        if (saved[slug]) {
          removeSlugs([slug]);
        } else {
          btn.disabled = true;
          btn.innerHTML = ICO_DL + '<span>' + t('off_saving') + '</span>';
          loadCatalog().catch(function () { return null; }).then(function () {
            var title = (document.querySelector('main.read h1') || {}).textContent || slug;
            return downloadSlugs([slug], title);
          }).finally(function () {
            btn.disabled = false;
            updateBookBtn();
          });
        }
      });
      var meta = actions.querySelector('.meta');
      if (meta) actions.insertBefore(btn, meta);
      else actions.appendChild(btn);
    }
    var isSaved = !!saved[slug];
    btn.classList.toggle('saved', isSaved);
    btn.setAttribute('aria-pressed', String(isSaved));
    if (isSaved) {
      btn.innerHTML = ICO_OK + '<span>' + t('off_saved_book') + '</span>';
      btn.title = t('off_remove_book');
    } else {
      btn.innerHTML = ICO_DL + '<span>' + t('off_save_book') + '</span>';
      btn.title = t('off_save_book');
    }
  }

  // ---- UI: Author page batch download bar ----
  function updateAuthorBar() {
    var main = document.querySelector('main:not(.home-page):not(.read)');
    if (!main) return;
    var aslug = currentSlug();
    if (!aslug) return;
    loadCatalog().then(function () {
      var au = authorBySlug && authorBySlug[aslug];
      if (!au || !au.books.length) return;
      var bar = document.getElementById('author-offline-bar');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'author-offline-bar';
        bar.className = 'author-off-bar';
        var h1 = main.querySelector('h1');
        if (h1 && h1.nextSibling) h1.parentNode.insertBefore(bar, h1.nextSibling);
        else main.insertBefore(bar, main.firstChild);
      }
      var slugs = au.books.map(function (b) { return b.s; });
      var have = 0;
      for (var i = 0; i < slugs.length; i++) if (saved[slugs[i]]) have++;
      var allSaved = have === slugs.length;

      bar.innerHTML = '';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ' + (allSaved ? 'light saved' : 'light');
      if (allSaved) {
        btn.innerHTML = ICO_OK + '<span>' + t('off_author_saved') + ' (' + fmtNum(slugs.length) + ')</span>';
        btn.title = t('off_remove_author');
        btn.addEventListener('click', function () { removeSlugs(slugs); });
      } else {
        var remBytes = 0;
        for (var j = 0; j < au.books.length; j++) if (!saved[au.books[j].s]) remBytes += (au.books[j].b || 0);
        var countTxt = have > 0 ? (fmtNum(have) + '/' + fmtNum(slugs.length)) : fmtNum(slugs.length);
        btn.innerHTML = ICO_DL + '<span>' + t('off_save_author') + ' (' + countTxt + ' · ' + fmtBytes(estSize(remBytes)) + ')</span>';
        btn.disabled = job.active;
        btn.addEventListener('click', function () {
          downloadSlugs(slugs, au.n, aslug);
          openModal();
        });
      }
      bar.appendChild(btn);
    }).catch(function () {});
  }

  // ---- UI: Homepage subtle saved marks & offline banner ----
  function updateListMarks(root) {
    var scope = root || document;
    var links = scope.querySelectorAll('li.book .book-title a[href], li.book h3 a[href]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var href = a.getAttribute('href') || '';
      var slug = href.replace(/^\.\.\//, '').replace(/^\/|\/$/g, '');
      var li = a.closest('li.book');
      if (!li) continue;
      var isSaved = !!saved[slug];
      li.dataset.offlineSaved = isSaved ? '1' : '0';
      var mark = a.parentNode.querySelector('.off-saved-mark');
      if (isSaved) {
        if (!mark) {
          mark = document.createElement('span');
          mark.className = 'off-saved-mark';
          mark.textContent = '✓';
          mark.title = t('off_saved_book');
          a.parentNode.appendChild(mark);
        }
      } else if (mark) {
        mark.remove();
      }
    }
    if (!root) applySavedFilter();
  }

  function applySavedFilter() {
    var home = document.querySelector('main.home-page');
    if (!home) return;
    if (window.KM_CATALOG && window.KM_CATALOG.setSavedFilter) {
      window.KM_CATALOG.setSavedFilter(savedFilterOnly, saved);
      return;
    }
    var items = home.querySelectorAll('section.v-author li.book, section.v-science li.book');
    if (!savedFilterOnly) {
      for (var i = 0; i < items.length; i++) items[i].style.display = '';
      var secs = home.querySelectorAll('section.v-author, section.v-science');
      for (var j = 0; j < secs.length; j++) secs[j].style.display = '';
      return;
    }
    for (var k = 0; k < items.length; k++) {
      items[k].style.display = items[k].dataset.offlineSaved === '1' ? '' : 'none';
    }
    var secs2 = home.querySelectorAll('section.v-author, section.v-science');
    for (var s = 0; s < secs2.length; s++) {
      var hasVisible = !!secs2[s].querySelector('li.book[data-offline-saved="1"]');
      secs2[s].style.display = hasVisible ? '' : 'none';
    }
  }

  function updateOfflineBanner() {
    var home = document.querySelector('main.home-page');
    if (!home) return;
    var banner = document.getElementById('off-home-banner');
    if (navigator.onLine && !savedFilterOnly) {
      if (banner) banner.remove();
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'off-home-banner';
      banner.className = 'off-banner';
      var bar = home.querySelector('.bar');
      if (bar) bar.parentNode.insertBefore(banner, bar);
      else home.insertBefore(banner, home.firstChild);
    }
    banner.innerHTML = '';
    var txt = document.createElement('span');
    txt.textContent = (navigator.onLine ? t('off_tab_saved') : t('off_offline_banner')) + ' — ' + fmtNum(savedCount()) + ' ' + t('off_saved_count');
    var acts = document.createElement('div');
    acts.className = 'off-b-acts';
    var tog = document.createElement('button');
    tog.type = 'button';
    tog.className = 'btn sm ' + (savedFilterOnly ? '' : 'light');
    tog.textContent = savedFilterOnly ? t('off_show_all') : t('off_show_saved_only');
    tog.addEventListener('click', function () {
      savedFilterOnly = !savedFilterOnly;
      applySavedFilter();
      updateOfflineBanner();
    });
    var mgr = document.createElement('button');
    mgr.type = 'button';
    mgr.className = 'btn sm light';
    mgr.textContent = t('off_modal_title');
    mgr.addEventListener('click', openModal);
    acts.appendChild(tog);
    acts.appendChild(mgr);
    banner.appendChild(txt);
    banner.appendChild(acts);
  }

  // ---- UI: Offline Library Modal ----
  function closeModal() {
    if (!modalEl) return;
    modalEl.remove();
    modalEl = null;
  }

  function renderModalHeaderStats() {
    if (!modalEl) return;
    var el = modalEl.querySelector('.off-stats');
    if (!el) return;
    el.innerHTML = '';
    var left = document.createElement('span');
    var tot = catalog ? catalog.totalBooks : savedCount();
    left.innerHTML = '<strong>' + fmtNum(savedCount()) + '</strong> / ' + fmtNum(tot) + ' ' + t('off_saved_count') + ' · <strong>' + fmtBytes(totalSavedBytes()) + '</strong>';
    el.appendChild(left);
    if (NATIVE || persisted) {
      var pill = document.createElement('span');
      pill.className = 'off-pill-tag';
      pill.textContent = NATIVE ? t('off_native_storage') : t('off_persist_storage');
      el.appendChild(pill);
    }
  }

  function updateProgressUI() {
    updateHeaderBtn();
    if (!modalEl) return;
    renderModalHeaderStats();
    var box = modalEl.querySelector('.off-prog-box');
    if (!box) return;
    if (!job.active) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    var pct = job.total ? Math.min(100, Math.round((job.done * 100) / job.total)) : 0;
    box.querySelector('.off-prog-lbl').textContent = job.label || t('off_saving');
    box.querySelector('.off-prog-cnt').textContent = fmtNum(job.done) + ' / ' + fmtNum(job.total) + ' (' + fmtNum(pct) + '%)';
    box.querySelector('.off-prog-bar i').style.width = pct + '%';
  }

  function renderModalBody() {
    if (!modalEl) return;
    renderModalHeaderStats();
    updateProgressUI();

    var errEl = modalEl.querySelector('.off-err');
    if (errEl) {
      errEl.hidden = !lastError;
      errEl.textContent = lastError;
    }

    var searchWrap = modalEl.querySelector('.off-search');
    var searchInp = modalEl.querySelector('.off-search input');
    var body = modalEl.querySelector('.vbody');
    var foot = modalEl.querySelector('.vfoot');
    body.innerHTML = '';
    foot.innerHTML = '';

    var tabs = modalEl.querySelectorAll('.off-tabs button');
    for (var ti = 0; ti < tabs.length; ti++) {
      tabs[ti].setAttribute('aria-selected', String(tabs[ti].dataset.tab === activeTab));
    }

    if (activeTab === 'saved' || activeTab === 'authors') {
      searchWrap.hidden = false;
      searchInp.placeholder = activeTab === 'saved' ? t('off_search_saved') : t('off_search_authors');
    } else {
      searchWrap.hidden = true;
    }

    if (!catalog) {
      var loading = document.createElement('p');
      loading.className = 'off-empty';
      loading.textContent = '…';
      body.appendChild(loading);
      loadCatalog().then(function () { renderModalBody(); }).catch(function () {
        loading.textContent = t('off_err_offline');
      });
      return;
    }

    var qn = norm(modalQuery);

    if (activeTab === 'saved') {
      var list = [];
      for (var i = 0; i < catalog.books.length; i++) {
        var b = catalog.books[i];
        if (!saved[b.s]) continue;
        var auName = catalog.authors[b.a] ? catalog.authors[b.a].n : '';
        if (qn && norm(b.t + ' ' + auName).indexOf(qn) === -1) continue;
        list.push(b);
      }
      if (!list.length) {
        var emp = document.createElement('p');
        emp.className = 'off-empty';
        emp.textContent = savedCount() === 0 ? t('off_empty') : t('no_results');
        body.appendChild(emp);
      } else {
        var ul = document.createElement('ul');
        ul.className = 'off-list';
        var lim = Math.min(list.length, 250);
        for (var j = 0; j < lim; j++) {
          (function (bk) {
            var li = document.createElement('li');
            var main = document.createElement('div');
            main.className = 'off-row-main';
            var a = document.createElement('a');
            a.className = 'off-row-title';
            a.href = '/' + bk.s + '/';
            a.textContent = bk.t;
            var sub = document.createElement('span');
            sub.className = 'off-row-sub';
            var au = catalog.authors[bk.a] ? catalog.authors[bk.a].n : '';
            sub.textContent = au + ' · ' + fmtBytes(estSize(bk.b || 0));
            main.appendChild(a);
            main.appendChild(sub);
            var del = document.createElement('button');
            del.type = 'button';
            del.className = 'vdel';
            del.textContent = '×';
            del.title = t('off_delete');
            del.setAttribute('aria-label', t('off_delete'));
            del.addEventListener('click', function () { removeSlugs([bk.s]); });
            li.appendChild(main);
            li.appendChild(del);
            ul.appendChild(li);
          })(list[j]);
        }
        body.appendChild(ul);
      }
      if (savedCount() > 0) {
        var clr = document.createElement('button');
        clr.type = 'button';
        clr.className = 'btn sm light';
        clr.textContent = t('off_clear_all');
        clr.addEventListener('click', function () {
          if (confirm(t('off_clear_confirm'))) clearAll();
        });
        foot.appendChild(clr);
      }
    } else if (activeTab === 'authors') {
      var ulA = document.createElement('ul');
      ulA.className = 'off-list';
      for (var ai = 0; ai < catalog.authors.length; ai++) {
        (function (au) {
          if (!au.books.length) return;
          if (qn && norm(au.n).indexOf(qn) === -1) return;
          var slugs = au.books.map(function (b) { return b.s; });
          var have = 0;
          var remBytes = 0;
          for (var k = 0; k < au.books.length; k++) {
            if (saved[au.books[k].s]) have++;
            else remBytes += (au.books[k].b || 0);
          }
          var allHave = have === slugs.length;
          var li = document.createElement('li');
          var main = document.createElement('div');
          main.className = 'off-row-main';
          var a = document.createElement('a');
          a.className = 'off-row-title';
          a.href = '/' + au.s + '/';
          a.textContent = au.n;
          var sub = document.createElement('span');
          sub.className = 'off-row-sub';
          sub.textContent = fmtNum(have) + ' / ' + fmtNum(slugs.length) + ' · ' + fmtBytes(estSize(au.bytes));
          main.appendChild(a);
          main.appendChild(sub);

          var acts = document.createElement('div');
          acts.className = 'off-row-acts';
          if (allHave) {
            var rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'btn sm light';
            rm.textContent = t('off_saved_badge');
            rm.title = t('off_delete');
            rm.addEventListener('click', function () { removeSlugs(slugs); });
            acts.appendChild(rm);
          } else {
            var dl = document.createElement('button');
            dl.type = 'button';
            dl.className = 'btn sm';
            dl.disabled = job.active;
            dl.textContent = t('off_download') + ' (' + fmtBytes(estSize(remBytes)) + ')';
            dl.addEventListener('click', function () { downloadSlugs(slugs, au.n, au.s); });
            acts.appendChild(dl);
            if (have > 0) {
              var rm2 = document.createElement('button');
              rm2.type = 'button';
              rm2.className = 'vdel';
              rm2.textContent = '×';
              rm2.title = t('off_delete');
              rm2.addEventListener('click', function () { removeSlugs(slugs); });
              acts.appendChild(rm2);
            }
          }
          li.appendChild(main);
          li.appendChild(acts);
          ulA.appendChild(li);
        })(catalog.authors[ai]);
      }
      body.appendChild(ulA);
    } else if (activeTab === 'sciences') {
      var bySci = [];
      for (var si = 0; si < catalog.sciences.length; si++) bySci.push({ name: catalog.sciences[si], books: [], bytes: 0 });
      for (var bi = 0; bi < catalog.books.length; bi++) {
        var bk2 = catalog.books[bi];
        if (bySci[bk2.c]) { bySci[bk2.c].books.push(bk2); bySci[bk2.c].bytes += (bk2.b || 0); }
      }
      var ulS = document.createElement('ul');
      ulS.className = 'off-list';
      for (var sj = 0; sj < bySci.length; sj++) {
        (function (sc) {
          if (!sc.books.length) return;
          var slugs = sc.books.map(function (b) { return b.s; });
          var have = 0, remBytes = 0;
          for (var k = 0; k < sc.books.length; k++) {
            if (saved[sc.books[k].s]) have++;
            else remBytes += (sc.books[k].b || 0);
          }
          var allHave = have === slugs.length;
          var li = document.createElement('li');
          var main = document.createElement('div');
          main.className = 'off-row-main';
          var title = document.createElement('span');
          title.className = 'off-row-title';
          title.textContent = sc.name;
          var sub = document.createElement('span');
          sub.className = 'off-row-sub';
          sub.textContent = fmtNum(have) + ' / ' + fmtNum(slugs.length) + ' · ' + fmtBytes(estSize(sc.bytes));
          main.appendChild(title);
          main.appendChild(sub);

          var acts = document.createElement('div');
          acts.className = 'off-row-acts';
          if (allHave) {
            var rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'btn sm light';
            rm.textContent = t('off_saved_badge');
            rm.title = t('off_delete');
            rm.addEventListener('click', function () { removeSlugs(slugs); });
            acts.appendChild(rm);
          } else {
            var dl = document.createElement('button');
            dl.type = 'button';
            dl.className = 'btn sm';
            dl.disabled = job.active;
            dl.textContent = t('off_download') + ' (' + fmtBytes(estSize(remBytes)) + ')';
            dl.addEventListener('click', function () { downloadSlugs(slugs, sc.name); });
            acts.appendChild(dl);
            if (have > 0) {
              var rm2 = document.createElement('button');
              rm2.type = 'button';
              rm2.className = 'vdel';
              rm2.textContent = '×';
              rm2.title = t('off_delete');
              rm2.addEventListener('click', function () { removeSlugs(slugs); });
              acts.appendChild(rm2);
            }
          }
          li.appendChild(main);
          li.appendChild(acts);
          ulS.appendChild(li);
        })(bySci[sj]);
      }
      body.appendChild(ulS);
    } else if (activeTab === 'all') {
      var allSlugs = catalog.books.map(function (b) { return b.s; });
      var remSlugs = [], remBytesAll = 0, totalBytesAll = 0;
      for (var ak = 0; ak < catalog.books.length; ak++) {
        var bka = catalog.books[ak];
        totalBytesAll += (bka.b || 0);
        if (!saved[bka.s]) { remSlugs.push(bka.s); remBytesAll += (bka.b || 0); }
      }
      var card = document.createElement('div');
      card.className = 'off-all-card';
      var h4 = document.createElement('h4');
      h4.textContent = t('off_all_title');
      var desc = document.createElement('p');
      desc.textContent = NATIVE ? t('off_all_desc_app') : t('off_all_desc_web');
      var meta = document.createElement('div');
      meta.className = 'off-all-meta';
      meta.textContent = fmtNum(savedCount()) + ' / ' + fmtNum(allSlugs.length) + ' · ~' + fmtBytes(estSize(totalBytesAll));
      card.appendChild(h4);
      card.appendChild(desc);
      card.appendChild(meta);
      var br = document.createElement('div');
      if (remSlugs.length === 0) {
        var doneEl = document.createElement('p');
        doneEl.style.color = 'var(--quran)';
        doneEl.style.fontWeight = '700';
        doneEl.textContent = t('off_all_done');
        br.appendChild(doneEl);
      } else {
        var go = document.createElement('button');
        go.type = 'button';
        go.className = 'btn';
        go.disabled = job.active;
        go.textContent = t('off_all_start') + ' (' + fmtNum(remSlugs.length) + ' · ~' + fmtBytes(estSize(remBytesAll)) + ')';
        go.addEventListener('click', function () { downloadSlugs(remSlugs, t('off_all_title')); });
        br.appendChild(go);
      }
      card.appendChild(br);
      body.appendChild(card);
    }

    if (deferredInstall && !NATIVE) {
      var inst = document.createElement('button');
      inst.type = 'button';
      inst.className = 'btn sm';
      inst.textContent = t('off_install_app');
      inst.addEventListener('click', function () {
        deferredInstall.prompt();
        deferredInstall.userChoice.then(function () { deferredInstall = null; renderModalBody(); }).catch(function () {});
      });
      foot.appendChild(inst);
    }
  }

  function openModal() {
    document.dispatchEvent(new CustomEvent('km:pop', { detail: 'offline' }));
    if (modalEl) { renderModalBody(); return; }
    modalEl = document.createElement('div');
    modalEl.id = 'offline-modal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', t('off_modal_title'));

    var back = document.createElement('div');
    back.className = 'vback';
    back.addEventListener('click', closeModal);

    var card = document.createElement('div');
    card.className = 'vcard';

    var hdr = document.createElement('div');
    hdr.className = 'vhdr';
    var h3 = document.createElement('h3');
    h3.textContent = t('off_modal_title');
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'x';
    x.textContent = '×';
    x.setAttribute('aria-label', 'Close');
    x.addEventListener('click', closeModal);
    hdr.appendChild(h3);
    hdr.appendChild(x);

    var stats = document.createElement('div');
    stats.className = 'off-stats';

    var prog = document.createElement('div');
    prog.className = 'off-prog-box';
    prog.hidden = !job.active;
    var ptop = document.createElement('div');
    ptop.className = 'off-prog-top';
    var plbl = document.createElement('strong');
    plbl.className = 'off-prog-lbl';
    var pcnt = document.createElement('span');
    pcnt.className = 'off-prog-cnt';
    var pstop = document.createElement('button');
    pstop.type = 'button';
    pstop.className = 'btn sm light';
    pstop.textContent = t('off_stop');
    pstop.addEventListener('click', cancelDownload);
    ptop.appendChild(plbl);
    ptop.appendChild(pcnt);
    ptop.appendChild(pstop);
    var pbar = document.createElement('div');
    pbar.className = 'off-prog-bar';
    pbar.innerHTML = '<i></i>';
    prog.appendChild(ptop);
    prog.appendChild(pbar);

    var err = document.createElement('div');
    err.className = 'off-err';
    err.hidden = true;

    var tabs = document.createElement('div');
    tabs.className = 'off-tabs';
    tabs.setAttribute('role', 'tablist');
    [
      ['saved', 'off_tab_saved'],
      ['authors', 'off_tab_authors'],
      ['sciences', 'off_tab_sciences'],
      ['all', 'off_tab_all']
    ].forEach(function (pair) {
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.tab = pair[0];
      b.setAttribute('role', 'tab');
      b.textContent = t(pair[1]);
      b.addEventListener('click', function () {
        activeTab = pair[0];
        modalQuery = '';
        var inp = modalEl.querySelector('.off-search input');
        if (inp) inp.value = '';
        renderModalBody();
      });
      tabs.appendChild(b);
    });

    var swrap = document.createElement('div');
    swrap.className = 'off-search';
    var sinp = document.createElement('input');
    sinp.type = 'search';
    sinp.autocomplete = 'off';
    sinp.addEventListener('input', function () {
      modalQuery = sinp.value;
      renderModalBody();
    });
    swrap.appendChild(sinp);

    var body = document.createElement('div');
    body.className = 'vbody';

    var foot = document.createElement('div');
    foot.className = 'vfoot';

    card.appendChild(hdr);
    card.appendChild(stats);
    card.appendChild(prog);
    card.appendChild(err);
    card.appendChild(tabs);
    card.appendChild(swrap);
    card.appendChild(body);
    card.appendChild(foot);
    modalEl.appendChild(back);
    modalEl.appendChild(card);
    document.body.appendChild(modalEl);

    renderModalBody();
  }

  function updateAllUI() {
    updateHeaderBtn();
    updateBookBtn();
    updateAuthorBar();
    updateListMarks();
    updateOfflineBanner();
    if (modalEl) renderModalBody();
  }

  // Native Android APK callback hook
  window.__kmNativeEvent = function (type, payload) {
    if (type === 'status' || type === 'done') {
      syncFromNative();
      if (type === 'done' && payload && payload.error) lastError = payload.error;
      updateAllUI();
    } else if (type === 'progress' && payload) {
      job = {
        active: true,
        label: payload.label || job.label,
        done: payload.done || 0,
        total: payload.total || 0,
        failed: payload.failed || 0
      };
      if (payload.savedSlug) {
        saved[payload.savedSlug] = { b: 0, t: Date.now() };
      }
      if (typeof payload.totalBytes === 'number') nativeTotalBytes = payload.totalBytes;
      updateProgressUI();
    } else if (type === 'error' && payload) {
      lastError = payload.message || t('off_err_offline');
      syncFromNative();
      updateAllUI();
    }
  };

  // Android back-button handler: closes open modals/drawers before navigating back
  window.__kmHandleBack = function () {
    if (modalEl) { closeModal(); return true; }
    var vm = document.getElementById('vocab-modal') || document.getElementById('quote-modal');
    if (vm) { vm.remove(); return true; }
    var fb = document.getElementById('findbar');
    if (fb && !fb.hidden) {
      var fx = fb.querySelector('.x');
      if (fx) fx.click();
      return true;
    }
    var toc = document.getElementById('toc');
    if (toc && !toc.hidden) {
      var tb = document.getElementById('toc-back');
      if (tb) tb.click();
      return true;
    }
    var fp = document.getElementById('font-pop');
    if (fp) { document.body.click(); return true; }
    return false;
  };

  window.KM_OFFLINE = {
    open: openModal,
    isSaved: function (slug) { return !!saved[slug]; },
    download: downloadSlugs,
    remove: removeSlugs,
    clearAll: clearAll,
    isNative: function () { return !!NATIVE; }
  };

  // Register Service Worker in browsers (skipped in native Android APK)
  if (!NATIVE && 'serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstall = e;
    if (modalEl) renderModalBody();
  });

  window.addEventListener('online', function () { updateHeaderBtn(); updateOfflineBanner(); });
  window.addEventListener('offline', function () { updateHeaderBtn(); updateOfflineBanner(); });

  function init() {
    if (NATIVE) {
      syncFromNative();
    } else {
      loadLocalMeta();
      if (navigator.storage && navigator.storage.persisted) {
        navigator.storage.persisted().then(function (ok) { persisted = !!ok; }).catch(function () {});
      }
      reconcileBrowserCache().then(updateAllUI);
    }

    var btn = document.getElementById('offline-btn');
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (modalEl) closeModal(); else openModal();
      });
    }

    document.addEventListener('km:pop', function (e) { if (e.detail !== 'offline') closeModal(); });
    document.addEventListener('km:lang', function () {
      updateAllUI();
      if (modalEl) {
        var wasOpen = true;
        closeModal();
        if (wasOpen) openModal();
      }
    });
    document.addEventListener('km:view', function () { setTimeout(function () { updateListMarks(); }, 50); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modalEl) closeModal(); });
    if (window.KM_CATALOG && window.KM_CATALOG.decorate) {
      window.KM_CATALOG.decorate(updateListMarks);
    }

    updateAllUI();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
