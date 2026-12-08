// VerbAce Arabic -> English dictionary for mashkula.com.
// Ported from the VerbAce extension (lookup.js morphology engine + card UI). Vanilla JS, zero dependencies.
// Data: sharded JSON in /dict/ix (word index, 256 shards) and /dict/e (entries, 256 shards), fetched lazily and cached.
// API: window.KM_VERBACE = { isArabicSelection(text), lookup(word), showCard(text, anchorRect), hideCard() }.
(function () {
  'use strict';
  if (window.KM_VERBACE) return;

  var DICT_BASE = '/dict/';

  // ---------------------------------------------------------------------------
  // Shard fetching with in-memory cache (promise cache: concurrent + repeated lookups hit the network once)
  // ---------------------------------------------------------------------------

  var shardCache = new Map();

  function fetchJson(path) {
    var hit = shardCache.get(path);
    if (hit) return hit;
    var p = fetch(DICT_BASE + path, { credentials: 'same-origin' }).then(function (res) {
      if (res.status === 404) return {};
      if (!res.ok) throw new Error('dict ' + res.status);
      return res.json();
    });
    shardCache.set(path, p);
    p.catch(function () { shardCache.delete(path); }); // retry later after a network failure
    return p;
  }

  // ---------------------------------------------------------------------------
  // Engine (from VerbAce lookup.js, Arabic side only)
  // ---------------------------------------------------------------------------

  const IX_SHARDS = 256;
  const ENTRY_SHARDS = 256;

  const MARKS_RE = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
  const NON_AR_RE = /[^ء-ي\s]+/g;
  const WS_RE = /\s+/g;
  const HOMOGRAPH_RE = /#\d+$/;

  const FATHA = "َ";
  const DAMMA = "ُ";
  const KASRA = "ِ";
  const SUKUN = "ْ";
  const SHADDA = "ّ";
  const TATWEEL = "ـ";
  const VOWELS = new Set([FATHA, DAMMA, KASRA, SUKUN]);

  const FORM_KINDS = { p: "pl", f: "fem", i: "imp", v: "pres", m: "mas" };

  // ---------------------------------------------------------------------------
  // Normalization / hashing (must match scripts/build-data.py)
  // ---------------------------------------------------------------------------

  function normalizeAr(text) {
    let s = String(text).normalize("NFC");
    s = s.replace(MARKS_RE, "");
    s = s.replace(/[أإآٱ]/g, "ا");
    s = s.replace(/ى/g, "ي");
    s = s.replace(/ة/g, "ه");
    s = s.replace(/ؤ/g, "و");
    s = s.replace(/ئ/g, "ي");
    s = s.replace(NON_AR_RE, " ");
    return s.replace(WS_RE, " ").trim();
  }

  function normalizeEn(text) {
    return String(text)
      .replace(HOMOGRAPH_RE, "")
      .trim()
      .toLowerCase()
      .replace(WS_RE, " ");
  }

  function shardOf(key, count) {
    let h = 7;
    for (const ch of key) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
    return h % count;
  }

  function isEnglish(text) {
    const s = String(text);
    return /[a-z]/i.test(s) && !/[؀-ۿ]/.test(s);
  }

  // ---------------------------------------------------------------------------
  // Candidate generation
  // ---------------------------------------------------------------------------

  const CONJUNCTIONS = [["", 0], ["و", 1], ["ف", 1]];
  const PARTICLES = [["", 0], ["ب", 1], ["ل", 1], ["ك", 1], ["س", 1], ["ا", 2.2]];
  const ARTICLES = [["", 0], ["ال", 0.8]];
  const PRONOUNS = ["", "ه", "ها", "هم", "هما", "هن", "ك", "كم", "كما", "كن", "ي", "ني", "نا"];
  const PLURAL_SUFFIXES = ["ون", "ين", "ان", "ات", "تان", "تين"];
  const PAST_SUFFIXES = [
    ["ت", 0.8],
    ["تم", 0.9],
    ["تما", 1.0],
    ["تن", 0.9],
    ["نا", 0.9],
    ["وا", 0.9],
    ["و", 0.8],
    ["ا", 0.8],
    ["تا", 0.9],
    ["ن", 0.8],
  ];
  const IMPERFECT_PREFIXES = [["ي", 0.9], ["ت", 0.9], ["ا", 0.9], ["ن", 0.9]];
  const IMPERFECT_PLURAL_ENDINGS = ["ون", "ين", "ان", "وا"];
  const IMPERFECT_SUFFIXES = [
    ["", 0],
    ["ون", 0.3],
    ["ين", 0.3],
    ["ان", 0.3],
    ["وا", 0.3],
    ["و", 0.2],
    ["ن", 0.2],
    ["ي", 0.2],
    ["ا", 0.2],
  ];
  const IMPERATIVE_SUFFIXES = ["", "وا", "ا", "ي", "ن"];
  const COST_EPS = 1e-9;

  function generateCandidates(word) {
    const w = normalizeAr(word).replace(/\s+/g, "");
    if (!w) return [];

    const found = new Map();
    const allowOneLetter = w.length === 1;

    function add(key, cost, isVerb = false) {
      if (!key || key.length < 2) {
        if (!(allowOneLetter && key.length === 1)) return;
      }
      const prev = found.get(key);
      if (!prev) {
        found.set(key, { key, cost, isVerb: !!isVerb });
        return;
      }
      if (cost < prev.cost - COST_EPS) {
        prev.cost = cost;
        prev.isVerb = !!isVerb;
      } else if (Math.abs(cost - prev.cost) <= COST_EPS && isVerb) {
        prev.isVerb = true;
      }
    }

    add(w, 0, false);
    // Classical orthography: بِسْمِ drops the initial alif of اِسْم.
    if (w === "بسم") add("اسم", 0.1, false);

    function processStem(stem, baseCost, pronounStripped, { allowVerb = true, allowNoun = true } = {}) {
      // Bare stem (headword, plural stem, etc.).
      if (allowNoun) add(stem, baseCost, false);

      // Noun / adjective inflectional suffixes & common broken plural patterns.
      if (allowNoun) {
        if (stem.length >= 3 && stem.endsWith("ا")) {
          add(stem.slice(0, -1), baseCost + 0.6, false); // tanwin alif
        }
        for (const suffix of PLURAL_SUFFIXES) {
          if (stem.length > suffix.length && stem.endsWith(suffix)) {
            const st = stem.slice(0, -suffix.length);
            add(st, baseCost + 1.0, false);
            if (suffix === "ات" || suffix === "تان" || suffix === "تين") {
              add(st + "ه", baseCost + 1.2, false); // ta marbuta restoration
            }
          }
        }
        if (stem.length >= 4 && stem.endsWith("ه")) {
          add(stem.slice(0, -1), baseCost + 0.9, false); // nisba / feminine
        }
        // Broken plurals (GetBrokenPlOrig): مَفَاعِل، مَفَاعِيل، فَوَاعِل، فَعَائِل، أَفْعَال، فُعُول
        if (stem.length === 5 && stem[0] === "م" && stem[2] === "ا") {
          const sg = "م" + stem[1] + stem[3] + stem[4];
          add(sg, baseCost + 1.1, false);
          add(sg + "ه", baseCost + 1.1, false);
        }
        if (stem.length === 6 && stem[0] === "م" && stem[2] === "ا" && stem[4] === "ي") {
          add("م" + stem[1] + stem[3] + "ا" + stem[5], baseCost + 1.1, false);
        }
        if (stem.length === 5 && stem[1] === "و" && stem[2] === "ا") {
          const sg = stem[0] + "ا" + stem[3] + stem[4];
          add(sg, baseCost + 1.1, false);
          add(sg + "ه", baseCost + 1.1, false);
        }
        if (stem.length === 5 && stem[2] === "ا" && stem[3] === "ي") {
          add(stem[0] + stem[1] + "ا" + stem[4] + "ه", baseCost + 1.1, false);
          add(stem[0] + stem[1] + "ي" + stem[4] + "ه", baseCost + 1.1, false);
        }
        if (stem.length === 5 && stem[0] === "ا" && stem[3] === "ا") {
          add(stem[1] + stem[2] + stem[4], baseCost + 1.2, false);
        }
        if (stem.length === 4 && stem[2] === "و") {
          add(stem[0] + stem[1] + stem[3], baseCost + 1.2, false);
        }
      }

      if (!allowVerb) return;

      // Past tense.
      for (const [suffix, suffixCost] of PAST_SUFFIXES) {
        if (suffix === "و" && !pronounStripped) continue;
        if (stem.length <= suffix.length || !stem.endsWith(suffix)) continue;
        const st = stem.slice(0, -suffix.length);
        if (st.length < 2) continue;
        const cost = baseCost + suffixCost;

        add(st, cost, true);
        if (st.length === 2) {
          add(st[0] + "ا" + st[1], cost + 0.6, true); // hollow
          add(st + "ا", cost + 0.8, true); // defective (jussive-ish)
          add(st + "ي", cost + 0.8, true);
        } else {
          if (st[0] === "ا") {
            add(st.slice(0, -1) + "ا" + st.slice(-1), cost + 0.6, true);
          }
          if (st.endsWith("و") || st.endsWith("ي")) {
            add(st.slice(0, -1) + "ا", cost + 0.3, true);
            add(st.slice(0, -1) + "ي", cost + 0.3, true);
          }
          if (st.slice(-1) === st.slice(-2, -1)) {
            add(st.slice(0, -1), cost + 0.4, true); // geminate collapse
          }
        }
      }

      // Imperfect tense.
      for (const [prefix, prefixCost] of IMPERFECT_PREFIXES) {
        if (stem.length <= prefix.length || !stem.startsWith(prefix)) continue;
        const afterPrefix = stem.slice(prefix.length);
        // Agreement rules: only ي/ت take ون/ان/وا; only ت takes ين (so يَسْتَعِينُ / نَكُونُ are not mis-stripped).
        const validPluralEndings =
          prefix === "ت" ? ["ون", "ين", "ان", "وا"] : prefix === "ي" ? ["ون", "ان", "وا"] : [];
        for (const [suffix, suffixCost] of IMPERFECT_SUFFIXES) {
          if (suffix === "ين" && prefix !== "ت") continue;
          if ((suffix === "ون" || suffix === "ان" || suffix === "وا" || suffix === "و") && prefix !== "ي" && prefix !== "ت") continue;
          if (suffix === "ي" && prefix !== "ت") continue;
          if (
            suffix === "" &&
            validPluralEndings.some(
              (ending) =>
                afterPrefix.length - ending.length >= 2 && afterPrefix.endsWith(ending),
            )
          ) {
            // Keep unsuffixed stem too for short hollow verbs ending in ون like يَكُونُ (afterPrefix = كون, len 3 -> 1 < 2, already kept).
            continue;
          }

          let st;
          if (suffix === "") {
            st = afterPrefix;
          } else {
            if (afterPrefix.length <= suffix.length || !afterPrefix.endsWith(suffix)) continue;
            st = afterPrefix.slice(0, -suffix.length);
          }
          if (st.length < 2) continue;
          const cost = baseCost + prefixCost + suffixCost;

          // Form I / II / III (and Forms V/VI, whose stem starts with ت).
          add(st, cost, true);
          if (st.length === 2) {
            add("و" + st, cost + 0.3, true); // assimilated Form I (وجد، وضع، وصل)
            add(st[0] + "ا" + st[1], cost + 0.7, true); // hollow jussive
            add(st + "ا", cost + 0.9, true); // defective jussive
            add(st + "ي", cost + 0.9, true);
          }
          if (st.length === 3 && (st[1] === "و" || st[1] === "ي")) {
            add(st[0] + "ا" + st[2], cost + 0.4, true); // hollow Form I
          }
          if (st.length >= 3 && (st.endsWith("و") || st.endsWith("ي"))) {
            add(st.slice(0, -1) + "ا", cost + 0.4, true); // defective Form I
            add(st.slice(0, -1) + "ي", cost + 0.4, true);
          }

          // Forms IV / VII / VIII / X (2-letter geminate Form IV like أجدّ is rarer than assimilated Form I).
          add("ا" + st, cost + (st.length === 2 ? 0.6 : 0.3), true);
          if (st.length >= 3) {
            const beforeLast = st[st.length - 2];
            if (beforeLast === "و" || beforeLast === "ي" || beforeLast === "ا") {
              add("ا" + st.slice(0, -2) + "ا" + st.slice(-1), cost + 0.5, true);
            }
            // Jussive hollow shortening only happens without a vowel-initial suffix.
            if (suffix === "" || suffix === "ن") {
              add("ا" + st.slice(0, -1) + "ا" + st.slice(-1), cost + 0.7, true);
            }
          }
          if (prefix === "ت" && st.length >= 3) {
            add("ت" + st, cost + 0.5, true); // Form V/VI with assimilated prefix
          }
        }
      }

      // Imperative.
      for (const suffix of IMPERATIVE_SUFFIXES) {
        let st;
        if (suffix === "") {
          st = stem;
        } else {
          if (stem.length <= suffix.length || !stem.endsWith(suffix)) continue;
          st = stem.slice(0, -suffix.length);
        }
        if (st.length >= 4 && st.startsWith("ا")) {
          add(st.slice(1), baseCost + 0.8, true);
        }
        if (st.length === 2) {
          add(st[0] + "ا" + st[1], baseCost + 1.0, true);
          add("و" + st, baseCost + 1.0, true);
        }
      }
    }

    for (const [conj, conjCost] of CONJUNCTIONS) {
      for (const [particle, particleCost] of PARTICLES) {
        for (const [article, articleCost] of ARTICLES) {
          // The article cannot follow س; the interrogative ا cannot precede it,
          // nor follow a conjunction.
          if (article === "ال" && (particle === "س" || particle === "ا")) continue;
          if (particle === "ا" && conj !== "") continue;

          let prefix;
          if (particle === "ل" && article === "ال") {
            prefix = conj + "لل"; // ل + ال -> لل
          } else {
            prefix = conj + particle + article;
          }
          if (prefix && !w.startsWith(prefix)) continue;

          const stem = prefix ? w.slice(prefix.length) : w;
          if (!stem) continue;
          const procliticCost = conjCost + particleCost + articleCost;

          for (const pronoun of PRONOUNS) {
            let base;
            let baseCost = procliticCost;
            if (pronoun === "") {
              base = stem;
            } else {
              if (stem.length <= pronoun.length || !stem.endsWith(pronoun)) continue;
              base = stem.slice(0, -pronoun.length);
              baseCost += 1;
            }
            if (!base) continue;

            const allowVerb = article === "" && particle !== "ب" && particle !== "ك";
            const allowNoun = particle !== "س";
            if (pronoun && allowNoun) {
              if (base.endsWith("ت")) {
                add(base.slice(0, -1) + "ه", baseCost + 0.2, false);
              }
              if (base.endsWith("ا")) {
                add(base.slice(0, -1) + "ي", baseCost + 0.2, false);
              }
              if (base.endsWith("و")) {
                add(base.slice(0, -1), baseCost + 0.6, false);
              }
            }

            processStem(base, baseCost, pronoun !== "", { allowVerb, allowNoun });
          }
        }
      }
    }

    return [...found.values()].sort((a, b) => a.cost - b.cost);
  }

  // ---------------------------------------------------------------------------
  // Harakat scoring
  // ---------------------------------------------------------------------------

  function baseChar(ch) {
    switch (ch) {
      case "أ": // أ
      case "إ": // إ
      case "آ": // آ
      case "ٱ": // ٱ
        return "ا"; // ا
      case "ى": // ى
        return "ي"; // ي
      case "ة": // ة
        return "ه"; // ه
      case "ؤ": // ؤ
        return "و"; // و
      case "ئ": // ئ
        return "ي"; // ي
      default:
        return ch;
    }
  }

  function harakatSequence(text) {
    const s = String(text).normalize("NFC");
    const seq = [];
    for (const ch of s) {
      if (ch === SHADDA) {
        if (seq.length) seq[seq.length - 1].shadda = true;
        continue;
      }
      if (VOWELS.has(ch)) {
        if (seq.length) seq[seq.length - 1].vowel = ch;
        continue;
      }
      if (ch === TATWEEL) continue;
      const cp = ch.codePointAt(0);
      if ((cp >= 0x0621 && cp <= 0x064a) || ch === "ٱ") {
        seq.push({ ch: baseChar(ch), vowel: "", shadda: false });
      }
    }
    return seq;
  }

  function scoreAligned(qs, hs, qStart, hStart, len, shaddaOnly = false) {
    let score = 0;
    const qLast = qs.length - 1;
    for (let i = 0; i < len; i++) {
      const q = qs[qStart + i];
      const h = hs[hStart + i];
      // The last base letter's vowel in the query is a case/mood ending.
      if (!shaddaOnly && qStart + i !== qLast && q.vowel && h.vowel) {
        score += q.vowel === h.vowel ? 1.2 : -1.4;
      }
      if (q.shadda || h.shadda) {
        // A doubled consonant in the query (e.g. مَرَرْتُ) represents the geminated shadda of مَرَّ.
        const geminateMatch =
          h.shadda && !q.shadda && qs[qStart + i + 1]?.ch === q.ch && hStart + i === hs.length - 1;
        score += (q.shadda && h.shadda) || geminateMatch ? 1.5 : -1.5;
      }
    }
    return score;
  }

  function bestCommonRun(qs, hs, shaddaOnly = false) {
    let best = null;
    for (let qi = 0; qi < qs.length; qi++) {
      for (let hi = 0; hi < hs.length; hi++) {
        // A match at the very start of the query must also start the headword;
        // otherwise a headword-internal fragment can masquerade as a prefix.
        if (qi === 0 && hi > 0) continue;
        let len = 0;
        while (
          qi + len < qs.length &&
          hi + len < hs.length &&
          qs[qi + len].ch === hs[hi + len].ch
        ) {
          len++;
        }
        if (len === 0) continue;
        const score = scoreAligned(qs, hs, qi, hi, len, shaddaOnly);
        if (
          !best ||
          len > best.len ||
          (len === best.len && score > best.score) ||
          (len === best.len && score === best.score && (qi < best.qi || (qi === best.qi && hi < best.hi)))
        ) {
          best = { qi, hi, len, score };
        }
      }
    }
    return best;
  }

  function harakatScore(queryWord, headword, shaddaOnly = false) {
    const qs = harakatSequence(queryWord);
    const hs = harakatSequence(headword);
    if (qs.length === 0 || hs.length === 0) return 0;
    if (!qs.some((l) => l.vowel || l.shadda)) return 0;

    // Equal-length words only align as a whole (exact length match). Unequal
    // lengths use the best anchored contiguous run, which handles proclitics,
    // pronouns, hollow roots and weak endings.
    if (qs.length === hs.length) {
      let allSame = true;
      for (let i = 0; i < qs.length; i++) {
        if (qs[i].ch !== hs[i].ch) {
          allSame = false;
          break;
        }
      }
      if (allSame) return scoreAligned(qs, hs, 0, 0, qs.length, shaddaOnly);
    }
    const run = bestCommonRun(qs, hs, shaddaOnly);
    return run && run.len >= 2 ? run.score : 0;
  }

  // ---------------------------------------------------------------------------
  // Data access helpers
  // ---------------------------------------------------------------------------

  function ixPath(key) {
    return "ix/" + shardOf(key, IX_SHARDS) + ".json";
  }

  function entryShardPath(shardId) {
    return "e/" + shardId + ".json";
  }

  function parseRef(ref) {
    if (typeof ref === "number") {
      return Number.isInteger(ref) ? { gid: ref, kind: "head" } : null;
    }
    if (typeof ref !== "string" || ref.length < 2) return null;
    const kind = FORM_KINDS[ref[0]];
    if (!kind) return null;
    const gid = Number(ref.slice(1));
    return Number.isInteger(gid) ? { gid, kind } : null;
  }

  function refExtra(kind) {
    return kind === "head" ? 0 : 0.15;
  }

  async function loadIxShards(keys, fetchJson) {
    const shardIds = [...new Set(keys.map((key) => shardOf(key, IX_SHARDS)))];
    const shards = new Map();
    await Promise.all(
      shardIds.map(async (id) => {
        shards.set(id, (await fetchJson("ix/" + id + ".json")) || {});
      }),
    );
    return shards;
  }

  async function loadEntries(gids, fetchJson) {
    const shardIds = [...new Set(gids.map((gid) => gid % ENTRY_SHARDS))];
    const shards = new Map();
    await Promise.all(
      shardIds.map(async (id) => {
        shards.set(id, (await fetchJson(entryShardPath(id))) || {});
      }),
    );
    const entries = new Map();
    for (const gid of gids) {
      const data = shards.get(gid % ENTRY_SHARDS);
      const entry = data && data[String(gid)];
      if (entry) entries.set(gid, entry);
    }
    return entries;
  }

  function considerRef(refsByGid, ref, candidateCost, candidateKey, isVerb) {
    const parsed = parseRef(ref);
    if (!parsed) return;
    const cost = candidateCost + refExtra(parsed.kind);
    const prev = refsByGid.get(parsed.gid);
    if (!prev) {
      refsByGid.set(parsed.gid, {
        gid: parsed.gid,
        cost,
        matchKind: parsed.kind,
        matchedKey: candidateKey,
        isVerb: !!isVerb,
      });
      return;
    }
    if (cost < prev.cost - COST_EPS) {
      prev.cost = cost;
      prev.matchKind = parsed.kind;
      prev.matchedKey = candidateKey;
      prev.isVerb = !!isVerb;
    } else if (Math.abs(cost - prev.cost) <= COST_EPS) {
      if (parsed.kind === "head" && prev.matchKind !== "head") {
        prev.matchKind = "head";
        prev.matchedKey = candidateKey;
      }
      if (isVerb) prev.isVerb = true;
    }
  }

  function toResult(g) {
    const entry = g.entry;
    return {
      id: g.gid,
      h: entry.h,
      vf: entry.vf || 0,
      pr: entry.pr || 0,
      f: entry.f || null,
      s: entry.s,
      matchKind: g.matchKind,
      matchedKey: g.matchedKey,
      cost: g.cost,
    };
  }

  function pickToken(query) {
    const tokens = String(query).trim().split(/\s+/).filter(Boolean);
    let fallback = null;
    for (const tok of tokens) {
      const normalized = normalizeAr(tok);
      if (!normalized) continue;
      if (!fallback) fallback = tok;
      if (normalized.length >= 2) return tok;
    }
    return fallback;
  }

  // ---------------------------------------------------------------------------
  // Phrase matching
  // ---------------------------------------------------------------------------

  function phraseKeys(normalizedQuery) {
    const keys = [normalizedQuery];
    const space = normalizedQuery.indexOf(" ");
    if (space < 0) return keys;
    const first = normalizedQuery.slice(0, space);
    const rest = normalizedQuery.slice(space);
    for (const prefix of ["و", "ف", "ب", "ل", "ك"]) {
      if (first.length > 1 && first.startsWith(prefix)) {
        keys.push(first.slice(1) + rest);
      }
    }
    return keys;
  }

  async function phraseResults(rawQuery, normalizedQuery, fetchJson) {
    for (const key of phraseKeys(normalizedQuery)) {
      const data = await fetchJson(ixPath(key));
      const refs = data && data[key];
      if (!Array.isArray(refs) || refs.length === 0) continue;

      const refsByGid = new Map();
      for (const ref of refs) considerRef(refsByGid, ref, 0, key, false);
      if (refsByGid.size === 0) continue;

      const groups = [...refsByGid.values()];
      const entries = await loadEntries(
        groups.map((g) => g.gid),
        fetchJson,
      );
      const scored = [];
      for (const g of groups) {
        const entry = entries.get(g.gid);
        if (!entry) continue;
        let score = -g.cost * 3.0;
        if (entry.pr) score += 1.5;
        if (g.matchKind === "head") score += 0.5;
        score += harakatScore(rawQuery, entry.h);
        scored.push({ ...g, entry, score });
      }
      if (scored.length === 0) continue;
      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, 10).map(toResult);
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Arabic lookup
  // ---------------------------------------------------------------------------

  async function lookupArabic(query, fetchJson) {
    const normalizedQuery = normalizeAr(query);
    const words = normalizedQuery ? normalizedQuery.split(" ").filter(Boolean) : [];

    if (words.length >= 2 && words.length <= 5) {
      const phrase = await phraseResults(query, normalizedQuery, fetchJson);
      if (phrase && phrase.length) {
        return { query, mode: "ar", phraseMatch: true, results: phrase };
      }
    }

    const token = pickToken(query);
    if (!token) {
      return { query, mode: "ar", phraseMatch: false, results: [] };
    }

    const candidates = generateCandidates(token);
    if (candidates.length === 0) {
      return { query, mode: "ar", phraseMatch: false, results: [] };
    }

    const ixShards = await loadIxShards(candidates.map((c) => c.key), fetchJson);
    const refsByGid = new Map();
    for (const candidate of candidates) {
      const shard = ixShards.get(shardOf(candidate.key, IX_SHARDS));
      const refs = shard && shard[candidate.key];
      if (!Array.isArray(refs)) continue;
      for (const ref of refs) {
        considerRef(refsByGid, ref, candidate.cost, candidate.key, candidate.isVerb);
      }
    }
    if (refsByGid.size === 0) {
      return { query, mode: "ar", phraseMatch: false, results: [] };
    }

    const groups = [...refsByGid.values()];
    let bestCost = Infinity;
    for (const g of groups) if (g.cost < bestCost) bestCost = g.cost;

    const inWindow = groups.filter((g) => g.cost <= bestCost + 1.6 + COST_EPS);
    inWindow.sort((a, b) => {
      const d = a.cost - b.cost;
      if (Math.abs(d) > COST_EPS) return d;
      return (a.matchKind === "head" ? 0 : 1) - (b.matchKind === "head" ? 0 : 1);
    });
    const topGroups = inWindow.slice(0, 40);

    const entries = await loadEntries(
      topGroups.map((g) => g.gid),
      fetchJson,
    );
    const scored = [];
    for (const g of topGroups) {
      const entry = entries.get(g.gid);
      if (!entry) continue;

      let score = -g.cost * 3.0;
      if (entry.pr) score += 1.5;
      if (g.matchKind === "head") score += 0.5;
      score += harakatScore(token, entry.h, g.isVerb && g.cost > 0);

      const vf = entry.vf || 0;
      if (g.isVerb && vf > 0) score += 1.8;
      if (g.isVerb && vf === 0 && g.cost > 0) score -= 0.8;

      if (String(entry.h).includes(" ")) score -= 1.2;

      scored.push({ ...g, entry, score });
    }

    scored.sort((a, b) => b.score - a.score);
    return {
      query,
      mode: "ar",
      phraseMatch: false,
      results: scored.slice(0, 10).map(toResult),
    };
  }


  // ---------------------------------------------------------------------------
  // Selection helpers
  // ---------------------------------------------------------------------------

  var AR_LETTER = /[\u0621-\u063A\u0641-\u064A\u0671]/;
  var AR_LETTER_G = /[\u0621-\u063A\u0641-\u064A\u0671]/g;
  var LATIN = /[A-Za-z]/;
  var EDGE_JUNK = /^[\s.,\u060C\u061B:\u061F!?"'()\[\]{}\u00AB\u00BB\uFD3E\uFD3F\-\u2013\u2014*\u2026\d\u0660-\u0669\u06F0-\u06F9\u06DD\u06DE\u06E9]+|[\s.,\u060C\u061B:\u061F!?"'()\[\]{}\u00AB\u00BB\uFD3E\uFD3F\-\u2013\u2014*\u2026\d\u0660-\u0669\u06F0-\u06F9\u06DD\u06DE\u06E9]+$/g;

  function cleanText(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
      .replace(EDGE_JUNK, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isArabicSelection(text) {
    var t = cleanText(text);
    if (!t || t.length > 80 || LATIN.test(t)) return false;
    var words = t.split(' ');
    if (words.length < 1 || words.length > 3) return false;
    for (var i = 0; i < words.length; i++) if (!AR_LETTER.test(words[i])) return false;
    return (t.match(AR_LETTER_G) || []).length >= 2;
  }

  function lookupWord(word) {
    var t = cleanText(word);
    if (!t || !AR_LETTER.test(t)) return Promise.resolve({ query: t, mode: 'ar', phraseMatch: false, results: [] });
    return lookupArabic(t, fetchJson);
  }

  // ---------------------------------------------------------------------------
  // Card UI (Shadow DOM)
  // ---------------------------------------------------------------------------

  var CARD_CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box}',
    '.card{',
    '  --bg:var(--vb-bg,#fffefb);--text:var(--vb-ink,#1c1915);--muted:var(--vb-muted,#6e665a);',
    '  --border:var(--vb-line,#e4ddd0);--accent:var(--vb-accent,#124e4a);--chip:var(--vb-hover,#ede7db);',
    '  --sense:var(--vb-tint,#f3efe6);--shadow:var(--vb-shadow,0 14px 34px rgba(24,18,10,.14));',
    '  width:max-content;min-width:300px;max-width:440px;max-height:min(70vh,520px);overflow-y:auto;overscroll-behavior:contain;',
    '  padding:12px 16px 14px;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:14px;box-shadow:var(--shadow);',
    '  font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:16px;line-height:1.5;text-align:start;direction:ltr;',
    '  -webkit-user-select:text;user-select:text;-webkit-text-size-adjust:100%}',
    '.card.sheet{width:100%;min-width:0;max-width:none;max-height:62vh;border-radius:16px 16px 0 0;border-left:0;border-right:0;border-bottom:0;padding:12px 16px calc(16px + env(safe-area-inset-bottom,0px))}',
    '.top{display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--border);padding-bottom:8px;margin-bottom:8px;position:sticky;top:-12px;background:var(--bg);z-index:1;padding-top:2px}',
    '.top-start{display:flex;align-items:center;gap:6px;min-width:0}',
    '.q{font-family:var(--vb-font,"Amiri",serif);direction:rtl;font-size:28px;font-weight:700;color:var(--accent);line-height:1.5;overflow-wrap:anywhere}',
    '.brand{font-size:11px;font-weight:700;letter-spacing:.06em;color:var(--muted);text-transform:uppercase}',
    '.top-end{display:flex;align-items:center;gap:6px;flex-shrink:0}',
    'button{font:inherit;color:inherit}',
    '.icon-btn{all:unset;cursor:pointer;width:34px;height:34px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;color:var(--muted);font-size:22px;line-height:1;-webkit-tap-highlight-color:transparent}',
    '.icon-btn:hover,.icon-btn:focus-visible{background:var(--chip);color:var(--text)}',
    '.icon-btn:focus-visible{outline:2px solid var(--accent);outline-offset:1px}',
    '.entry{padding:4px 0}',
    '.entry+.entry{border-top:1px solid var(--border);margin-top:6px;padding-top:10px}',
    '.entry-head{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 10px;margin-bottom:4px}',
    '.hw{font-family:var(--vb-font,"Amiri",serif);direction:rtl;font-size:26px;font-weight:700;line-height:1.5}',
    '.badge{display:inline-block;padding:0 8px;border-radius:6px;background:var(--chip);color:var(--muted);font-size:12px;font-weight:600;line-height:1.7;white-space:nowrap}',
    '.badge.match{background:transparent;border:1px solid var(--border);color:var(--accent)}',
    '.forms{display:flex;flex-wrap:wrap;gap:2px 14px;margin:0 0 6px;color:var(--muted);font-size:13px}',
    '.form-item{display:inline-flex;align-items:baseline;gap:5px}',
    '.form-val{all:unset;font-family:var(--vb-font,"Amiri",serif);direction:rtl;font-size:20px;color:var(--text);line-height:1.5;cursor:pointer;border-bottom:1px dotted var(--muted)}',
    '.form-val:hover,.form-val:focus-visible{color:var(--accent);border-bottom-color:var(--accent)}',
    '.senses{display:flex;flex-direction:column;gap:6px}',
    '.sense{background:var(--sense);border-radius:10px;padding:6px 11px}',
    '.sense.sec{opacity:.85}',
    '.ar-gloss{font-family:var(--vb-font,"Amiri",serif);direction:rtl;text-align:start;font-size:17px;color:var(--accent);line-height:1.6;margin-bottom:2px}',
    '.tr-list{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 0;font-size:16px}',
    '.tr-item{display:inline-flex;align-items:baseline}',
    '.tr-word{font-weight:500;color:var(--text)}',
    '.has-gloss .tr-word{all:unset;font-weight:500;cursor:pointer;border-bottom:1px dotted var(--muted)}',
    '.has-gloss .tr-word:hover,.has-gloss .tr-word:focus-visible{color:var(--accent)}',
    '.tr-sep{color:var(--muted);white-space:pre}',
    '.tr-gloss{margin-top:3px;padding-top:3px;border-top:1px dashed var(--border);font-size:14px;color:var(--muted);line-height:1.45}',
    '.tr-gloss b{color:var(--text);font-weight:600}',
    '.more-btn{all:unset;cursor:pointer;display:inline-block;margin-top:6px;color:var(--accent);font-size:14px;font-weight:600;padding:2px 0}',
    '.more-btn:hover,.more-btn:focus-visible{text-decoration:underline}',
    '.note{margin:6px 0 2px;color:var(--muted);font-size:15px}',
    '.spin{display:inline-block;width:12px;height:12px;margin-inline-end:8px;border:2px solid var(--border);border-top-color:var(--accent);border-radius:50%;vertical-align:-1px;animation:vbspin .7s linear infinite}',
    '@keyframes vbspin{to{transform:rotate(360deg)}}',
    '@media (prefers-reduced-motion:reduce){.spin{animation:none}}'
  ].join('\n');

  var VERB_FORM_LABELS = {
    1: 'Verb · Form I', 2: 'Verb · Form II', 3: 'Verb · Form III', 4: 'Verb · Form IV', 5: 'Verb · Form V',
    6: 'Verb · Form VI', 7: 'Verb · Form VII', 8: 'Verb · Form VIII', 9: 'Verb · Form IX', 10: 'Verb · Form X',
    11: 'Verb · Quadriliteral', 12: 'Verb · Quadriliteral II', 14: 'Verb · Quadriliteral IV'
  };
  var MATCH_KIND_LABELS = { pl: 'plural form', fem: 'feminine form', imp: 'imperative', pres: 'present tense', mas: 'verbal noun' };
  var FORM_FIELD_LABELS = [
    ['pl', 'plural'], ['fem', 'fem.'], ['fpl', 'fem. pl.'], ['pres', 'present'], ['imp', 'imperative'], ['mas', 'verbal noun'], ['prep', 'prep.']
  ];

  // Site tokens (site.css) mirrored into the shadow tree: [card var, site var, light fallback, dark fallback]
  var THEME_VARS = [
    ['--vb-bg', '--card', '#fffefb', '#1f1d1a'],
    ['--vb-ink', '--ink', '#1c1915', '#e5dfd5'],
    ['--vb-muted', '--muted', '#6e665a', '#989083'],
    ['--vb-line', '--edge', '#cdc3b1', '#3e3830'],
    ['--vb-accent', '--accent', '#124e4a', '#c9a66b'],
    ['--vb-hover', '--hover', '#ede7db', '#25221e'],
    ['--vb-tint', '--page',  /* sense blocks use the page tone (site --tint is an accent wash) */ '#f6f2ea', '#181614'],
    ['--vb-shadow', '--shadow-lg', '0 14px 34px rgba(24,18,10,.14)', '0 14px 36px rgba(0,0,0,.52)']
  ];

  var host = null, card = null;
  var runId = 0;
  var navStack = [];       // in-place navigation history (query strings)
  var anchor = null;       // {l,t,r,b} in document coordinates, or null
  var visible = false;
  var themeObs = null;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function isDark() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function applyTheme() {
    if (!host) return;
    var root = document.documentElement;
    var cs = getComputedStyle(root);
    var dark = isDark();
    for (var i = 0; i < THEME_VARS.length; i++) {
      var v = THEME_VARS[i];
      var val = cs.getPropertyValue(v[1]).trim();
      host.style.setProperty(v[0], val || (dark ? v[3] : v[2]));
    }
    var font = cs.getPropertyValue('--font').trim();
    host.style.setProperty('--vb-font', font || '"Amiri",serif');
    host.style.colorScheme = dark ? 'dark' : 'light';
  }

  function ensureHost() {
    if (host && host.isConnected) return;
    host = document.createElement('verbace-card');
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483000;top:0;left:0;display:none;';
    var root = host.attachShadow({ mode: 'open' });
    var css = document.createElement('style');
    css.textContent = CARD_CSS;
    card = el('div', 'card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Dictionary');
    root.append(css, card);
    document.documentElement.appendChild(host);
    applyTheme();
    if (!themeObs && window.MutationObserver) {
      themeObs = new MutationObserver(function () { if (visible) { applyTheme(); place(); } });
      themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-look', 'data-font', 'style'] });
    }
  }

  function toRect(r) {
    if (!r || typeof r.left !== 'number') return null;
    var l = r.left, t = r.top;
    var rr = typeof r.right === 'number' ? r.right : l + (r.width || 0);
    var b = typeof r.bottom === 'number' ? r.bottom : t + (r.height || 0);
    if (!isFinite(l + t + rr + b)) return null;
    return { l: l + window.scrollX, t: t + window.scrollY, r: rr + window.scrollX, b: b + window.scrollY };
  }

  function place() {
    if (!host || !card || !visible) return;
    var vw = document.documentElement.clientWidth || window.innerWidth;
    var vh = window.innerHeight;
    var z = host.currentCSSZoom || 1;           // html { zoom } scales fixed px too
    var narrow = vw <= 560;
    card.classList.toggle('sheet', narrow);
    var rl = 0, rr = 0, rt = 0, rb = 0;
    if (anchor) {
      rl = anchor.l - window.scrollX; rr = anchor.r - window.scrollX;
      rt = anchor.t - window.scrollY; rb = anchor.b - window.scrollY;
      if (rb < 0 || rt > vh) { hideCard(); return; }
    }
    if (narrow) {
      // Full-width bottom sheet; keep the selected word visible above it.
      host.style.left = '0px';
      host.style.right = '0px';
      host.style.top = 'auto';
      host.style.bottom = '0px';
      host.style.width = 'auto';
      card.style.maxWidth = '';
      card.style.maxHeight = Math.round(vh * 0.62 / z) + 'px';
      if (anchor) {
        var sh = card.offsetHeight * z;
        var over = rb - (vh - sh - 12);              // px the word's bottom edge sits inside the sheet
        if (over > 0) {
          var dy = Math.min(over, Math.max(0, rt - 12));   // scroll the page up, but keep the word on screen
          if (dy > 0) {
            try { window.scrollBy({ top: dy, left: 0, behavior: 'instant' }); } catch (e) { window.scrollBy(0, dy); }
            rt -= dy; rb -= dy;
          }
          if (rb > vh - sh - 12) {                     // still covered: shrink the sheet instead
            card.style.maxHeight = Math.round(Math.max(140, vh - rb - 12) / z) + 'px';
          }
        }
      }
      return;
    }
    host.style.right = 'auto';
    host.style.bottom = 'auto';
    host.style.width = 'auto';
    card.style.maxWidth = Math.max(240, Math.min(440, (vw - 16) / z)) + 'px';
    card.style.maxHeight = Math.max(160, Math.min(520, (vh - 16) / z)) + 'px';
    var w = card.offsetWidth * z;
    var h = card.offsetHeight * z;
    var left, top;
    if (anchor) {
      // Never cover the selected word: below if it fits, else above, else the roomier side with a capped height.
      var below = vh - rb - 16, above = rt - 16;
      left = (rl + rr) / 2 - w / 2;
      if (h <= below) {
        top = rb + 8;
      } else if (h <= above) {
        top = rt - h - 8;
      } else {
        var useBelow = below >= above;
        var room = Math.max(120, useBelow ? below : above);
        card.style.maxHeight = Math.floor(room / z) + 'px';
        h = card.offsetHeight * z;
        top = useBelow ? rb + 8 : rt - h - 8;
        top = Math.max(8, Math.min(top, vh - h - 8));
      }
    } else {
      left = (vw - w) / 2;
      top = Math.max(8, (vh - h) / 3);
    }
    left = Math.max(8, Math.min(left, vw - w - 8));
    host.style.left = (left / z) + 'px';
    host.style.top = (top / z) + 'px';
  }

  function renderSenses(item, wrap, limit) {
    wrap.replaceChildren();
    item.s.slice(0, limit).forEach(function (s) {
      var box = el('div', s.sec ? 'sense sec' : 'sense');
      if (s.g) box.appendChild(el('div', 'ar-gloss', s.g));
      var list = el('div', 'tr-list');
      var open = null;
      var trs = s.t || [];
      trs.forEach(function (tr, idx) {
        var word = tr[0], gloss = tr[1];
        var item$ = el('span', gloss ? 'tr-item has-gloss' : 'tr-item');
        var w = el(gloss ? 'button' : 'span', 'tr-word', word);
        if (gloss) {
          w.type = 'button';
          w.addEventListener('click', function (ev) {
            ev.stopPropagation();
            var same = open && open.dataset.word === word;
            if (open) { open.remove(); open = null; }
            if (!same) {
              open = el('div', 'tr-gloss');
              open.dataset.word = word;
              open.append(el('b', null, word + ': '), document.createTextNode(gloss));
              box.appendChild(open);
            }
            place();
          });
        }
        item$.appendChild(w);
        if (idx < trs.length - 1) item$.appendChild(el('span', 'tr-sep', ',\u00A0'));
        list.appendChild(item$);
      });
      box.appendChild(list);
      // Short single/double translations: show the gloss straight away.
      if (trs.length <= 2 && trs[0] && trs[0][1] && trs[0][1].length <= 90) {
        open = el('div', 'tr-gloss');
        open.dataset.word = trs[0][0];
        open.textContent = trs[0][1];
        box.appendChild(open);
      }
      wrap.appendChild(box);
    });
    if (item.s.length > limit) {
      var more = el('button', 'more-btn', '+' + (item.s.length - limit) + ' more senses');
      more.type = 'button';
      more.addEventListener('click', function (ev) { ev.stopPropagation(); renderSenses(item, wrap, item.s.length); place(); });
      wrap.appendChild(more);
    }
  }

  function renderEntry(item) {
    var box = el('div', 'entry');
    var head = el('div', 'entry-head');
    head.appendChild(el('span', 'hw', String(item.h).replace(/#\d+$/, '').replace(/[\s\u060C\u061B,;.]+$/, '')));
    if (item.vf && VERB_FORM_LABELS[item.vf]) head.appendChild(el('span', 'badge', VERB_FORM_LABELS[item.vf]));
    if (item.matchKind && item.matchKind !== 'head' && MATCH_KIND_LABELS[item.matchKind]) {
      head.appendChild(el('span', 'badge match', MATCH_KIND_LABELS[item.matchKind]));
    }
    box.appendChild(head);

    if (item.f) {
      var forms = el('div', 'forms');
      FORM_FIELD_LABELS.forEach(function (pair) {
        var val = item.f[pair[0]];
        if (!val) return;
        var fi = el('span', 'form-item');
        fi.appendChild(el('span', 'form-lbl', pair[1]));
        var b = el('button', 'form-val', val);   // related Arabic form: tap to look it up in place
        b.type = 'button';
        b.title = 'Look up ' + val;
        b.addEventListener('click', function (ev) { ev.stopPropagation(); navigate(val); });
        fi.appendChild(b);
        forms.appendChild(fi);
      });
      if (forms.childElementCount) box.appendChild(forms);
    }

    var senses = el('div', 'senses');
    renderSenses(item, senses, 4);
    box.appendChild(senses);
    return box;
  }

  function renderCard(text, state, data) {
    card.replaceChildren();
    var top = el('div', 'top');
    var start = el('div', 'top-start');
    if (navStack.length > 1) {
      var back = el('button', 'icon-btn', '\u2190');
      back.type = 'button';
      back.title = 'Back';
      back.setAttribute('aria-label', 'Back');
      back.addEventListener('click', function (ev) { ev.stopPropagation(); navBack(); });
      start.appendChild(back);
    }
    var q = el('span', 'q', text);
    q.setAttribute('lang', 'ar');
    start.appendChild(q);
    var end = el('div', 'top-end');
    end.appendChild(el('span', 'brand', 'VerbAce'));
    var close = el('button', 'icon-btn', '\u00D7');
    close.type = 'button';
    close.title = 'Close (Esc)';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', function (ev) { ev.stopPropagation(); hideCard(); });
    end.appendChild(close);
    top.append(start, end);
    card.appendChild(top);

    if (state === 'loading') {
      var n = el('p', 'note');
      n.append(el('span', 'spin'), document.createTextNode('Looking up\u2026'));
      card.appendChild(n);
      return;
    }
    if (state === 'error') {
      card.appendChild(el('p', 'note', 'Could not load the dictionary. Check your connection and try again.'));
      return;
    }
    var results = (data && data.results) || [];
    if (!results.length) {
      card.appendChild(el('p', 'note', 'No entry found.'));
      return;
    }
    var body = el('div', 'entries');
    var draw = function (limit) {
      body.replaceChildren();
      results.slice(0, limit).forEach(function (r) { body.appendChild(renderEntry(r)); });
      if (results.length > limit) {
        var more = el('button', 'more-btn', '+' + (results.length - limit) + ' more entries');
        more.type = 'button';
        more.addEventListener('click', function (ev) { ev.stopPropagation(); draw(results.length); place(); });
        body.appendChild(more);
      }
    };
    draw(3);
    card.appendChild(body);
  }

  function run(text) {
    var id = ++runId;
    renderCard(text, 'loading');
    place();
    return lookupWord(text).then(function (data) {
      if (id !== runId || !visible) return;
      renderCard(text, 'ok', data);
      place();
    }, function () {
      if (id !== runId || !visible) return;
      renderCard(text, 'error');
      place();
    });
  }

  function navigate(text) {
    var t = cleanText(text);
    if (!t) return Promise.resolve();
    navStack.push(t);
    if (card) card.scrollTop = 0;
    return run(t);
  }

  function navBack() {
    if (navStack.length < 2) return;
    navStack.pop();
    if (card) card.scrollTop = 0;
    run(navStack[navStack.length - 1]);
  }

  function showCard(text, anchorRect) {
    var t = cleanText(text);
    if (!t || !AR_LETTER.test(t)) return Promise.resolve();
    ensureHost();
    applyTheme();
    anchor = toRect(anchorRect);
    navStack = [t];
    visible = true;
    host.style.display = 'block';
    card.scrollTop = 0;
    return run(t);
  }

  function hideCard() {
    runId += 1;
    visible = false;
    navStack = [];
    anchor = null;
    if (host) host.style.display = 'none';
  }

  // Dismiss: click/tap outside, Escape. Reposition on resize / scroll.
  document.addEventListener('pointerdown', function (e) {
    if (!visible || !host) return;
    var path = e.composedPath ? e.composedPath() : [];
    if (path.indexOf(host) !== -1) return;
    hideCard();
  }, true);

  document.addEventListener('keydown', function (e) {
    if (visible && (e.key === 'Escape' || e.key === 'Esc')) {
      e.stopPropagation();
      hideCard();
    }
  }, true);

  window.addEventListener('resize', function () { if (visible) place(); });

  var scrollQueued = false;
  document.addEventListener('scroll', function () {
    if (!visible || !anchor || scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(function () { scrollQueued = false; place(); });
  }, { capture: true, passive: true });

  window.KM_VERBACE = {
    isArabicSelection: isArabicSelection,
    lookup: lookupWord,
    showCard: showCard,
    hideCard: hideCard
  };
})();
