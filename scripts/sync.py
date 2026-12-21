#!/usr/bin/env python3
"""Copy the PDFs listed in books.json from media-harakat-books/pdf/ into public/pdf/<slug>.pdf,
write one reading page per book (public/<slug>/index.html, text taken from media-harakat-books
books/<slug>/index.html) and regenerate public/index.html and one page per author (public/<author_slugs>/index.html). Read-only on media-harakat-books.
Look: public/site.css + public/theme.js (hand-edited)."""
import filecmp, hashlib, json, os, re, shutil, html, subprocess, time
try:
    from pypdf import PdfReader
except ImportError:
    PdfReader = None
from years import years_to_words
from extra_pages import write_dev_pages
from build_og import book_og_spec, author_og_spec, ensure_og_images

def pdf_page_count(path):
    if PdfReader is not None:
        return len(PdfReader(path).pages)
    if shutil.which('pdfinfo'):
        out = subprocess.check_output(['pdfinfo', path], text=True, errors='ignore')
        m = re.search(r'^Pages:\s*(\d+)', out, re.M)
        if m:
            return int(m.group(1))
    raw = open(path, 'rb').read()
    return max(1, len(re.findall(rb'/Type\s*/Page(?![a-zA-Z])', raw)))

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, 'public')
SRC = os.path.expanduser('~/dev/media-harakat-books/pdf')
BOOKS = os.path.expanduser('~/dev/media-harakat-books/books')
data = json.load(open(os.path.join(ROOT, 'books.json'), encoding='utf8'))
# Subject of each book for the home page's «حسب العلم» view: sciences.json "order" (display order) and
# "books" (slug → subject). A book missing there goes under «أخرى» (sync.py warns).
SCI = json.load(open(os.path.join(ROOT, 'sciences.json'), encoding='utf8'))
OTHER = 'أخرى'
os.makedirs(os.path.join(PUB, 'pdf'), exist_ok=True)


# Support & Print Editions config (support.json: PayPal/Wise links, €400/mo goal, book sponsorship tiers, print editions).
_SUP_PATH = os.path.join(ROOT, 'support.json')
SUPPORT = json.load(open(_SUP_PATH, encoding='utf8')) if os.path.exists(_SUP_PATH) else {}
PRINT_MAP = {e['slug']: e for e in SUPPORT.get('print_editions', [])}

# Short content hash for static CSS/JS files so browsers never hold stale assets after a deploy.
# Root-relative paths ensure assets load reliably from any URL depth (including /404.html).
_VER = {}
def asset(up, name):
    if name not in _VER:
        p = os.path.join(PUB, name)
        _VER[name] = hashlib.sha256(open(p, 'rb').read()).hexdigest()[:8] if os.path.exists(p) else '1'
    return f'/{name}?v={_VER[name]}'


# «أُضيفت حديثًا» / «شُكِّلت حديثًا» on the home page: when each book entered books.json, and when its
# "harakat": false went away, read from git history (commits of the last 3 days; books.json changes not
# committed yet = now). The page's RECENT script then keeps only what was done on the viewer's today
# (Bilal's order), and each section folds when its title is clicked (remembered per browser).
RECENT_DAYS = 2
def recent_times():
    def git(*a): return subprocess.run(['git', '-C', ROOT, *a], capture_output=True, text=True).stdout
    def state(rev):
        try: d = json.loads(git('show', f'{rev}:books.json') or '{}')
        except ValueError: return {}
        return {b['slug']: b.get('harakat') is False for b in d.get('books', [])}
    added, vowelled = {}, {}
    def compare(cur, par, t):
        for s, nh in cur.items():
            if s not in par: added[s] = min(t, added.get(s, t))
            elif par[s] and not nh: vowelled[s] = min(t, vowelled.get(s, t))
    now = int(time.time())
    log = git('log', '--no-merges', f'--since={now - (RECENT_DAYS + 1) * 86400}', '--format=%H %ct', '--', 'books.json').splitlines()
    for line in log:
        h, t = line.split()
        compare(state(h), state(h + '^'), int(t))
    compare({b['slug']: b.get('harakat') is False for b in data['books']}, state('HEAD'), now)
    live = {b['slug']: b.get('harakat') is False for b in data['books']}
    cut = now - RECENT_DAYS * 86400
    return ({s: t for s, t in added.items() if s in live and t >= cut},
            {s: t for s, t in vowelled.items() if s in live and not live[s] and t >= cut})
ADDED, VOWELLED = recent_times()

DIG = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')
def ar(n): return str(n).translate(DIG)
def esc(s): return html.escape(s, quote=True)

MOON = '<svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'
SUN = '<svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v2.5M12 20v2.5M1.5 12H4M20 12h2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/></svg>'
SEARCH_ICO = '<svg class="q-ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'
BACK_ICO = '<svg class="home-ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>'
ARROW_ICO = '<svg class="start-ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>'
OFFLINE_ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>'
THEME_BTN = (
    '<div class="top-actions">'
    f'<button id="theme" type="button" aria-label="الوضع الليلي" title="الوضع الليلي">{MOON}{SUN}</button>'
    # reading font picker (public/theme.js): opens #font-pop menu of Arabic reading fonts
    '<button id="font" type="button" aria-label="اخْتَرِ الْخَطَّ" title="اخْتَرِ الْخَطَّ" aria-haspopup="menu" aria-expanded="false" aria-pressed="false">خط</button>'
    # site-wide font size control (public/theme.js): opens #size-pop popover to scale website text size
    '<button id="fsize" type="button" aria-label="حَجْمُ الْخَطِّ" title="حَجْمُ الْخَطِّ" aria-haspopup="dialog" aria-expanded="false" aria-pressed="false">أ±</button>'
    # UI language toggle (public/i18n.js): switches interface chrome AR / EN / FR (book texts stay 100% Arabic)
    '<button id="lang" type="button" aria-label="تغيير لغة الواجهة (AR / EN / FR)" title="تغيير لغة الواجهة (AR / EN / FR)" aria-pressed="false">ع</button>'
    # offline library manager (public/offline.js): PWA Cache API or native Android APK offline storage
    f'<button id="offline-btn" type="button" aria-label="الْمَكْتَبَةُ دُونَ إِنْتَرْنِت" title="الْمَكْتَبَةُ دُونَ إِنْتَرْنِت">{OFFLINE_ICO}</button>'
    # reader account (public/account.js): round button next to the theme/font/lang buttons, shown once sign-in is set up on the server
    '<button id="acct" type="button" hidden aria-label="تسجيل الدخول" title="تسجيل الدخول"></button>'
    '</div>'
)
HOME_LINK = f'<a class="home" href="../">{BACK_ICO}<span>كتب مشكولة</span></a>'


SITE = 'https://mashkula.com'
NAME = 'كتب مشكولة'
URLS = []  # every page, for sitemap.xml


def plain(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s))).strip()
def bare(s): return re.sub('[\u064B-\u065F\u0670]', '', s)  # no harakat: what people type into a search engine


GOOGLE = '<meta name="google-site-verification" content="tHSDV-91DVQ5bg7mw8HwDJMwUipvEQ37bfjBGJ2HN_E">\n'  # Search Console ownership (home page only)


OG_ALT = 'كُتُبٌ مَشْكُولَةٌ — كُتُبُ السَّلَفِ الصَّالِحِ وَعُلَمَاءِ أَهْلِ السُّنَّةِ بِالشَّكْلِ الْكَامِلِ'


THEME_INIT = (
    '<script>(function(){var r=document.documentElement,l=localStorage;try{'
    'var m=location.search.match(/[?&]look=(classic|paper)\\b/);'
    'if(m){if(m[1]==="classic")l.setItem("look","classic");else l.removeItem("look");history.replaceState(null,"",location.pathname+location.hash)}'
    'if(l.getItem("look")==="classic")r.dataset.look="classic"}catch(e){}'
    'try{var dm=location.search.match(/[?&]dev=(1|0)\\b/);'
    'if(dm){if(dm[1]==="1")l.setItem("dev","1");else l.removeItem("dev");var u=new URLSearchParams(location.search);u.delete("dev");var qs=u.toString();history.replaceState(null,"",location.pathname+(qs?"?"+qs:"")+location.hash)}'
    'if(l.getItem("dev")==="1")r.dataset.dev="1"}catch(e){}'
    'var F={amiri:1,zar:1,uthman:1,kitab:1,scheherazade:1,sfarabic:1};try{'
    'var fs=parseFloat(l.getItem("fs"));if(fs>=.8&&fs<=2.25)r.style.setProperty("--fs",String(fs));'
    'var uf=parseFloat(l.getItem("uifs"));if(uf>=.8&&uf<=1.6)r.style.setProperty("--uifs",String(uf));'
    'var sf=l.getItem("font");if(sf&&F[sf])r.dataset.font=sf}catch(e){}'
    'try{l.removeItem("palette");var d=l.getItem("theme")==="dark";'
    'if(d)r.dataset.theme="dark";else delete r.dataset.theme;delete r.dataset.palette;'
    'var bg=d?(r.dataset.look==="classic"?"#161412":"#151412"):(r.dataset.look==="classic"?"#faf6ee":"#f6f2ea");'
    'var mc=document.querySelector(\'meta[name="theme-color"]\');if(mc)mc.setAttribute("content",bg);'
    'var cs=document.querySelector(\'meta[name="color-scheme"]\');if(cs)cs.setAttribute("content",d?"dark":"only light");'
    'if(window.MashkulaNative&&window.MashkulaNative.setThemeColor)window.MashkulaNative.setThemeColor(bg,d)}catch(e){}'
    'try{if(l.getItem("view")==="science")r.dataset.view="science"}catch(e){}'
    'try{if(l.getItem("aview")==="science")r.dataset.aview="science"}catch(e){}'
    '})();</script>'
)


def head(title, up='', path='', desc='', ld=None, noindex=False, og_title='', og_desc='', og_img='', og_alt='', extra_head=''):
    """<head> shared by every page; up = '../' for the book pages; path = page folder ('' = home).
    Search engines get the canonical URL, a description (book title, author, the book's own subtitle:
    no text of ours) and, on book pages, schema.org Book data."""
    url = f'{SITE}/{path + "/" if path else ""}'
    title, desc = bare(title), bare(desc)
    if not noindex:
        URLS.append(url)
    desc = esc(desc or title)
    og_t = esc(og_title) if og_title else esc(title)
    og_d = esc(og_desc) if og_desc else desc
    og_img = og_img or f"{SITE}/og-preview.jpg"
    og_alt = esc(og_alt) if og_alt else OG_ALT
    is_book = isinstance(ld, dict) and ld.get('@type') == 'Book'
    ld = f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n' if ld else ''
    robots_meta = '<meta name="robots" content="noindex, nofollow">\n' if noindex else ''
    return f'''<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="only light">
<meta name="darkreader-lock">
{robots_meta}<title>{esc(title)}</title>
<meta property="og:site_name" content="{NAME}">
<meta property="og:title" content="{og_t}">
<meta property="og:description" content="{og_d}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="{'book' if is_book else 'website'}">
<meta property="og:locale" content="ar_AR">
<meta property="og:image" content="{og_img}">
<meta property="og:image:secure_url" content="{og_img}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{og_alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{og_t}">
<meta name="twitter:description" content="{og_d}">
<meta name="twitter:image" content="{og_img}">
<meta itemprop="image" content="{og_img}">
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#f6f2ea">
<link rel="manifest" href="/manifest.webmanifest">
{GOOGLE if not path else ''}{ld}{THEME_INIT}
<script src="{asset(up, 'theme.js')}" defer></script>
<script src="{asset(up, 'i18n.js')}" defer></script>
<script src="{asset(up, 'account.js')}" defer></script>
<script src="{asset(up, 'offline.js')}" defer></script>
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="preload" href="/fonts/LotusLinotype-Light.woff2?v=3" as="font" type="font/woff2" crossorigin>
{extra_head}<link rel="stylesheet" href="{asset(up, 'site.css')}">
<link rel="stylesheet" href="/archive-study.css">
<script defer src="/archive-study.js"></script>
</head>
'''


def sources(b):
    """Original source links: books.json "source", else the rabee.net posts in the book's src/sources.tsv."""
    if 'source' in b: return b['source']
    tsv = os.path.join(BOOKS, b['slug'], 'src/sources.tsv')
    if os.path.exists(tsv):
        return [f[2] for f in (l.split('\t') for l in open(tsv, encoding='utf8')) if len(f) > 2 and f[2].startswith('http')]  # titles may span lines
    raise SystemExit(f"{b['slug']}: no source link (add \"source\" to books.json)")


KINDS = {'book': 'كتب', 'article': 'مقالات', 'fatwa': 'فتاوى وفوائد'}  # display order
# groups.json (Zaid's order): books shown under their own heading (e.g. one per person refuted) instead of by kind
GROUPS = json.load(open(os.path.join(ROOT, 'groups.json'), encoding='utf8'))['groups']
IN_GROUP = {(g['author'], s): g['key'] for g in GROUPS for s in g['books']}
FIRST_POS = {(g['author'], s): i for g in GROUPS if g.get('first') for i, s in enumerate(g['books'])}  # Zaid's order
# "first": true = shown before the kinds, at the top of the author's list (title "" = no heading)
LABELS = {**{g['key']: g['title'] for g in GROUPS if g.get('first')}, **KINDS,
          **{g['key']: g['title'] for g in GROUPS if not g.get('first')}}  # display order: first groups, kinds, other groups


def kind(b, urls):
    """books.json "kind", else from the source: rabee.net fatwas/benefits (or a «فتاوى» title) = fatwa,
    other rabee.net posts and Facebook posts = article, everything else (rabee.net/book PDFs, Shamela,
    printed scans, tafsirs) = book."""
    if b.get('kind'): return b['kind']
    u = urls[0] if urls else ''
    if '/alfatawi/' in u or '/benefits/' in u or 'فتاوى' in b['title'].replace('ٰ', '').translate({c: None for c in range(0x64B, 0x653)}): return 'fatwa'
    if ('rabee.net' in u and '/book/' not in u) or 'facebook.com' in u: return 'article'
    return 'book'


def grouped(entries, cls):
    """entries = [(kind, li)]: one <div class="group"> per kind present, with its heading."""
    out = []
    for k, label in LABELS.items():
        lis = [li for kk, li in entries if kk == k]
        gid = f' id="k-{k}"' if cls == 'top' else ''
        h3 = f'<h3 class="kind">{esc(label)} <span>({ar(len(lis))})</span></h3>\n' if label else ''
        if lis: out.append(f'<div class="group {cls}"{gid}>\n{h3}<ul>\n' + '\n'.join(lis) + '\n</ul>\n</div>')
    return '\n'.join(out)


def book_text(b):
    """Subtitle and body of the book's built page in media-harakat-books (scripts/build.py output),
    or, for books with "html" (the tafsirs), of that file in media-harakat-books/pdf/ (their build_pdf.py
    with KEEP_HTML=1): everything after the cover section."""
    slug = b['slug']
    if b.get('html'):
        page = open(os.path.join(SRC, b['html']), encoding='utf8').read()
        body = re.search(r'class="cover".*?</section>\n(.*)\n</body>', page, re.S)
        if not body: raise SystemExit(f"{slug}: no text in {b['html']}")
        return '', body.group(1)
    src_html = os.path.join(BOOKS, slug, 'index.html')
    if os.path.exists(src_html):
        page = open(src_html, encoding='utf8').read()
        sub = re.search(r'<p class="sub">(.*?)</p>', page)
        body = re.search(r'<section>\n(.*)\n</section>', page, re.S)
        if not body: raise SystemExit(f'{slug}: no text in books/{slug}/index.html (run build.py there)')
        return (sub.group(1) if sub else ''), body.group(1)
    pub_html = os.path.join(PUB, slug, 'index.html')
    if os.path.exists(pub_html):
        page = open(pub_html, encoding='utf8').read()
        sub = re.search(r'<p class="sub">(.*?)</p>', page)
        body = re.search(r'<article class="text">\n(.*)\n[ \t]*</article>', page, re.S)
        if not body: raise SystemExit(f'{slug}: no text in public/{slug}/index.html')
        return (sub.group(1) if sub else ''), body.group(1)
    raise FileNotFoundError(src_html)


# «إبلاغ عن خطأ»: public/report.js shows it once functions/api/report.js has its GitHub token;
# a report becomes an issue in this repo. Words: the button, the box's hint, send/cancel, sent/failed.
REPORT = '''  <div class="report" hidden>
    <button type="button" class="btn light" id="report-open">إبلاغ عن خطأ</button>
    <form id="report-form" hidden>
      <textarea name="text" rows="4" maxlength="3000" required placeholder="ما الخطأ؟"></textarea>
      <input name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="hp">
      <div class="row"><button class="btn" type="submit">إرسال</button> <button class="btn light" type="button" id="report-cancel">إلغاء</button></div>
    </form>
    <p class="msg ok" hidden>تم الإرسال</p>
    <p class="msg fail" hidden>تعذر الإرسال</p>
  </div>'''


def write_book_page(b, pages, urls, fname, aslug, og_img=''):
    sub, body = book_text(b)
    # Keep imported note numbers visible when the source omits the target.
    if b['slug'] in ('rajihi-qaidat-ahl-as-sunnah-fi-rahmat-ahl-al-bida', 'rajihi-sharh-ar-risalah-al-muhimmah-ibn-saud'):
        anchors = set(re.findall(r'(?:name|id)="(_ftn[0-9]+)"', body))
        body = re.sub(r' href="#(_ftn[0-9]+)"', lambda m: m[0] if m[1] in anchors else '', body)
    if b.get('harakat') is not False:  # years in words (vowelled), website only; never in an unvowelled book
        sub, body = years_to_words(sub), years_to_words(body)
    src_links = ' '.join(f'<a class="btn light" href="{esc(u.strip())}" target="_blank" rel="noopener">المصدر{"" if len(urls) == 1 else " " + ar(n)}</a>'
                         for n, u in enumerate(urls, 1))
    ld = {'@context': 'https://schema.org', '@type': 'Book', 'name': bare(b['title']), 'alternateName': b['title'], 'inLanguage': 'ar',
          'author': {'@type': 'Person', 'name': b['author']}, 'url': f"{SITE}/{b['slug']}/"}
    if pages: ld['numberOfPages'] = pages  # no "pdf" in books.json = no PDF, no page count
    ld['isAccessibleForFree'] = True
    if pages:
        ld['workExample'] = {'@type': 'Book', 'bookFormat': 'https://schema.org/EBook', 'encodingFormat': 'application/pdf',
                             'url': f"{SITE}/pdf/{b['slug']}.pdf"}
    desc = '، '.join(x for x in (b['title'], b['author'], plain(sub)) if x)
    ex_js = f'<script src="{asset("../", "exercises.js")}" defer></script>\n' if b.get('exercises') else ''
    if pages:
        pdf_btn = f'    <a class="btn" href="../pdf/{b["slug"]}.pdf" target="_blank" rel="noopener">فتح PDF</a>\n'
    else:
        pdf_btn = ''
    orig_pdf_btn = f'    <a class="btn light" data-orig-pdf href="../pdf/{esc(b["orig_pdf"])}" target="_blank" rel="noopener">PDF الأصلي</a>\n' if b.get('orig_pdf') else ''
    pg_txt = f'، {ar(pages)} صفحة' if pages else ''
    page = head(f"{b['title']} — {b['author']} | {NAME}", '../', b['slug'], desc, ld,
                og_img=og_img, og_alt=f"{b['title']} — {b['author']} | {NAME}") + f'''<body>
<main class="read">
  <header class="topbar" id="top">
  {HOME_LINK}
  {THEME_BTN}
  </header>
  <h1>{esc(b['title'])}</h1>
  <p class="sub">{sub}</p>
  <div class="actions">
{pdf_btn}{orig_pdf_btn}    {src_links}
    <span class="meta"><a class="src" href="../{aslug}/">{esc(b['author'])}</a>{pg_txt}</span>
  </div>
  <article class="text">
{body}
  </article>
{REPORT}
</main>
<script src="{asset('../', 'notes.js')}" defer></script>
{ex_js}<script src="{asset('../', 'progress.js')}" defer></script>
<script src="{asset('../', 'report.js')}" defer></script>
<script src="{asset('../', 'toc.js')}" defer></script>
<script src="{asset('../', 'reader.js')}" defer></script>
<script src="{asset('../', 'beginner.js')}" defer></script>
</body>
</html>
'''
    os.makedirs(os.path.join(PUB, b['slug']), exist_ok=True)
    out_path = os.path.join(PUB, b['slug'], 'index.html')
    raw_bytes = page.encode('utf8')
    open(out_path, 'wb').write(raw_bytes)
    return len(raw_bytes)


SEARCH = """<script>
const norm = t => t.replace(/[\\u064B-\\u065F\\u0670\\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
const arN = n => '(' + String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) + ')';
const count = (el, n) => { const s = el && el.querySelector(':scope > span'); if (s) s.textContent = arN(n); };
// Cache normalized title + author text per li.book (account.js adds «متابعة القراءة» copies dynamically).
const T = new WeakMap();
const tx = li => {
  let v = T.get(li);
  if (v !== undefined) return v;
  const h = li.querySelector('.info .book-title, .info h3');
  const sec = li.closest('section.v-author'), grp = li.closest('section.v-science .group'), meta = li.querySelector('.meta');
  const who = sec ? (sec.querySelector('h2')?.textContent || '') : grp ? (grp.querySelector('h3.kind')?.textContent || '') : (meta ? meta.textContent : '');
  v = norm((h ? h.textContent : '') + ' ' + who);
  T.set(li, v);
  return v;
};
// Lazy-build the author page's «حسب العلم» view from .va-kind books so author pages don't duplicate DOM subtrees.
let aSciBuilt = false;
function buildAuthorScience() {
  if (aSciBuilt) return;
  const el = document.getElementById('author-sci-data');
  const sec = document.getElementById('author-sci');
  if (!el || !sec) { aSciBuilt = true; return; }
  aSciBuilt = true;
  const map = new Map();
  for (const li of document.querySelectorAll('section.va-kind li.book')) {
    const a = li.querySelector('.info .book-title a, .info h3 a'), m = a && a.getAttribute('href').match(/([a-z0-9-]+)\\/$/);
    if (m) map.set(m[1], li);
  }
  const frag = document.createDocumentFragment();
  for (const [sid, sci, slugs] of JSON.parse(el.textContent)) {
    const div = document.createElement('div'); div.className = 'group top'; div.id = sid;
    const h3 = document.createElement('h3'); h3.className = 'kind';
    h3.append(sci + ' ');
    const sp = document.createElement('span'); sp.textContent = arN(slugs.length);
    h3.appendChild(sp);
    const ul = document.createElement('ul');
    for (const s of slugs) {
      const src = map.get(s);
      if (src) { const c = src.cloneNode(true); c.hidden = false; ul.appendChild(c); }
    }
    if (ul.children.length) { div.append(h3, ul); frag.appendChild(div); }
  }
  sec.appendChild(frag);
  if (window.KM && window.KM.render) window.KM.render(); else apply();
}
const q = document.getElementById('q'), clr = document.getElementById('q-clear'), hb = [...document.querySelectorAll('.harakat button')];
// harakat filter («الكل» / «مشكولة» / «غير مشكولة»), remembered in this browser; li.nh = book without harakat
let hv = 'all';
try { if (hb.length) hv = localStorage.getItem('harakat') || 'all'; } catch (e) {}
const okH = nh => hv === 'all' || (hv === '1') !== nh;
function apply() {
  const raw = q.value, words = norm(raw).split(/\\s+/).filter(Boolean), searching = words.length > 0;
  if (clr) clr.hidden = !raw;
  for (const li of document.querySelectorAll('.book')) {
    li.hidden = !okH(li.classList.contains('nh')) || (searching && !words.every(w => tx(li).includes(w)));
  }
  for (const g of document.querySelectorAll('section:not(#soon) .group')) {
    const n = g.querySelectorAll('.book:not([hidden])').length;
    g.hidden = !n; count(g.querySelector('h3.kind'), n);
  }
  let any = false;
  const aSciMode = document.documentElement.dataset.aview === 'science';
  const hasAView = !!document.querySelector('.views [data-aview]');
  for (const sec of document.querySelectorAll('section')) {
    if (sec.id === 'soon' || (!sec.classList.contains('va-science') && !sec.querySelector('.book'))) {
      sec.hidden = searching || hv !== 'all'; continue;
    }
    if (sec.classList.contains('va-science') && !aSciBuilt) continue;
    const shown = sec.querySelector('.book:not([hidden])');
    sec.hidden = !shown;
    if (shown && !sec.classList.contains('recent')) {
      if (hasAView) {
        if (aSciMode ? !sec.classList.contains('va-kind') : !sec.classList.contains('va-science')) any = true;
      } else {
        any = true;
      }
    }
    if (sec.classList.contains('recent')) count(sec.querySelector('h2'), sec.querySelectorAll('.book:not([hidden])').length);
  }
  for (const a of document.querySelectorAll('nav.authors a[data-s]')) {
    if (a.closest('.va-science') && !aSciBuilt) continue;
    const target = document.getElementById(a.dataset.s);
    const n = target ? target.querySelectorAll('.book:not([hidden])').length : 0;
    a.hidden = !n; count(a, n);
  }
  for (const a of document.querySelectorAll('nav.authors a:not([data-s])')) a.hidden = searching || hv !== 'all';
  for (const b of hb) b.setAttribute('aria-pressed', b.dataset.h === hv);
  document.getElementById('none').hidden = any;
}
let qTimer = null;
q.addEventListener('input', () => {
  clearTimeout(qTimer);
  if (clr) clr.hidden = !q.value;
  if (!q.value) { apply(); return; }
  qTimer = setTimeout(apply, 75);
});
if (clr) clr.addEventListener('click', () => { q.value = ''; clearTimeout(qTimer); apply(); q.focus(); });
q.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (q.value) { q.value = ''; clearTimeout(qTimer); apply(); } else q.blur();
  }
});
document.addEventListener('keydown', e => {
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const t = document.activeElement, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
    e.preventDefault(); q.focus(); q.select();
  }
});
for (const b of hb) b.addEventListener('click', () => {
  hv = b.dataset.h;
  try { if (hv === 'all') localStorage.removeItem('harakat'); else localStorage.setItem('harakat', hv); } catch (e) {}
  apply();
});
document.addEventListener('km:aview', e => { if (e.detail === 'science') { if (!aSciBuilt) buildAuthorScience(); else apply(); } else apply(); });
try {
  const initQ = new URLSearchParams(location.search).get('q');
  if (initQ) q.value = initQ;
} catch (e) {}
if (document.documentElement.dataset.aview === 'science') buildAuthorScience();
if (hb.length || q.value) apply();
window.applyFilter = apply;
let settleCancel = null;
function settle(id) {
  if (settleCancel) settleCancel();
  const t = document.getElementById(id); if (!t) return;
  let n = 0, raf = 0, stopped = false;
  const stop = () => { stopped = true; cancelAnimationFrame(raf); for (const ev of ['wheel','touchstart','pointerdown','keydown']) removeEventListener(ev, stop); settleCancel = null; };
  settleCancel = stop;
  for (const ev of ['wheel','touchstart','pointerdown','keydown']) addEventListener(ev, stop, { passive: true });
  const go = () => { if (stopped) return; t.scrollIntoView(); if (++n < 10) raf = requestAnimationFrame(go); else stop(); };
  go();
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const id = decodeURIComponent(a.getAttribute('href').slice(1));
  if (!document.getElementById(id)) return;
  e.preventDefault(); history.pushState(null, '', '#' + id); settle(id);
});
if (location.hash) addEventListener('load', () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (/^sc-\\d+$/.test(id) && document.getElementById('author-sci-data')) {
    const b = document.querySelector('.views button[data-aview="science"]');
    if (b && document.documentElement.dataset.aview !== 'science') b.click();
  }
  settle(id);
});
</script>"""

HOME_SEARCH = """<script>
(function () {
  const norm = t => t.replace(/[\\u064B-\\u065F\\u0670\\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase()
    .replace(/[^a-z0-9\\u0621-\\u063a\\u0641-\\u064a\\u0660-\\u0669]+/g, ' ')
    .replace(/الاربعون/g, 'الاربعين').replace(/عبد +ال/g, 'عبدال').trim();
  const arDig = n => String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const arN = n => '(' + arDig(n) + ')';
  const count = (el, n) => { const s = el && el.querySelector(':scope > span'); if (s) s.textContent = arN(n); };
  const rawEl = document.getElementById('home-data-link') || document.getElementById('home-data');
  if (!rawEl) return;
  let AUTHORS = [], BOOKS = null, SLUGS = [], AV_LIST = [], SV_LIST = [];
  const NORM = Object.create(null);
  const AV_MAP = new Map();
  const SV_MAP = new Map();
  let ready = false;
  const pendingEnsure = [];

  const decorators = [];
  let savedOnly = false, savedSet = null;
  const q = document.getElementById('q'), clr = document.getElementById('q-clear'), hb = [...document.querySelectorAll('.harakat button')];
  let preference = null, hv = '1';
  try { preference = localStorage.getItem('harakat'); } catch (e) {}

  let curWords = [], curSearching = false, curSig = '';
  const okSlug = slug => {
    const b = BOOKS && BOOKS[slug];
    if (!b) return false;
    if (savedOnly && (!savedSet || !savedSet[slug])) return false;
    const nh = !!b[4];
    if (hv !== 'all' && (hv === '1') === nh) return false;
    if (curSearching && !curWords.every(w => NORM[slug].includes(w))) return false;
    return true;
  };

  function tr(k, fb) {
    if (window.KM_I18N && window.KM_I18N.t) {
      const v = window.KM_I18N.t(k);
      if (v && v !== k) return v;
    }
    return fb;
  }

  function buildLi(slug, opts) {
    const b = BOOKS[slug];
    if (!b) return null;
    const [title, aIdx, pages, urls, nh] = b;
    const li = document.createElement('li');
    li.className = 'book' + (nh ? ' nh' : '');
    li.dataset.slug = slug;
    const info = document.createElement('div');
    info.className = 'info';
    const bt = document.createElement('div');
    bt.className = 'book-title';
    const a = document.createElement('a');
    a.href = slug + '/';
    a.dir = 'rtl';
    a.textContent = title;
    bt.appendChild(a);
    info.appendChild(bt);
    const meta = document.createElement('span');
    meta.className = 'meta';
    const parts = [];
    const status = document.createElement('span');
    status.className = 'vowel-status';
    const lang = document.documentElement.lang;
    const labels = {ar:['مشكول','غير مشكول'], en:['Vowelled','Unvowelled'], fr:['Vocalisé','Non vocalisé']};
    status.textContent = (labels[lang] || labels.ar)[nh ? 1 : 0];
    parts.push(status);
    if (opts && opts.who && AUTHORS[aIdx]) parts.push(document.createTextNode(AUTHORS[aIdx]));
    if (pages) parts.push(document.createTextNode(arDig(pages) + '\\u00A0صفحة'));
    if (urls && urls.length) {
      const span = document.createElement('span');
      const lang = (window.KM_I18N && window.KM_I18N.lang) ? window.KM_I18N.lang() : 'ar';
      const srcLbl = tr('source', 'المصدر');
      urls.forEach((u, idx) => {
        if (idx > 0) span.appendChild(document.createTextNode(' '));
        const sa = document.createElement('a');
        sa.className = 'src';
        sa.href = u;
        sa.target = '_blank';
        sa.rel = 'noopener';
        const suffix = urls.length === 1 ? '' : ' ' + (lang === 'ar' ? arDig(idx + 1) : String(idx + 1));
        sa.textContent = srcLbl + suffix;
        span.appendChild(sa);
      });
      parts.push(span);
    }
    parts.forEach((p, idx) => {
      if (idx > 0) meta.appendChild(document.createTextNode(' · '));
      meta.appendChild(p);
    });
    info.appendChild(meta);
    li.appendChild(info);
    if (pages) {
      const pdf = document.createElement('a');
      pdf.className = 'btn';
      pdf.href = 'pdf/' + slug + '.pdf';
      pdf.target = '_blank';
      pdf.rel = 'noopener';
      pdf.textContent = tr('open_pdf', 'فتح PDF');
      li.appendChild(pdf);
    }
    return li;
  }

  function clearSection(sec) {
    const groups = sec.querySelectorAll(':scope > .group');
    for (let i = 0; i < groups.length; i++) groups[i].remove();
    delete sec.dataset.sig;
  }

  function renderSection(sec) {
    if (!ready || !sec || sec.hidden || sec.dataset.sig === curSig) return;
    clearSection(sec);
    const sid = sec.id;
    const isSci = sec.classList.contains('v-science');
    const groups = isSci ? SV_MAP.get(sid) : AV_MAP.get(sid);
    if (!groups) { sec.dataset.sig = curSig; return; }
    const frag = document.createDocumentFragment();
    for (let i = 0; i < groups.length; i++) {
      let label, cls, slugs;
      if (isSci) {
        label = AUTHORS[groups[i][0]] || '';
        cls = 'sub';
        slugs = groups[i][1];
      } else {
        label = groups[i][0];
        cls = 'sub';
        slugs = groups[i][1];
      }
      const matched = [];
      for (let j = 0; j < slugs.length; j++) if (okSlug(slugs[j])) matched.push(slugs[j]);
      if (!matched.length) continue;
      const div = document.createElement('div');
      div.className = 'group ' + cls;
      if (label) {
        const h3 = document.createElement('h3');
        h3.className = 'kind';
        h3.append(label + ' ');
        const sp = document.createElement('span');
        sp.textContent = arN(matched.length);
        h3.appendChild(sp);
        div.appendChild(h3);
      }
      const ul = document.createElement('ul');
      for (let j = 0; j < matched.length; j++) {
        const li = buildLi(matched[j]);
        if (li) ul.appendChild(li);
      }
      div.appendChild(ul);
      frag.appendChild(div);
    }
    sec.appendChild(frag);
    sec.dataset.sig = curSig;
    for (let d = 0; d < decorators.length; d++) {
      try { decorators[d](sec); } catch (e) {}
    }
  }

  let io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(entries => {
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          const sec = entries[i].target;
          renderSection(sec);
          io.unobserve(sec);
        }
      }
    }, { rootMargin: '900px 0px' });
  }

  const recentTx = new WeakMap();
  const rtx = li => {
    let v = recentTx.get(li);
    if (v !== undefined) return v;
    const h = li.querySelector('.info .book-title, .info h3'), meta = li.querySelector('.meta');
    v = norm((h ? h.textContent : '') + ' ' + (meta ? meta.textContent : ''));
    recentTx.set(li, v);
    return v;
  };

  function apply() {
    if (!ready) return;
    const raw = q.value;
    curWords = norm(raw).split(/\\s+/).filter(Boolean);
    curSearching = curWords.length > 0;
    const hint = {ar:'ابحث عن كتاب أو مؤلف أو موضوع', en:'Search by book, author or subject', fr:'Rechercher un livre, un auteur ou un sujet'};
    q.placeholder = hint[document.documentElement.lang] || hint.ar;
    q.setAttribute('aria-label', q.placeholder);
    hv = preference || (curSearching || savedOnly ? 'all' : '1');
    document.getElementById('picks').hidden = curSearching || savedOnly || hv === '0';
    document.getElementById('overview').hidden = curSearching || savedOnly;
    if (clr) clr.hidden = !raw;
    const sciMode = document.documentElement.dataset.view === 'science';
    curSig = (sciMode ? 's' : 'a') + '|' + hv + '|' + (savedOnly ? '1' : '0') + '|' + curWords.join(' ');

    if (io) io.disconnect();

    // Update static recent / reading sections
    for (const sec of document.querySelectorAll('section.recent')) {
      let n = 0;
      for (const li of sec.querySelectorAll('li.book')) {
        const slug = li.dataset.slug || (li.querySelector('.info .book-title a, .info h3 a')?.getAttribute('href') || '').replace(/^\\.\\.\\//, '').replace(/^\\/|\\/$/g, '');
        const show = slug && BOOKS[slug] ? (sec.id === 'reading' && !preference && !curSearching && !savedOnly || okSlug(slug)) : ((!savedOnly || li.dataset.offlineSaved === '1') && (hv === 'all' || (hv === '1') !== li.classList.contains('nh')) && (!curSearching || curWords.every(w => rtx(li).includes(w))));
        li.hidden = !show;
        if (show) n++;
      }
      sec.hidden = !n;
      count(sec.querySelector('h2'), n);
    }

    // Coming soon & extra coming-soon author sections
    for (const sec of document.querySelectorAll('section#soon, section.v-author[id^="x"]')) {
      sec.hidden = curSearching || hv !== 'all' || savedOnly;
    }

    // Count matches per section in memory & lazily render active view
    const activeCls = sciMode ? 'v-science' : 'v-author';
    const inactiveCls = sciMode ? 'v-author' : 'v-science';
    for (const sec of document.querySelectorAll('section.' + inactiveCls)) {
      if (sec.id && !sec.id.startsWith('x')) clearSection(sec);
    }

    const counts = Object.create(null);
    const activeData = sciMode ? SV_LIST : AV_LIST;
    for (let i = 0; i < activeData.length; i++) {
      const sid = activeData[i][0], groups = activeData[i][1];
      let n = 0;
      for (let g = 0; g < groups.length; g++) {
        const slugs = groups[g][1];
        for (let k = 0; k < slugs.length; k++) if (okSlug(slugs[k])) n++;
      }
      counts[sid] = n;
    }

    const visibleSecs = [];
    let any = false;
    for (const sec of document.querySelectorAll('section.' + activeCls)) {
      if (sec.id.startsWith('x')) continue;
      const n = counts[sec.id] || 0;
      sec.hidden = !n;
      if (n) {
        any = true;
        sec.style.setProperty('--n', String(n));
        if (sec.dataset.sig !== curSig) clearSection(sec);
        visibleSecs.push(sec);
      } else {
        clearSection(sec);
      }
    }

    // Eagerly render top sections (or all when narrow result set) and lazy-observe the rest
    const eager = visibleSecs.length <= 12 ? visibleSecs.length : 4;
    for (let i = 0; i < visibleSecs.length; i++) {
      if (i < eager || !io) renderSection(visibleSecs[i]);
      else io.observe(visibleSecs[i]);
    }

    // Update nav chip counts & visibility from in-memory counts
    for (const a of document.querySelectorAll('nav.authors a[data-s]')) {
      const isSciChip = a.classList.contains('v-science');
      if (isSciChip !== sciMode) continue;
      const n = counts[a.dataset.s] || 0;
      a.hidden = !n;
      count(a, n);
    }
    for (const a of document.querySelectorAll('nav.authors a:not([data-s])')) a.hidden = curSearching || hv !== 'all' || savedOnly;
    for (const b of hb) b.setAttribute('aria-pressed', b.dataset.h === hv);
    document.getElementById('none').hidden = any;
  }

  let qTimer = null;
  q.addEventListener('input', () => {
    clearTimeout(qTimer);
    if (clr) clr.hidden = !q.value;
    if (!q.value) { apply(); return; }
    qTimer = setTimeout(apply, 60);
  });
  if (clr) clr.addEventListener('click', () => { q.value = ''; clearTimeout(qTimer); apply(); q.focus(); });
  q.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (q.value) { q.value = ''; clearTimeout(qTimer); apply(); } else q.blur();
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const t = document.activeElement, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
      e.preventDefault(); q.focus(); q.select();
    }
  });
  for (const b of hb) b.addEventListener('click', () => {
    preference = b.dataset.h;
    try { localStorage.setItem('harakat', preference); } catch (e) {}
    apply();
  });
  document.addEventListener('km:view', () => apply());
  document.addEventListener('km:lang', () => {
    for (const sec of document.querySelectorAll('section.v-author[data-sig], section.v-science[data-sig]')) delete sec.dataset.sig;
    apply();
  });

  window.KM_CATALOG = {
    has: slug => !!(BOOKS && BOOKS[slug]),
    buildLi: (slug, opts) => (BOOKS ? buildLi(slug, opts) : null),
    ensure: id => { if (!ready) { pendingEnsure.push(id); return; } const s = document.getElementById(id); if (s) renderSection(s); },
    decorate: fn => {
      decorators.push(fn);
      if (ready) {
        for (const sec of document.querySelectorAll('section.v-author[data-sig], section.v-science[data-sig]')) {
          try { fn(sec); } catch (e) {}
        }
      }
    },
    setSavedFilter: (on, map) => { savedOnly = !!on; savedSet = map || null; if (ready) apply(); }
  };
  window.applyFilter = () => { if (ready) apply(); };

  try {
    const initQ = new URLSearchParams(location.search).get('q');
    if (initQ) q.value = initQ;
  } catch (e) {}

  function initData(HD) {
    const P = HD.p || [];
    AUTHORS = HD.a || [];
    BOOKS = Object.create(null);
    SLUGS = new Array(HD.b.length);
    for (let i = 0; i < HD.b.length; i++) {
      const row = HD.b[i];
      const slug = row[0], title = row[1], aIdx = row[2], pages = row[3] || 0, rawU = row[4] || [], nh = row[5] || 0;
      const urls = new Array(rawU.length);
      for (let j = 0; j < rawU.length; j++) {
        const u = rawU[j];
        urls[j] = Array.isArray(u) ? (P[u[0]] + u[1]) : u;
      }
      SLUGS[i] = slug;
      BOOKS[slug] = [title, aIdx, pages, urls, nh];
      NORM[slug] = norm(title + ' ' + (AUTHORS[aIdx] || ''));
    }
    AV_LIST = HD.av.map(x => [x[0], x[1].map(g => [g[0], g[1].map(idx => SLUGS[idx])])]);
    SV_LIST = HD.sv.map(x => [x[0], x[1].map(g => [g[0], g[1].map(idx => SLUGS[idx])])]);
    for (let i = 0; i < AV_LIST.length; i++) AV_MAP.set(AV_LIST[i][0], AV_LIST[i][1]);
    for (const [id, groups] of SV_LIST) {
      SV_MAP.set(id, groups);
      const subject = norm(document.getElementById(id)?.querySelector('h2')?.textContent || '');
      for (const [, slugs] of groups) for (const slug of slugs) NORM[slug] += ' ' + subject;
    }
    ready = true;
    // Deferred account.js may have looked up reading history before the catalog arrived.
    if (window.KM?.render) window.KM.render();
    else apply();
    while (pendingEnsure.length) {
      const s = document.getElementById(pendingEnsure.shift());
      if (s) renderSection(s);
    }
  }

  const dataUrl = rawEl.getAttribute('href');
  if (dataUrl) {
    fetch(dataUrl).then(r => {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(initData).catch(() => {});
  } else {
    initData(JSON.parse(rawEl.textContent));
  }

  let settleCancel = null;
  function settle(id) {
    if (settleCancel) settleCancel();
    const t = document.getElementById(id); if (!t) return;
    if (t.classList.contains('v-author') || t.classList.contains('v-science')) renderSection(t);
    let n = 0, raf = 0, stopped = false;
    const stop = () => { stopped = true; cancelAnimationFrame(raf); for (const ev of ['wheel','touchstart','pointerdown','keydown']) removeEventListener(ev, stop); settleCancel = null; };
    settleCancel = stop;
    for (const ev of ['wheel','touchstart','pointerdown','keydown']) addEventListener(ev, stop, { passive: true });
    const go = () => { if (stopped) return; t.scrollIntoView(); if (++n < 10) raf = requestAnimationFrame(go); else stop(); };
    go();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const id = decodeURIComponent(a.getAttribute('href').slice(1));
    if (id === 'top') { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (!document.getElementById(id)) return;
    e.preventDefault(); history.pushState(null, '', '#' + id); settle(id);
  });
  if (location.hash) addEventListener('load', () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (/^s\\d+$/.test(id) && document.documentElement.dataset.view !== 'science') {
      const b = document.querySelector('.views button[data-view="science"]');
      if (b) b.click();
    }
    settle(id);
  });
})();
</script>"""
FILTER = '<div class="views harakat" role="group"><button type="button" data-h="all">الكل</button><button type="button" data-h="1">مشكولة</button><button type="button" data-h="0">غير مشكولة</button></div>'
BAR = f'<div class="bar"><div class="search-field">{SEARCH_ICO}<input id="q" type="search" dir="auto" placeholder="ابحث عن كتاب أو مؤلف" aria-label="ابحث عن كتاب أو مؤلف" autocomplete="off"><button id="q-clear" type="button" hidden aria-label="مسح" title="مسح">×</button></div></div>'
BAR_AUTHOR = f'<div class="bar"><div class="search-field">{SEARCH_ICO}<input id="q" type="search" dir="auto" placeholder="ابحث عن كتاب" aria-label="ابحث عن كتاب" autocomplete="off"><button id="q-clear" type="button" hidden aria-label="مسح" title="مسح">×</button></div></div>'


def author_slug(i, author):
    """Folder of the author's own page: books.json "author_slugs", else a<n>."""
    return data.get('author_slugs', {}).get(author) or f'a{i + 1}'


def book_item(b, pages, fname, urls, up='', who=False):
    links = ' '.join(f'<a class="src" href="{esc(u.strip())}" target="_blank" rel="noopener">المصدر{"" if len(urls) == 1 else " " + ar(n)}</a>'
                     for n, u in enumerate(urls, 1))
    nh = ' nh' if b.get('harakat') is False else ''
    meta = ' · '.join(x for x in (esc(b["author"]) if who else '', f'{ar(pages)} صفحة' if pages else '', links) if x)
    if pages:
        pdf_btn = f'<a class="btn" href="{up}pdf/{b["slug"]}.pdf" target="_blank" rel="noopener">فتح PDF</a>'
    else:
        pdf_btn = ''
    return f'<li class="book{nh}" data-slug="{esc(b["slug"])}"><div class="info"><div class="book-title"><a href="{up}{b["slug"]}/" dir="rtl">{esc(b["title"])}</a></div><span class="meta">{meta}</span></div>{pdf_btn}</li>'


sections, nav = [], []
INFO = {}  # slug → (pages or None, PDF file name, source links), for the «بماذا يبدأ طالب العلم؟» page
by_sci = {}  # subject → [(author, slug)]
recent = {'a': [], 'v': []}  # (time, li) for «أُضيفت حديثًا» / «شُكِّلت حديثًا»
HOME_AUTHORS = []
HOME_AUTHOR_IDX = {}
HOME_BOOKS = {}
HOME_AV = []
CAT_SCIENCES = list(SCI['order']) + [OTHER]
CAT_SCI_IDX = {s: idx for idx, s in enumerate(CAT_SCIENCES)}
CAT_AUTHORS = []
CAT_BOOKS = []
OG_SPECS = []
AUTHOR_VIEWS = '<div class="views" role="group"><button type="button" data-aview="kind">حسب النوع</button><button type="button" data-aview="science">حسب العلم</button></div>'
for i, author in enumerate(data['authors']):
    aslug = author_slug(i, author)
    items, sub_items = [], []
    author_by_sci = {}
    mine_b = []
    for b in data['books']:
        if b['author'] != author: continue
        if not b.get('pdf'):  # new books have no PDF (Bilal's order, 2 Dec 2026)
            mine_b.append((None, b)); continue
        src_pdf = os.path.join(SRC, b['pdf'])
        dst = os.path.join(PUB, 'pdf', b['slug'] + '.pdf')
        if os.path.exists(src_pdf):
            if not os.path.exists(dst) or not filecmp.cmp(src_pdf, dst, shallow=False):
                shutil.copyfile(src_pdf, dst)
        elif not os.path.exists(dst):
            raise FileNotFoundError(src_pdf)
        mine_b.append((pdf_page_count(dst), b))
    mine_b.sort(key=lambda x: (FIRST_POS.get((author, x[1]['slug']), 1e9), x[0] or 1e9))  # "first" groups in their order, the rest shortest to longest
    author_cat_idx = len(CAT_AUTHORS)
    if mine_b:
        CAT_AUTHORS.append({'s': aslug, 'n': author, 'c': len(mine_b)})
        HOME_AUTHOR_IDX[author] = len(HOME_AUTHORS)
        HOME_AUTHORS.append(author)
    for pages, b in mine_b:
        fname = esc(b['title'].replace('؟', '').replace('/', ' ') + '.pdf')
        urls = sources(b)
        sci = SCI['books'].get(b['slug'])
        if sci not in SCI['order']:
            print(f"warning: {b['slug']} has no subject in sciences.json: listed under «{OTHER}»"); sci = OTHER
        base_kind = kind(b, urls)
        b_og = book_og_spec(b['slug'], b['title'], b['author'], sci, base_kind, pages, b.get('harakat') is not False)
        OG_SPECS.append(b_og)
        html_size = write_book_page(b, pages, urls, fname, aslug, og_img=f"{SITE}/og/{b['slug']}.jpg?v={b_og['hash']}")
        INFO[b['slug']] = (pages, fname, urls)
        k = IN_GROUP.get((author, b['slug'])) or base_kind
        items.append((k, b['slug']))
        sub_items.append((k, book_item(b, pages, fname, urls, '../')))
        hb = [b['title'], HOME_AUTHOR_IDX[author], pages or 0, [u.strip() for u in urls], 1 if b.get('harakat') is False else 0]
        HOME_BOOKS[b['slug']] = hb
        for key, times in (('a', ADDED), ('v', VOWELLED)):
            if b['slug'] in times:
                recent[key].append((times[b['slug']], book_item(b, pages, fname, urls, who=True).replace('<li class="book', f'<li data-t="{times[b["slug"]]}" class="book', 1)))
        by_sci.setdefault(sci, []).append((author, b['slug']))
        author_by_sci.setdefault(sci, []).append(b['slug'])
        entry = {'s': b['slug'], 't': b['title'], 'a': author_cat_idx, 'c': CAT_SCI_IDX[sci], 'b': html_size}
        if os.path.exists(os.path.join(PUB, 'exercises', b['slug'] + '.json')):
            entry['e'] = 1
        CAT_BOOKS.append(entry)
    if items:
        sid = f'a{i + 1}'
        nav.append(f'<a class="v-author" data-s="{sid}" href="{aslug}/">{esc(author)} <span>({ar(len(items))})</span></a>')
        av_groups = []
        for k, label in LABELS.items():
            slugs = [sl for kk, sl in items if kk == k]
            if slugs: av_groups.append([label, 'sub', slugs])
        HOME_AV.append([sid, av_groups])
        sections.append(f'  <section class="v-author" id="{sid}" style="--n:{len(items)}">\n    <h2><a href="{aslug}/">{esc(author)}</a></h2>\n  </section>')
        kinds = [k for k in LABELS if LABELS[k] and any(kk == k for kk, _ in sub_items)]
        author_scis = [(f'sc-{j + 1}', sci, author_by_sci[sci]) for j, sci in enumerate(SCI['order'] + [OTHER]) if sci in author_by_sci]
        has_sci_view = len(author_scis) > 1
        has_hfilter = len({b.get('harakat') is False for b in data['books'] if b['author'] == author}) > 1
        if has_sci_view:
            acontrols = f'<div class="controls">{AUTHOR_VIEWS}{FILTER if has_hfilter else ""}</div>'
            jump_kind = '<nav class="authors kinds va-kind">' + ''.join(f'<a data-s="k-{k}" href="#k-{k}">{esc(LABELS[k])} <span>({ar(sum(1 for kk, _ in sub_items if kk == k))})</span></a>' for k in kinds) + '</nav>' if len(kinds) > 1 else ''
            jump_sci = '<nav class="authors kinds va-science">' + ''.join(f'<a data-s="{scid}" href="#{scid}">{esc(sci)} <span>({ar(len(slugs))})</span></a>' for scid, sci, slugs in author_scis) + '</nav>'
            jump = (jump_kind + '\n  ' if jump_kind else '') + jump_sci
            asecs = '  <section class="va-kind">\n' + grouped(sub_items, 'top') + '\n  </section>\n  <section class="va-science" id="author-sci"></section>'
            _asci_dump = json.dumps([[scid, sci, slugs] for scid, sci, slugs in author_scis], ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
            asci_json = f'<script id="author-sci-data" type="application/json">{_asci_dump}</script>\n'
        else:
            acontrols = FILTER if has_hfilter else ''
            jump = '<nav class="authors kinds">' + ''.join(f'<a data-s="k-{k}" href="#k-{k}">{esc(LABELS[k])} <span>({ar(sum(1 for kk, _ in sub_items if kk == k))})</span></a>' for k in kinds) + '</nav>' if len(kinds) > 1 else ''
            asecs = '  <section>\n' + grouped(sub_items, 'top') + '\n  </section>'
            asci_json = ''
        author_ld = {
            '@context': 'https://schema.org',
            '@type': 'ProfilePage',
            'url': f'{SITE}/{aslug}/',
            'inLanguage': 'ar',
            'mainEntity': {
                '@type': 'Person',
                'name': bare(author),
                'alternateName': author,
                'url': f'{SITE}/{aslug}/',
            },
        }
        vow_count = sum(1 for _, bb in mine_b if bb.get('harakat') is not False)
        top_scis = [s for s, _ in sorted(((s, len(sl)) for s, sl in author_by_sci.items() if s != OTHER), key=lambda x: (-x[1], x[0]))]
        a_og = author_og_spec(aslug, author, len(items), vow_count, top_scis)
        OG_SPECS.append(a_og)
        apage = head(f'{author} | {NAME}', '../', aslug, f"{NAME}: مؤلفات {author} ({len(items)} كتابا)", author_ld,
                     og_img=f"{SITE}/og/{aslug}.jpg?v={a_og['hash']}", og_alt=f"مُؤَلَّفَاتُ {author} | {NAME}") + f'''<body>
<main>
  <header class="topbar" id="top">
  {HOME_LINK}
  {THEME_BTN}
  </header>
  <h1>{esc(author)}</h1>
  {acontrols}
  {BAR_AUTHOR}
  {jump}
{asecs}
  <p id="none" hidden>لا توجد نتائج</p>
</main>
{asci_json}{SEARCH}
</body>
</html>
'''
        os.makedirs(os.path.join(PUB, aslug), exist_ok=True)
        open(os.path.join(PUB, aslug, 'index.html'), 'w', encoding='utf8').write(apage)

HOME_SV = []
for j, sci in enumerate(SCI['order'] + [OTHER]):
    if sci not in by_sci and sci == OTHER: continue
    sid, pairs = f's{j + 1}', by_sci.get(sci, [])
    nav.append(f'<a class="v-science" data-s="{sid}" href="#{sid}">{esc(sci)} <span>({ar(len(pairs))})</span></a>')
    groups = []
    for author in data['authors']:
        mine = [slug for a, slug in pairs if a == author]
        if mine: groups.append([HOME_AUTHOR_IDX[author], mine])
    HOME_SV.append([sid, groups])
    sections.append(f'  <section class="v-science" id="{sid}" style="--n:{len(pairs)}">\n    <h2>{esc(sci)}</h2>\n  </section>')
# «قريبًا»: books and authors on the way (coming.json, hand-edited; drop an entry once its book is live)
COMING = json.load(open(os.path.join(ROOT, 'coming.json'), encoding='utf8'))
live = {bare(plain(b['title'])) for b in data['books']}
soon = [c for c in COMING['books'] if bare(c['title']) not in live]
if soon or COMING['authors']:
    nav.append('<a href="#soon">قريبًا</a>')
    lis = '\n'.join(f'    <li class="soon-book"><span class="t">{esc(c["title"])}</span><span class="meta">{esc(c["author"])}</span></li>' for c in soon)
    chips = ''.join(f'<span>{esc(a)}</span>' for a in COMING['authors'])
    sections.append(f'''  <section id="soon">
    <h2>قريبًا</h2>
''' + (f'''  <div class="group top">
    <h3 class="kind">كتب <span>({ar(len(soon))})</span></h3>
    <ul>
{lis}
    </ul>
  </div>
''' if soon else '') + (f'''  <div class="group top">
    <h3 class="kind">المؤلفون <span>({ar(len(COMING['authors']))})</span></h3>
    <p class="soon-authors">{chips}</p>
  </div>
''' if COMING['authors'] else '') + '  </section>')
# author view also lists authors whose books are still to come
_have = {a for a in data['authors'] if any(b['author'] == a for b in data['books'])}
_extra = [a for a in COMING['authors'] if a not in _have] + [a for a in dict.fromkeys(c['author'] for c in soon) if a not in _have and a not in COMING['authors']]
_base = sum(1 for x in sections if 'class="v-author"' in x)
for k, a in enumerate(_extra):
    mine = [c for c in soon if c['author'] == a]
    lis = '\n'.join(f'    <li class="soon-book"><span class="t">{esc(c["title"])}</span></li>' for c in mine)
    body = f'\n    <ul>\n{lis}\n    </ul>' if mine else ''
    nav.insert(_base + k, f'<a class="v-author" href="#x{k + 1}">{esc(a)}</a>')
    sections.insert(_base + k, f'  <section class="v-author" id="x{k + 1}">\n    <h2>{esc(a)}</h2>{body}\n  </section>')
# newest first, above the author buttons (shown in both views)
_rec = []
for key, sid, label in (('a', 'new', 'أُضيفت حديثًا'), ('v', 'vowelled', 'شُكِّلت حديثًا')):
    lis = [li for t, li in sorted(recent[key], key=lambda x: -x[0])]
    if lis:
        _rec.append(f'  <section class="recent" id="{sid}">\n    <details><summary><h2>{label} <span>({ar(len(lis))})</span></h2></summary>\n    <ul>\n' + '\n'.join(lis) + '\n    </ul>\n    </details>\n  </section>')
RECENTS_HTML = ('  <div class="recents">\n' + '\n'.join(_rec) + '\n  </div>\n') if _rec else ''
# keeps only books done in the last 48 hours (avoids midnight drop-off), before SEARCH counts;
# recent sections start folded by default
RECENT = """<script>
for (const sec of document.querySelectorAll('section.recent')) {
  const cutoff = Date.now() - 48 * 3600 * 1000;
  for (const li of sec.querySelectorAll('li[data-t]')) if (li.dataset.t * 1000 < cutoff) li.remove();
  const n = sec.querySelectorAll('li.book').length, c = sec.querySelector('h2 > span');
  if (!n) { sec.remove(); continue; }
  if (c) c.textContent = '(' + String(n).replace(/[0-9]/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) + ')';
}
const rw = document.querySelector('.recents');
if (rw && !rw.querySelector('section.recent')) rw.remove();
</script>
"""
# «بماذا يبدأ طالب العلم؟» (Bilal's order): hidden from the homepage & sitemap for now;
# reading.json and /ibtida/ generator stay intact so it can be restored anytime.
READING = json.load(open(os.path.join(ROOT, 'reading.json'), encoding='utf8'))
START, START_T = 'ibtida', 'بماذا يبدأ طالب العلم؟'
START_LINK = '<div class="quick-links"></div>'
def start_page():
    by_slug = {b['slug']: b for b in data['books']}
    nav, secs = [], []
    for i, s in enumerate(READING['shaykhs'], 1):
        groups = []
        for st in s['steps']:
            lis = []
            for bk in st['books']:
                b = by_slug.get(bk.get('slug'))
                if bk.get('slug') and not b: raise SystemExit(f"reading.json: no book {bk['slug']}")
                if b: lis.append(book_item(b, *INFO[b['slug']], '../', who=True)); continue
                t = esc(bk['title'])
                if bk.get('href'): t = f'<a href="../{esc(bk["href"])}/">{t}</a>'  # several volumes: the author's page
                lis.append(f'    <li class="soon-book{" here" if bk.get("href") else ""}"><span class="t">{t}</span>' + (f'<span class="meta">{esc(bk["author"])}</span>' if bk.get('author') else '') + '</li>')
            groups.append(f'  <div class="group sub">\n    <h3 class="kind">{esc(st["science"])}</h3>\n    <ol class="order">\n' + '\n'.join(lis) + '\n    </ol>\n  </div>')
        quote = '\n'.join('\n'.join(f'      <p>{esc(q)}</p>' for q in w['text'])
                          + f'\n      <p class="meta"><a class="src" href="{esc(w["source"])}" target="_blank" rel="noopener">المصدر</a></p>' for w in s['said'])
        nav.append(f'<a href="#sh{i}">{esc(s["name"])}</a>')
        secs.append(f'''  <section id="sh{i}">
    <h2>{esc(s['name'])}</h2>
    <details class="said"><summary>كلام الشيخ</summary>
{quote}
    </details>
''' + '\n'.join(groups) + '\n  </section>')
    page = head(f'{START_T} | {NAME}', '../', START, f"{NAME}: {START_T} " + '، '.join(s['name'] for s in READING['shaykhs']), noindex=True) + f'''<body>
<main>
  <header class="topbar">
  {HOME_LINK}
  {THEME_BTN}
  </header>
  <h1>{START_T}</h1>
  <nav class="authors">{''.join(nav)}</nav>
{chr(10).join(secs)}
</main>
</body>
</html>
'''
    os.makedirs(os.path.join(PUB, START), exist_ok=True)
    open(os.path.join(PUB, START, 'index.html'), 'w', encoding='utf8').write(page)
start_page()
write_dev_pages(ROOT, PUB, SUPPORT, data, READING, COMING, INFO, head, THEME_BTN)
VIEWS = '<div class="views" role="group"><button type="button" data-view="author">حسب المؤلف</button><button type="button" data-view="science">حسب العلم</button></div>'
# Compact and externalize home-data into a content-hashed immutable JSON file under public/data/.
_slug_list = list(HOME_BOOKS.keys())
_slug_idx = {s: i for i, s in enumerate(_slug_list)}
_pf_counts = {}
for _hb in HOME_BOOKS.values():
    for _u in _hb[3]:
        _pm = re.match(r'^https?://[^/]+/(?:[^/]+/)?', _u)
        if _pm:
            _p = _pm.group(0)
            _pf_counts[_p] = _pf_counts.get(_p, 0) + 1
_pf_list = [p for p, c in sorted(_pf_counts.items(), key=lambda x: (-x[1], x[0])) if c >= 3]
def _enc_url(u):
    for idx, p in enumerate(_pf_list):
        if u.startswith(p):
            return [idx, u[len(p):]]
    return u
_b_comp = []
for _s in _slug_list:
    _title, _ai, _pages, _urls, _nh = HOME_BOOKS[_s]
    _eu = [_enc_url(u) for u in _urls]
    _row = [_s, _title, _ai]
    if _nh:
        _row.extend([_pages, _eu, 1])
    elif _eu:
        _row.extend([_pages, _eu])
    elif _pages:
        _row.append(_pages)
    _b_comp.append(_row)
_av_comp = []
for _sid, _grps in HOME_AV:
    _cg = []
    for _g in _grps:
        if isinstance(_g, list) and len(_g) == 3:
            _cg.append([_g[0], [_slug_idx[sl] for sl in _g[2]]])
    _av_comp.append([_sid, _cg])
_sv_comp = [[_sid, [[_ai, [_slug_idx[sl] for sl in _sls]] for _ai, _sls in _grps]] for _sid, _grps in HOME_SV]
_home_bytes = json.dumps(
    {'p': _pf_list, 'a': HOME_AUTHORS, 'b': _b_comp, 'av': _av_comp, 'sv': _sv_comp},
    ensure_ascii=False, separators=(',', ':')
).encode('utf8')
_home_hash = hashlib.sha256(_home_bytes).hexdigest()[:10]
_data_dir = os.path.join(PUB, 'data')
os.makedirs(_data_dir, exist_ok=True)
_home_name = f'home.{_home_hash}.json'
for _old in os.listdir(_data_dir):
    if _old.startswith('home.') and _old.endswith('.json') and _old != _home_name:
        os.remove(os.path.join(_data_dir, _old))
open(os.path.join(_data_dir, _home_name), 'wb').write(_home_bytes)
HOME_DATA_URL = f'/data/{_home_name}'
HOME_DATA_PRELOAD = f'<link rel="preload" id="home-data-link" href="{HOME_DATA_URL}" as="fetch" crossorigin>\n'

HOME_OG_DESC = 'كُتُبُ السَّلَفِ الصَّالِحِ وَعُلَمَاءِ أَهْلِ السُّنَّةِ بِالشَّكْلِ الْكَامِلِ — قِرَاءَةٌ مَجَّانِيَّةٌ لِطُلَّابِ الْعِلْمِ'
HOME_META_DESC = f'{NAME}: {HOME_OG_DESC} ({len(data["books"])} كتابًا لـ {len(CAT_AUTHORS)} مؤلفًا).'
HOME_LD = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    'name': NAME,
    'alternateName': 'كُتُبٌ مَشْكُولَةٌ',
    'url': f'{SITE}/',
    'inLanguage': 'ar',
    'description': bare(HOME_OG_DESC),
    'potentialAction': {
        '@type': 'SearchAction',
        'target': f'{SITE}/?q={{search_term_string}}',
        'query-input': 'required name=search_term_string',
    },
}
PICKS = ('ibn-taymiyyah-al-aqidah-al-wasitiyyah', 'ibn-uthaymeen-usul-fit-tafsir', 'albani-sahih-al-adab-al-mufrad')
PICK_LINKS = ''.join(
    f'<a href="{slug}/" dir="rtl"><strong>{esc(HOME_BOOKS[slug][0].split(":")[0])}</strong>'
    f'<small>{esc(HOME_AUTHORS[HOME_BOOKS[slug][1]])}</small></a>'
    for slug in PICKS if slug in HOME_BOOKS and not HOME_BOOKS[slug][4]
)
HOME_STYLE = """<style>
#overview{display:flex;flex-wrap:wrap;gap:.2rem 1rem;justify-content:space-between;align-items:center;margin:.6rem 0;color:var(--muted);font-size:1.05rem}
#overview[hidden],#picks[hidden]{display:none}
#overview b,#picks strong,.vowel-status{color:var(--accent)}
#picks{margin:1rem 0}
#picks>div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.65rem;margin-top:.35rem}
#picks a{display:flex;flex-direction:column;justify-content:center;text-decoration:none;background:var(--card);border:1px solid var(--line);border-inline-start:4px solid var(--accent);border-radius:7px;padding:.8rem 1rem;line-height:1.65}
#picks a:hover{border-color:var(--accent)}
#picks small,.nh .vowel-status{color:var(--muted)}
@media(max-width:680px){
 #overview{justify-content:center;line-height:1.5;font-size:1rem}
 #picks>div{grid-template-columns:1fr;gap:.4rem}
 #picks a{padding:.4rem .75rem;font-size:1.1rem}
}
</style>"""
HOME_FOOTER = (
    '  <footer class="site-footer">\n'
    '    <p class="sf-note" data-i18n="footer_note">كُتُبٌ مَشْكُولَةٌ — مَكْتَبَةٌ مَجَّانِيَّةٌ لِكُتُبِ السَّلَفِ الصَّالِحِ وَعُلَمَاءِ أَهْلِ السُّنَّةِ بِالشَّكْلِ الْكَامِلِ</p>\n'
    '    <p class="sf-meta"><a href="#top" class="sf-top" data-i18n="to_top">أعلى الصفحة</a></p>\n'
    '  </footer>\n'
)
page = head(NAME, '', '', HOME_META_DESC, HOME_LD,
            og_title='كُتُبٌ مَشْكُولَةٌ', og_desc=HOME_OG_DESC, extra_head=HOME_DATA_PRELOAD + HOME_STYLE) + f'''<body>
<main class="home-page">
  <header class="hero" id="top">
  {THEME_BTN}
  <h1>كتب مشكولة</h1>
  {START_LINK}
  </header>
  <div id="overview">
    <b><span class="lang-ar">مكتبة مجانية للقراءة والتحميل</span><span class="lang-en" hidden>Read and download for free</span><span class="lang-fr" hidden>Lecture et téléchargement gratuits</span></b>
    <span class="sf-counts" data-books="{len(data["books"])}" data-authors="{len(CAT_AUTHORS)}">{ar(len(data["books"]))} كِتَابًا · {ar(len(CAT_AUTHORS))} مُؤَلِّفًا</span>
  </div>
  <div class="controls">{VIEWS}{FILTER}</div>
  {BAR}
{RECENTS_HTML}  <aside id="picks">
    <b><span class="lang-ar">مختارات مشكولة</span><span class="lang-en" hidden>Vowelled selections</span><span class="lang-fr" hidden>Livres vocalisés à découvrir</span></b>
    <div>{PICK_LINKS}</div>
  </aside>
  <nav class="authors">{''.join(nav)}</nav>
{chr(10).join(sections)}
  <p id="none" hidden>لا توجد نتائج</p>
{HOME_FOOTER}</main>
{RECENT}{HOME_SEARCH}
</body>
</html>
'''
open(os.path.join(PUB, 'index.html'), 'w', encoding='utf8').write(page)

# Generate public/catalog.json (compact offline catalog for PWA & Android APK) and stamp public/sw.js.
# Only precache the minimal homepage shell on SW install; extra fonts, PNG icons, catalog.json,
# and book-only JS are runtime-cached on demand by sw.js.
_core_js = ('account.js', 'i18n.js', 'offline.js', 'theme.js')
_shell_assets = (
    ['/', HOME_DATA_URL, '/manifest.webmanifest', asset('', 'site.css')]
    + [asset('', f) for f in _core_js if os.path.exists(os.path.join(PUB, f))]
    + ['/fonts/LotusLinotype-Light.woff2?v=3', '/icons/icon.svg']
)
_sw_tpl_path = os.path.join(ROOT, 'scripts', 'sw_template.js')
_sw_tpl = open(_sw_tpl_path, encoding='utf8').read()
_ver_h = hashlib.sha256(('\n'.join(_shell_assets) + '\n' + _sw_tpl).encode('utf8')).hexdigest()[:10]
if OTHER not in by_sci and CAT_SCIENCES and CAT_SCIENCES[-1] == OTHER:
    CAT_SCIENCES.pop()
_catalog_obj = {
    'v': _ver_h,
    'totalBooks': len(CAT_BOOKS),
    'shell': _shell_assets,
    'authors': CAT_AUTHORS,
    'sciences': CAT_SCIENCES,
    'books': CAT_BOOKS,
}
open(os.path.join(PUB, 'catalog.json'), 'w', encoding='utf8').write(
    json.dumps(_catalog_obj, ensure_ascii=False, separators=(',', ':'))
)
_sw_out = _sw_tpl.replace('__SHELL_VERSION__', _ver_h).replace(
    '__SHELL_ASSETS__', json.dumps(_shell_assets, ensure_ascii=False)
)
open(os.path.join(PUB, 'sw.js'), 'w', encoding='utf8').write(_sw_out)

ensure_og_images(OG_SPECS)
open(os.path.join(PUB, 'sitemap.xml'), 'w', encoding='utf8').write(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + ''.join(f'<url><loc>{u}</loc></url>\n' for u in sorted(set(URLS))) + '</urlset>\n')
open(os.path.join(PUB, 'robots.txt'), 'w').write(f'User-agent: *\nAllow: /\nDisallow: /dev/\nSitemap: {SITE}/sitemap.xml\n')
print(len(data['books']), 'books,', len(set(URLS)), 'pages in sitemap.xml, sw v=' + _ver_h)
