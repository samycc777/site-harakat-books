(() => {
  if (
    /\/(admin|inbox|private|review|transfer|preview)([-/]|$)/i.test(location.pathname) ||
    document.querySelector("#archive-study")
  )
    return;
  const main = document.querySelector("main") || document.querySelector("article");
  if (!main) return;
  const lang = document.documentElement.lang.split("-")[0];
  const strings = {
    en: "Resume|Share time|Save time|Bookmarks|Speed|Back|Forward|Download|Play|Remove|Copied|Next|Previous|Playlist|Study tools|Close|Save page|My library|Selected passage|Personal note|Save|Print|Search this page|Show answer|Test yourself|No saved items|Saved on this device|Storage unavailable|Export notes|Reading size|Reset|Reference|Copy|Mark complete|Completed|Study plan|Lessons per day|Days remaining|Repeat|Compare PDF|Print notes|Topic|Review|Show passage|Save selection|Select a passage first|Save for review|Today|Low data|Text only|Clear|Open source",
    fr: "Reprendre|Partager ce moment|Ajouter un repère|Repères|Vitesse|Reculer|Avancer|Télécharger|Lire|Supprimer|Copié|Suivant|Précédent|Liste de lecture|Outils d’étude|Fermer|Enregistrer la page|Ma bibliothèque|Extrait sélectionné|Note personnelle|Enregistrer|Imprimer|Rechercher dans la page|Afficher la réponse|Réviser|Aucun élément enregistré|Enregistré sur cet appareil|Stockage indisponible|Exporter les notes|Taille du texte|Réinitialiser|Référence|Copier|Marquer comme terminé|Terminé|Programme|Leçons par jour|Jours restants|Répéter|Comparer avec le PDF|Imprimer les notes|Thème|Révision|Afficher le passage|Enregistrer la sélection|Sélectionnez un passage|À réviser|Aujourd’hui|Économiser les données|Texte seul|Effacer|Ouvrir la source",
    ar: "متابعة|مشاركة الوقت|حفظ الموضع|العلامات|السرعة|رجوع|تقديم|تحميل|تشغيل|حذف|تم النسخ|التالي|السابق|قائمة التشغيل|أدوات الدراسة|إغلاق|حفظ الصفحة|مكتبتي|النص المختار|ملاحظة شخصية|حفظ|طباعة|بحث في الصفحة|إظهار الجواب|اختبر نفسك|لا توجد محفوظات|تم الحفظ على هذا الجهاز|تعذر الحفظ|تصدير الملاحظات|حجم الخط|إعادة ضبط|المصدر|نسخ|إتمام الدرس|تم الإنجاز|خطة الدراسة|عدد الدروس في اليوم|الأيام المتبقية|تكرار|مقارنة مع ملف PDF|طباعة الملاحظات|الموضوع|مراجعة|عرض النص|حفظ النص المختار|اختر نصا أولا|حفظ للمراجعة|اليوم|توفير البيانات|النص فقط|مسح|فتح المصدر",
  };
  const t = (strings[lang] || strings.en).split("|");
  window.ArchiveLabels = Object.fromEntries(
    "resume share bookmark bookmarks speed back forward download play remove copied next previous playlist"
      .split(" ")
      .map((k, i) => [k, t[i]]),
  );
  const el = (tag, text, parent) => {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (parent) parent.append(n);
    return n;
  };
  const btn = (parent, text, fn) => {
    const n = el("button", text, parent);
    n.type = "button";
    n.onclick = fn;
    return n;
  };
  const norm = (s) =>
    s
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\p{M}ـ]/gu, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/[٠-٩۰-۹]/g, (c) => c.charCodeAt(0) % 16)
      .replace(/\s+/g, " ")
      .trim();
  const read = (key, d) => {
    try {
      return JSON.parse(localStorage.getItem("study:v1:" + key)) ?? d;
    } catch {
      return d;
    }
  };
  const write = (key, v) => {
    try {
      localStorage.setItem("study:v1:" + key, JSON.stringify(v));
      return true;
    } catch {
      status.textContent = t[27];
      return false;
    }
  };
  const path = location.pathname,
    title = document.title,
    url = location.origin + path;
  const dialog = el("dialog", null, document.body);
  dialog.id = "archive-study";
  dialog.lang = strings[lang] ? lang : "en";
  dialog.dir = dialog.lang === "ar" ? "rtl" : "ltr";
  dialog.setAttribute("aria-label", t[14]);
  const head = el("header", null, dialog);
  el("strong", t[14], head);
  btn(head, t[15], () => dialog.close());
  const tabs = el("nav", null, dialog),
    status = el("div", "", dialog),
    body = el("div", null, dialog);
  status.setAttribute("role", "status");
  let quote = "";
  function open(view) {
    dialog.querySelectorAll("audio").forEach((a) => a.pause());
    if (!dialog.open) {
      const sel = getSelection();
      quote = main.contains(sel.anchorNode) ? sel.toString().trim().slice(0, 6000) : "";
      dialog.showModal();
    }
    body.replaceChildren();
    status.textContent = "";
    view();
    dialog.scrollTop = 0;
  }
  const launch = btn(null, t[14], () => open(editor));
  launch.id = "archive-launch";
  const host = [...document.querySelectorAll("footer")]
    .reverse()
    .find((f) => !f.closest("article,aside,[hidden],dialog") && f.getClientRects().length);
  (host || main).append(launch);
  document.addEventListener("keydown", (e) => {
    if (e.altKey && e.shiftKey && e.code === "KeyS") {
      e.preventDefault();
      open(editor);
    }
  });
  const quick = btn(document.body, t[44], () => open(editor));
  quick.id = "archive-quick";
  quick.hidden = true;
  document.addEventListener("selectionchange", () => {
    const s = getSelection();
    quick.hidden =
      dialog.open || s.isCollapsed || !main.contains(s.anchorNode) || !main.contains(s.focusNode);
  });
  quick.addEventListener("mousedown", (e) => e.preventDefault());
  dialog.addEventListener("close", () => {
    quick.hidden = true;
  });
  dialog.addEventListener("close", () => dialog.querySelectorAll("audio").forEach((a) => a.pause()));
  const notes = () => read("notes", []);
  function field(label, tag = "input") {
    const wrap = el("label", label, body),
      input = el(tag, null, wrap);
    input.dir = "auto";
    return input;
  }
  function editor() {
    el("h3", title, body);
    if (quote) el("blockquote", quote, body);
    const topic = field(t[41]),
      note = field(t[19], "textarea");
    btn(body, quote ? t[44] : t[16], () => {
      const list = notes(),
        item = {
          url,
          title,
          quote,
          topic: topic.value.trim(),
          note: note.value.trim(),
          date: new Date().toISOString(),
        };
      if (!list.some((x) => ["url", "quote", "topic", "note"].every((k) => x[k] === item[k])))
        list.unshift(item);
      if (write("notes", list)) {
        open(library);
        status.textContent = t[26];
      }
    });
    const citation = () => [quote, title, url].filter(Boolean).join("\n");
    btn(body, t[32] + " · " + t[31], async () => {
      try {
        await navigator.clipboard.writeText(citation());
        status.textContent = t[10];
      } catch {
        field(t[32], "textarea").value = citation();
      }
    });
    btn(body, t[21], () => {
      dialog.close();
      window.print();
    });
    const pdf = main.querySelector("[data-orig-pdf]") || main.querySelector('a[href*=".pdf"]');
    if (pdf && pdf.origin === location.origin)
      btn(body, t[39], () => {
        open(() => {
          const link = el("a", t[51], body);
          link.href = pdf.href;
          link.target = "_blank";
          link.rel = "noopener";
          const columns = el("div", null, body);
          columns.className = "study-columns";
          const reading = el("section", null, columns);
          if (quote) el("blockquote", quote, reading);
          const article = main.querySelector("article.text") || main;
          const blocks = article.querySelectorAll("p,h2,h3,li");
          let i = 0;
          const more = btn(body, t[11], () => {
            for (const end = Math.min(i + 60, blocks.length); i < end; i++)
              el("p", blocks[i].textContent, reading);
            more.hidden = i >= blocks.length;
          });
          more.click();
          if (!blocks.length) el("p", article.textContent, reading);
          const frame = el("iframe", null, columns);
          frame.title = t[39];
          frame.src = pdf.href;
        });
      });
    const size = field(t[29]);
    size.type = "range";
    size.min = 85;
    size.max = 160;
    size.step = 5;
    size.value = read("size", 100);
    size.oninput = () => {
      resize(+size.value);
      write("size", +size.value);
    };
    btn(body, t[30], () => {
      size.value = 100;
      size.oninput();
    });
    const low = field(t[48]);
    low.type = "checkbox";
    low.checked = read("low", false);
    low.onchange = () => {
      write("low", low.checked);
      lowData();
    };
  }
  function resize(n) {
    if (n >= 85 && n <= 160) n === 100 ? main.style.removeProperty("zoom") : (main.style.zoom = n + "%");
  }
  function lowData() {
    if (read("low", false))
      main.querySelectorAll("audio,video").forEach((m) => {
        if (m.paused) m.preload = "none";
      });
  }
  resize(read("size", 100));
  lowData();
  function library() {
    const list = notes();
    if (!list.length) {
      el("p", t[25], body);
      return;
    }
    const query = field(t[41]);
    btn(body, t[28], () => {
      const link = el("a");
      link.download = "study-notes.txt";
      link.href = URL.createObjectURL(
        new Blob(
          [
            filtered()
              .map((x) => [x.topic, x.quote, x.note, x.title, x.url, x.date].filter(Boolean).join("\n"))
              .join("\n\n"),
          ],
          { type: "text/plain" },
        ),
      );
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    });
    btn(body, t[40], () => {
      document.body.classList.add("archive-print");
      window.print();
      document.body.classList.remove("archive-print");
    });
    const rows = el("section", null, body);
    const filtered = () =>
      list.filter((x) => norm([x.topic, x.title, x.quote, x.note].join(" ")).includes(norm(query.value)));
    function draw() {
      rows.replaceChildren();
      for (const x of filtered()) {
        const r = el("article", null, rows);
        if (x.topic) el("strong", x.topic, r);
        if (x.note) el("p", x.note, r);
        if (x.quote) {
          const d = el("details", null, r);
          el("summary", t[43], d);
          el("blockquote", x.quote, d);
          d.open = true;
        }
        const a = el("a", x.title, r);
        const u = new URL(x.url, location.href);
        if (u.origin === location.origin && /^https?:$/.test(u.protocol)) a.href = u.href;
        btn(r, t[9], () => {
          if (
            write(
              "notes",
              notes().filter((v) => v.date !== x.date),
            )
          )
            open(library);
        });
      }
    }
    query.oninput = draw;
    draw();
  }
  function search() {
    const q = field(t[22]),
      results = el("section", null, body);
    q.focus();
    const blocks = [...main.querySelectorAll("p,li,h1,h2,h3,h4,blockquote,summary,tr,figcaption")]
      .filter((n) => !n.querySelector("p,li,tr"))
      .map((n) => [n, norm(n.textContent)]);
    q.oninput = () => {
      results.replaceChildren();
      const term = norm(q.value);
      if (!term) return;
      const hits = blocks.filter(([, s]) => s.includes(term));
      el("strong", String(hits.length), results);
      for (const [n] of hits.slice(0, 80))
        btn(results, n.textContent.trim().slice(0, 155), () => {
          dialog.close();
          for (let p = n; p; p = p.parentElement) if (p.tagName === "DETAILS") p.open = true;
          n.scrollIntoView({ block: "center" });
          n.animate([{ backgroundColor: "#ffd96f" }, { backgroundColor: "transparent" }], 1800);
        });
    };
  }
  function review() {
    const cards = notes().filter((x) => x.quote);
    if (!cards.length) {
      el("p", t[45], body);
      return;
    }
    let i = 0;
    function show() {
      body.replaceChildren();
      const x = cards[i];
      el("strong", i + 1 + " / " + cards.length, body);
      el("p", x.note || x.title, body);
      const words = x.quote.split(/\s+/),
        hidden = el("blockquote", words.map((s, j) => (j % 3 === 0 ? "……" : s)).join(" "), body);
      btn(body, t[23], () => (hidden.textContent = x.quote));
      btn(body, t[11], () => {
        i = (i + 1) % cards.length;
        show();
      });
    }
    show();
  }
  for (const [i, f] of [
    [20, editor],
    [17, library],
    [22, search],
    [42, review],
  ])
    btn(tabs, t[i], () => open(f));
  const lessons = [
    ...main.querySelectorAll(".row.lesson, [data-lesson-id], .player:has(audio), .lesson-list li"),
  ];
  if (lessons.length)
    btn(tabs, t[35], () =>
      open(() => {
        const daily = field(t[36]);
        daily.type = "number";
        daily.min = 1;
        daily.value = read("daily", 2);
        const progress = el("p", "", body),
          done = new Set(read("done:" + path, []));
        const update = () => {
          const count = Math.max(1, Math.floor(+daily.value) || 1);
          write("daily", count);
          const left = lessons.filter(
            (n) =>
              !done.has(n.dataset.src || n.dataset.lessonId || n.id || n.textContent.trim().slice(0, 150)),
          ).length;
          progress.textContent =
            lessons.length - left + " / " + lessons.length + " · " + t[37] + " " + Math.ceil(left / count);
        };
        daily.onchange = update;
        lessons.forEach((n, i) => {
          const id = n.dataset.src || n.dataset.lessonId || n.id || n.textContent.trim().slice(0, 150);
          const box = field(
            i + 1 + " · " + (n.querySelector(".row-title,.ptrack,h1") || n).textContent.trim().slice(0, 95),
          );
          box.type = "checkbox";
          box.checked = done.has(id);
          box.onchange = () => {
            box.checked ? done.add(id) : done.delete(id);
            write("done:" + path, [...done]);
            update();
          };
        });
        update();
      }),
    );
  main.querySelectorAll("article.dua").forEach((n) => {
    const text = n.querySelector(".d-text"),
      acts = n.querySelector(".d-acts");
    if (!text || !acts) return;
    let count = 0;
    const counter = btn(acts, t[38] + " 0", () => (counter.textContent = t[38] + " " + ++count));
    counter.className = "act";
    btn(acts, t[30], () => {
      count = 0;
      counter.textContent = t[38] + " 0";
    }).className = "act";
    const test = btn(acts, t[24], () => {
      text.hidden = !text.hidden;
      test.textContent = text.hidden ? t[23] : t[24];
    });
    test.className = "act";
  });
  const appendTo = (parent, tag, text) => el(tag, text, parent);
  const label = (ar, en, fr) => (lang === "ar" ? ar : lang === "fr" ? fr : en);
  const chapterText = (root) =>
    [...root.querySelectorAll("h1,h2,h3,h4,p,li,blockquote")]
      .filter(
        (n) =>
          !n.querySelector("li,p,blockquote") &&
          !n.closest("nav,aside,footer,form,dialog,.archive-audio-tools"),
      )
      .map((n) => n.textContent.trim())
      .filter(Boolean);
  const saveFile = (name, text) => {
    const a = el("a");
    a.download = name;
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  const alt = [...document.querySelectorAll('link[hreflang]:not([hreflang="x-default"]),a.lang-link[lang]')]
    .filter((a) => a.origin === location.origin || new URL(a.href).origin === location.origin)
    .filter((a) => (a.hreflang || a.lang) !== lang);
  if (alt.length)
    btn(tabs, label("مقارنة اللغات", "Compare languages", "Comparer les langues"), () =>
      open(() => {
        const sel = field(label("اللغة", "Language", "Langue"), "select");
        const names = new Intl.DisplayNames([dialog.lang], { type: "language" });
        for (const a of alt) {
          const code = a.hreflang || a.lang;
          appendTo(sel, "option", names.of(code)).value = a.href;
        }
        const filter = field(t[22]),
          columns = el("section", null, body);
        columns.className = "study-columns";
        function paint(dest, lines) {
          dest.replaceChildren();
          for (const line of lines)
            if (norm(line).includes(norm(filter.value))) appendTo(dest, "p", line).dir = "auto";
        }
        const left = el("section", null, columns),
          right = el("section", null, columns),
          original = chapterText(main);
        let translation = [];
        filter.oninput = () => {
          paint(left, original);
          paint(right, translation);
        };
        sel.onchange = async () => {
          const address = sel.value;
          translation = [];
          filter.oninput();
          right.textContent = "…";
          try {
            const response = await fetch(address, { mode: "same-origin", redirect: "error" });
            if (!response.ok) throw Error();
            const html = new DOMParser().parseFromString(await response.text(), "text/html");
            if (sel.value !== address) return;
            translation = chapterText(html.querySelector("main"));
            filter.oninput();
          } catch {
            right.replaceChildren();
            appendTo(right, "a", t[51]).href = address;
          }
        };
        sel.onchange();
      }),
    );
  const links = [...main.querySelectorAll("a[href]")].filter(
    (a) => /^https?:$/.test(a.protocol) && a.textContent.trim() && a.origin !== location.origin,
  );
  if (links.length)
    btn(tabs, label("المصادر الخارجية", "External sources", "Sources externes"), () =>
      open(() => {
        const unique = new Map(links.map((a) => [a.href, a.textContent.trim()]));
        const q = field(t[22]),
          list = el("section", null, body);
        q.oninput = () => {
          list.replaceChildren();
          for (const [href, name] of unique) {
            if (!norm(name + " " + href).includes(norm(q.value))) continue;
            const r = el("article", null, list),
              a = appendTo(r, "a", name);
            a.href = href;
            a.rel = "noopener noreferrer";
            a.target = "_blank";
            appendTo(r, "p", new URL(href).hostname);
          }
        };
        q.oninput();
      }),
    );
  const pageTracks = () => [
    ...new Set(
      [...main.querySelectorAll("audio[src],audio source[src],.row.lesson[data-src],a[href]")]
        .map((a) => a.dataset.file || a.dataset.src || a.src || a.href)
        .filter(Boolean)
        .map((u) => new URL(u, location.href))
        .filter((u) => /^https?:$/.test(u.protocol) && /\.(mp3|opus|ogg|m4a|webm|wav|aac)$/i.test(u.pathname))
        .map((u) => u.href),
    ),
  ];
  if (main.querySelector('audio,.lesson[data-src],a[href*=".mp3"]'))
    btn(tabs, t[13], () =>
      open(() => {
        const tracks = pageTracks();
        if (!tracks.length) {
          el(
            "p",
            label("لا توجد روابط صوتية مباشرة", "No direct audio links", "Aucun lien audio direct"),
            body,
          );
          return;
        }
        btn(body, t[7] + " · M3U8", () => saveFile("playlist.m3u8", "#EXTM3U\n" + tracks.join("\n")));
        const player = el("audio", null, body);
        player.controls = true;
        player.preload = "none";
        let index = -1;
        const play = (i) => {
          index = i;
          player.src = tracks[i];
          player.play().catch(() => {});
          status.textContent = i + 1 + " / " + tracks.length;
        };
        player.onended = () => {
          if (index + 1 < tracks.length) play(index + 1);
        };
        dialog.addEventListener("close", () => player.pause(), { once: true });
        tracks.forEach((u, i) => {
          const item = el("article", null, body);
          let name = new URL(u).pathname.split("/").pop();
          try {
            name = decodeURIComponent(name);
          } catch {}
          btn(item, i + 1 + " · " + name, () => play(i));
          appendTo(item, "a", t[7]).href = u;
        });
      }),
    );
  btn(tabs, t[49], () =>
    open(() => {
      const lines = chapterText(main);
      btn(body, t[7] + " · TXT", () => saveFile("reading.txt", [title, url, ...lines].join("\n\n")));
      const q = field(t[22]),
        content = el("section", null, body);
      let limit = 60;
      const more = btn(body, t[11], () => {
        limit += 60;
        draw();
      });
      function draw() {
        content.replaceChildren();
        const term = norm(q.value);
        let n = 0;
        for (const line of lines) {
          if (term && !norm(line).includes(term)) continue;
          if (++n > limit) break;
          appendTo(content, "p", line).dir = "auto";
        }
        more.hidden = n <= limit;
      }
      q.oninput = () => {
        limit = 60;
        draw();
      };
      draw();
    }),
  );
  if (!main.matches(".read,.reading-container") && !main.querySelector("form input[type=password]")) {
    const posKey = "scroll:" + path;
    const previous = read(posKey, 0);
    if (previous > 400 && !location.hash) {
      const resume = btn(null, label("متابعة القراءة", "Continue reading", "Reprendre la lecture"), () => {
        window.scrollTo({ top: previous, behavior: "instant" });
        resume.remove();
      });
      resume.id = "archive-read";
      main.prepend(resume);
    }
    let touched = false;
    addEventListener(
      "scroll",
      () => {
        touched = true;
      },
      { passive: true },
    );
    addEventListener("pagehide", () => {
      if (touched)
        write(
          posKey,
          scrollY + innerHeight >= document.documentElement.scrollHeight - 60 ? 0 : Math.round(scrollY),
        );
    });
  }
  const dated = [...main.querySelectorAll("time[datetime]")].filter((n) =>
    /^\d{4}-\d\d-\d\d/.test(n.dateTime),
  );
  if (dated.length > 1)
    btn(tabs, label("التسلسل الزمني", "Timeline", "Chronologie"), () =>
      open(() => {
        const newest = field(label("الأحدث أولا", "Newest first", "Plus récents en premier"));
        newest.type = "checkbox";
        const section = el("section", null, body);
        newest.onchange = () => {
          section.replaceChildren();
          dated.sort((a, b) => (newest.checked ? -1 : 1) * a.dateTime.localeCompare(b.dateTime));
          for (const n of dated) {
            const parent = n.closest("article,li,section") || n.parentElement;
            const row = el("article", null, section);
            el("strong", n.dateTime.slice(0, 10), row);
            btn(row, (parent.querySelector("h2,h3,h4,a") || parent).textContent.trim().slice(0, 140), () => {
              dialog.close();
              n.scrollIntoView({ block: "center" });
            });
          }
        };
        newest.onchange();
      }),
    );
})();

(() => {
  const labels = window.ArchiveLabels;
  if (!labels) return;

  const rates = [0.75, 1, 1.25, 1.5, 1.75, 2];
  const options = new URL(location.href).searchParams;
  const linkedTrack = options.get("track");
  const linkedTime = options.get("t");
  const metadata = HTMLMediaElement.HAVE_METADATA;
  const controls = "audio[controls]:not([data-archive-audio-ignore]):not([data-plain])";

  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function write(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {}
  }

  function clock(seconds) {
    const whole = Math.floor(seconds);
    const hours = Math.floor(whole / 3600);
    const minutes = Math.floor(whole / 60) % 60;
    const remainder = String(whole % 60).padStart(2, "0");
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${remainder}` : `${minutes}:${remainder}`;
  }

  function sourceOf(audio) {
    return audio.getAttribute("src") || [...audio.querySelectorAll("source[src]")].at(-1)?.src;
  }

  function identityOf(audio) {
    try {
      return (
        audio.dataset.id ||
        audio.dataset.resume ||
        (sourceOf(audio) && new URL(sourceOf(audio), location.href).pathname)
      );
    } catch {
      return undefined;
    }
  }

  function legacyKey(audio, id) {
    return !audio.dataset.id && audio.dataset.resume ? `resume:${id}` : `pos:${id}`;
  }

  function button(label, action) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.addEventListener("click", action);
    return element;
  }

  function start() {
    const players = [...document.querySelectorAll(controls)].filter(identityOf);
    for (const audio of players) enhance(audio, players);
  }

  function enhance(audio, players) {
    if (audio.dataset.archiveAudioReady !== undefined) return;
    audio.dataset.archiveAudioReady = "";
    let id;
    let pending;
    let lastSaved = 0;
    let lastPosition;
    let marks = [];

    const tools = document.createElement("div");
    tools.className = "archive-audio-tools";
    const actions = document.createElement("div");
    actions.className = "archive-audio-actions";
    tools.append(actions);

    const positionKey = () => `archive-audio:position:${id}`;
    const marksKey = () => `archive-audio:bookmarks:${id}`;

    function applySeek() {
      if (pending === undefined || audio.readyState < metadata || id !== identityOf(audio)) return;
      const time = Math.max(0, Math.min(pending, audio.duration || Infinity));
      try {
        audio.currentTime = time;
        pending = undefined;
      } catch {}
    }

    function seek(time, requestMetadata = true) {
      pending = time;
      if (requestMetadata && audio.readyState < metadata) audio.preload = "metadata";
      applySeek();
    }

    const resume = button(labels.resume, () => seek(lastPosition));
    const back = button(`${labels.back} −15`, () => seek((pending ?? audio.currentTime) - 15));
    const forward = button(`${labels.forward} +15`, () => seek((pending ?? audio.currentTime) + 15));

    const shareUrl = document.createElement("input");
    shareUrl.type = "url";
    shareUrl.className = "archive-audio-share-url";
    shareUrl.readOnly = true;
    shareUrl.hidden = true;
    shareUrl.setAttribute("aria-label", labels.share);
    const share = button(labels.share, async () => {
      const url = new URL(location.href);
      url.searchParams.set("track", id);
      url.searchParams.set("t", String(Math.floor(Math.max(0, pending ?? audio.currentTime))));
      try {
        await navigator.clipboard.writeText(url.href);
        share.textContent = labels.copied;
        setTimeout(() => {
          share.textContent = labels.share;
        }, 1600);
      } catch {
        shareUrl.value = url.href;
        shareUrl.hidden = false;
        shareUrl.focus();
        shareUrl.select();
      }
    });

    const bookmarks = document.createElement("details");
    bookmarks.className = "archive-audio-bookmarks";
    const summary = document.createElement("summary");
    summary.textContent = labels.bookmarks;
    const list = document.createElement("ul");
    bookmarks.append(summary, list);

    function paintMarks() {
      list.replaceChildren();
      bookmarks.hidden = marks.length === 0;
      for (const time of marks) {
        const item = document.createElement("li");
        const playMark = button(clock(time), () => seek(time));
        playMark.setAttribute("aria-label", `${labels.play} ${clock(time)}`);
        const remove = button(labels.remove, () => {
          marks = marks.filter((mark) => mark !== time);
          write(marksKey(), marks.length ? JSON.stringify(marks) : null);
          paintMarks();
          (list.querySelector("button") || bookmark).focus();
        });
        remove.setAttribute("aria-label", `${labels.remove} ${clock(time)}`);
        item.append(playMark, remove);
        list.append(item);
      }
    }

    const bookmark = button(labels.bookmark, () => {
      const time = Math.floor(Math.max(0, pending ?? audio.currentTime));
      if (!marks.includes(time)) {
        marks = [...marks, time].sort((a, b) => a - b);
        write(marksKey(), JSON.stringify(marks));
        paintMarks();
      }
      bookmarks.open = true;
    });

    actions.append(resume, back, forward, share, bookmark);
    if (!audio.parentElement.querySelector(".rate")) {
      const speed = document.createElement("select");
      speed.setAttribute("aria-label", labels.speed);
      for (const rate of rates) {
        const option = document.createElement("option");
        option.value = rate;
        option.textContent = `${rate}×`;
        speed.append(option);
      }
      const changeRate = () => {
        speed.value = String(audio.playbackRate);
      };
      changeRate();
      audio.addEventListener("ratechange", changeRate);
      speed.addEventListener("change", () => {
        audio.defaultPlaybackRate = audio.playbackRate = Number(speed.value);
      });
      actions.append(speed);
    }

    const download = document.createElement("a");
    download.textContent = labels.download;
    download.download = "";
    actions.append(download);

    const container = audio.closest("[data-archive-playlist]");
    const series = audio.dataset.archiveSeries;
    const playlist = players.filter((player) =>
      series
        ? player.dataset.archiveSeries === series
        : container && player.closest("[data-archive-playlist]") === container,
    );
    const index = playlist.indexOf(audio);
    if (playlist.length > 1) {
      const group = document.createElement("span");
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", labels.playlist);
      const playTrack = (track) => {
        if (!track) return;
        audio.pause();
        track.scrollIntoView({ block: "nearest" });
        track.play().catch(() => {});
      };
      const previous = button(labels.previous, () => playTrack(playlist[index - 1]));
      const next = button(labels.next, () => playTrack(playlist[index + 1]));
      previous.disabled = index === 0;
      next.disabled = index === playlist.length - 1;
      group.append(previous, next);
      actions.append(group);
      audio.addEventListener("ended", () => playTrack(playlist[index + 1]));
    }

    tools.append(shareUrl, bookmarks);
    const row = audio.parentElement.closest(".m-audio__row");
    if (row) row.after(tools);
    else (audio.parentElement.querySelector(".rate") || audio).after(tools);

    function updateTrack() {
      const nextId = identityOf(audio);
      if (!nextId || nextId === id) return;
      id = nextId;
      pending = undefined;
      lastSaved = 0;
      const saved = Number(read(positionKey()) ?? read(legacyKey(audio, id)));
      lastPosition = Number.isFinite(saved) && saved > 0 ? saved : undefined;
      try {
        const stored = JSON.parse(read(marksKey()));
        marks = Array.isArray(stored) ? stored.filter((time) => Number.isFinite(time) && time >= 0) : [];
      } catch {
        marks = [];
      }
      paintMarks();

      const source = sourceOf(audio);
      const downloadUrl = audio.dataset.archiveDownload || source;
      const url = downloadUrl && new URL(downloadUrl, location.href);
      const existingDownload = [
        ...(audio
          .closest("article,li,.player,.m-audio,.m-item")
          ?.querySelectorAll('a[download], a[href*="?download"], a[href*="&download"]') || []),
      ].some((link) => link !== download && new URL(link.href).pathname === url?.pathname);
      download.hidden = !url || existingDownload;
      if (url) {
        if (
          !audio.dataset.archiveDownload &&
          url.origin === location.origin &&
          url.pathname.startsWith("/media/")
        ) {
          url.searchParams.set("download", "");
        }
        download.href = url.href;
      }

      const isLinked = linkedTrack === id || (!linkedTrack && players.length === 1);
      const incoming = linkedTime !== null && /^\d+(?:\.\d+)?$/.test(linkedTime) && Number(linkedTime);
      resume.hidden = lastPosition === undefined || (isLinked && incoming !== false);
      if (isLinked && incoming !== false && Number.isFinite(incoming)) seek(incoming);
      else if (lastPosition !== undefined) seek(lastPosition, false);
    }

    function save() {
      if (pending !== undefined || !id || id !== identityOf(audio) || audio.readyState < metadata) return;
      const time = audio.currentTime;
      if (!Number.isFinite(time)) return;
      lastSaved = Date.now();
      write(positionKey(), audio.ended || time <= 0 ? "0" : String(time));
      resume.hidden = true;
    }

    audio.addEventListener("loadstart", updateTrack);
    audio.addEventListener("play", () => {
      updateTrack();
      applySeek();
    });
    audio.addEventListener("loadedmetadata", applySeek);
    audio.addEventListener("timeupdate", () => {
      if (Date.now() - lastSaved >= 5000 && !audio.seeking) save();
    });
    for (const event of ["pause", "seeked", "ended"]) audio.addEventListener(event, save);
    window.addEventListener("pagehide", () => {
      if (!audio.paused) save();
    });
    updateTrack();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
