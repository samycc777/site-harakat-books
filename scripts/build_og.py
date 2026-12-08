#!/usr/bin/env python3
"""Generate 1200x630 baseline 4:2:0 sRGB JPEG Open Graph preview images for mashkula.com
(WhatsApp, Telegram, X, Facebook, iMessage) using the site's Amiri font:
  - public/og-preview.jpg (+ public/og-image.jpg): site-wide homepage card
  - public/og/<slug>.jpg: per-book card (title, author, science, harakat status, pages/kind)
  - public/og/<author-slug>.jpg: per-author card (scholar name, book count, vowelled count, sciences)

Incremental via scripts/og-manifest.json so only new/changed books or authors are rendered.
Can be imported by scripts/sync.py under system python3 (no third-party imports at module level)."""
import argparse
import base64
import concurrent.futures
import glob
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, 'fonts-src')
PUB = os.path.join(ROOT, 'public')
OG_DIR = os.path.join(PUB, 'og')
OUT_HOME = os.path.join(PUB, 'og-preview.jpg')
OUT_HOME_LEGACY = os.path.join(PUB, 'og-image.jpg')
MANIFEST_PATH = os.path.join(ROOT, 'scripts', 'og-manifest.json')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
FALLBACK_VENV_PYTHONS = [
    os.path.expanduser('~/hudhaify-tafsir-bot/.venv/bin/python3'),
    os.path.expanduser('~/.venv/bin/python3'),
]

TEMPLATE_VERSION = 'v1'
JPEG_QUALITY = 80

DIG = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')


def ar(n):
    return str(n).translate(DIG)


def bare(s):
    return re.sub(r'[\u064B-\u065F\u0670]', '', s)


SCI_VOWELLED = {
    'العقيدة': 'الْعَقِيدَةُ',
    'المنهج': 'الْمَنْهَجُ',
    'النصائح': 'النَّصَائِحُ',
    'الخطب': 'الْخُطَبُ',
    'طلب العلم': 'طَلَبُ الْعِلْمِ',
    'الأدب': 'الْأَدَبُ',
    'الحديث': 'الْحَدِيثُ',
    'علوم الحديث وأصوله': 'عُلُومُ الْحَدِيثِ وَأُصُولُهُ',
    'الفقه': 'الْفِقْهُ',
    'أصول الفقه وقواعده': 'أُصُولُ الْفِقْهِ وَقَوَاعِدُهُ',
    'التفسير': 'التَّفْسِيرُ',
    'أصول التفسير وقواعده': 'أُصُولُ التَّفْسِيرِ وَقَوَاعِدُهُ',
    'الأديان والفرق': 'الْأَدْيَانُ وَالْفِرَقُ',
    'الردود': 'الرُّدُودُ',
    'الدعوة': 'الدَّعْوَةُ',
    'تزكية النفس': 'تَزْكِيَةُ النَّفْسِ',
    'الدعاء والذكر': 'الدُّعَاءُ وَالذِّكْرُ',
    'علوم العربية': 'عُلُومُ الْعَرَبِيَّةِ',
    'السير': 'السِّيَرُ',
    'أخرى': 'أُخْرَى',
}

KIND_BADGE = {
    'article': 'مَقَالٌ',
    'fatwa': 'فَتْوَى',
}


def ar_pages(n):
    if n == 1:
        return 'صَفْحَةٌ وَاحِدَةٌ'
    if n == 2:
        return 'صَفْحَتَانِ'
    r = n % 100
    if 3 <= r <= 10:
        return f'{ar(n)} صَفَحَاتٍ'
    if 11 <= r <= 99:
        return f'{ar(n)} صَفْحَةً'
    return f'{ar(n)} صَفْحَةٍ'


def ar_books(n):
    if n == 1:
        return 'كِتَابٌ وَاحِدٌ'
    if n == 2:
        return 'كِتَابَانِ'
    r = n % 100
    if 3 <= r <= 10:
        return f'{ar(n)} كُتُبٍ'
    if 11 <= r <= 99:
        return f'{ar(n)} كِتَابًا'
    return f'{ar(n)} كِتَابٍ'


def spec_hash(payload):
    raw = json.dumps({'v': TEMPLATE_VERSION, **payload}, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    return hashlib.sha256(raw.encode('utf8')).hexdigest()[:8]


def book_og_spec(slug, title, author, sci, kind_key, pages, vowelled):
    pills = []
    if sci and sci != 'أخرى':
        pills.append([SCI_VOWELLED.get(sci, sci), False])
    if kind_key in KIND_BADGE:
        pills.append([KIND_BADGE[kind_key], False])
    if vowelled:
        pills.append(['بِالشَّكْلِ الْكَامِلِ', True])
    if pages:
        pills.append([ar_pages(pages), False])
    payload = {
        'slug': slug,
        'kicker': '',
        'title': title,
        'author': author,
        'vowelled': bool(vowelled),
        'pills': pills,
    }
    payload['hash'] = spec_hash(payload)
    return payload


def author_og_spec(slug, author, total_books, vowelled_books, top_sciences):
    pills = [[ar_books(total_books), False]]
    if vowelled_books > 0:
        if vowelled_books == total_books:
            pills.append(['بِالشَّكْلِ الْكَامِلِ', True])
        else:
            pills.append([f'{ar(vowelled_books)} بِالشَّكْلِ الْكَامِلِ', True])
    scis = [SCI_VOWELLED.get(s, s) for s in top_sciences if s and s != 'أخرى']
    if scis:
        chosen = []
        for s in scis[:3]:
            cand = '، '.join(chosen + [s])
            if chosen and len(bare(cand)) > 36:
                break
            chosen.append(s)
        if chosen:
            pills.append(['، '.join(chosen), False])
    payload = {
        'slug': slug,
        'kicker': 'مُؤَلَّفَاتُ',
        'title': author,
        'author': '',
        'vowelled': False,
        'pills': pills,
    }
    payload['hash'] = spec_hash(payload)
    return payload


def title_style(title, vowelled):
    n = len(bare(title))
    if n <= 18:
        return 84, 1.56 if vowelled else 1.42
    if n <= 32:
        return 68, 1.58 if vowelled else 1.44
    if n <= 52:
        return 58, 1.60 if vowelled else 1.46
    if n <= 82:
        return 50, 1.60 if vowelled else 1.46
    if n <= 125:
        return 42, 1.60 if vowelled else 1.46
    return 35, 1.58 if vowelled else 1.46


def load_manifest():
    if os.path.exists(MANIFEST_PATH):
        try:
            return json.load(open(MANIFEST_PATH, encoding='utf8'))
        except (ValueError, OSError):
            return {}
    return {}


def save_manifest(manifest):
    os.makedirs(os.path.dirname(MANIFEST_PATH), exist_ok=True)
    with open(MANIFEST_PATH, 'w', encoding='utf8') as f:
        json.dump(manifest, f, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def _card_shell_html():
    amiri_reg = base64.b64encode(open(os.path.join(FONTS, 'Amiri-Regular.woff2'), 'rb').read()).decode('ascii')
    amiri_bold = base64.b64encode(open(os.path.join(FONTS, 'Amiri-Bold.woff2'), 'rb').read()).decode('ascii')
    return f'''<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<style>
@font-face {{
  font-family: "Amiri";
  src: url("data:font/woff2;base64,{amiri_reg}") format("woff2");
  font-weight: 400;
}}
@font-face {{
  font-family: "Amiri";
  src: url("data:font/woff2;base64,{amiri_bold}") format("woff2");
  font-weight: 700;
}}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{ width: 1200px; height: 630px; overflow: hidden; background: #082b35; }}
.card {{
  position: relative; width: 1200px; height: 630px;
  display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  padding: 48px 84px 44px;
  background:
    radial-gradient(ellipse 68% 64% at 50% 38%, rgba(32, 134, 156, 0.52) 0%, rgba(18, 88, 106, 0.24) 48%, rgba(7, 34, 43, 0) 80%),
    radial-gradient(circle at 50% 50%, #125668 0%, #0b3a47 56%, #06212a 100%);
  overflow: hidden;
}}
.pattern, .frame-svg {{ position: absolute; inset: 0; width: 1200px; height: 630px; pointer-events: none; }}
.vignette {{
  position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse 58% 60% at 50% 48%, rgba(12, 57, 70, 0.72) 0%, rgba(9, 44, 54, 0.20) 60%, rgba(4, 20, 26, 0.52) 100%);
}}
.brand-top {{
  position: relative; z-index: 2; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center; gap: 14px;
}}
.brand-top .hair {{
  width: 72px; height: 1px;
  background: linear-gradient(90deg, rgba(236, 212, 162, 0) 0%, rgba(236, 212, 162, 0.58) 100%);
}}
.brand-top .hair.left {{
  background: linear-gradient(270deg, rgba(236, 212, 162, 0) 0%, rgba(236, 212, 162, 0.58) 100%);
}}
.brand-emblem {{ width: 44px; height: 40px; filter: drop-shadow(0 2px 10px rgba(0, 0, 0, 0.3)); }}
.brand-name {{
  font-family: "Amiri", serif; font-weight: 700; font-size: 29px; line-height: 1.5;
  color: #f2dca9; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.28);
}}
.center {{
  position: relative; z-index: 2;
  flex: 1; min-height: 0; width: 100%;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center;
}}
.kicker {{
  font-family: "Amiri", serif; font-weight: 400; font-size: 26px; line-height: 1.5;
  color: rgba(242, 220, 169, 0.88); margin-bottom: -4px;
}}
h1 {{
  font-family: "Amiri", serif; font-weight: 700;
  color: #fdf9ef; text-shadow: 0 4px 26px rgba(0, 0, 0, 0.36);
  max-width: 1016px;
  text-wrap: balance;
  padding: 12px 8px 6px;
}}
h1.clamped {{
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
  overflow: hidden;
  padding-top: 16px;
}}
.divider {{ display: flex; align-items: center; justify-content: center; gap: 16px; margin: 10px 0 12px; width: 390px; flex-shrink: 0; }}
.divider .line {{ flex: 1; height: 1.5px; background: linear-gradient(90deg, rgba(236, 212, 162, 0) 0%, rgba(236, 212, 162, 0.72) 55%, rgba(236, 212, 162, 0.90) 100%); }}
.divider .line.right {{ background: linear-gradient(270deg, rgba(236, 212, 162, 0) 0%, rgba(236, 212, 162, 0.72) 55%, rgba(236, 212, 162, 0.90) 100%); }}
.author {{
  font-family: "Amiri", serif; font-weight: 400; font-size: 38px; line-height: 1.5;
  color: #f4e8cc; text-shadow: 0 2px 14px rgba(0, 0, 0, 0.3);
  max-width: 980px;
}}
.pills {{
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center;
  gap: 14px; margin-top: 18px;
}}
.pills.no-author {{ margin-top: 10px; }}
.pill {{
  display: inline-flex; align-items: center; gap: 8px;
  padding: 8px 24px 9px; border-radius: 999px;
  border: 1px solid rgba(236, 212, 162, 0.38);
  background: rgba(5, 25, 32, 0.46);
  font-family: "Amiri", serif; font-weight: 400; font-size: 25px; line-height: 1.55;
  color: #f2e8d4;
}}
.pill.gold {{
  border-color: rgba(242, 220, 169, 0.75);
  background: rgba(242, 220, 169, 0.15);
  color: #fbecc3;
  font-weight: 700;
}}
.footer {{
  position: relative; z-index: 2; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
}}
.domain-wrap {{
  display: inline-flex; align-items: center; padding: 6px 28px;
  border-radius: 999px; border: 1px solid rgba(236, 212, 162, 0.38); background: rgba(5, 25, 32, 0.46);
}}
.domain {{
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif;
  font-size: 20px; font-weight: 500; letter-spacing: 0.15em; color: #f0d7a0; direction: ltr; line-height: 1.2;
}}
</style>
</head>
<body>
  <div class="card">
    <svg class="pattern" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="islamic-star" width="96" height="96" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#edd49f" stroke-opacity="0.10" stroke-width="1">
            <rect x="24" y="24" width="48" height="48"/>
            <rect x="24" y="24" width="48" height="48" transform="rotate(45 48 48)"/>
            <polygon points="48,30 66,48 48,66 30,48" stroke-opacity="0.08"/>
            <path d="M0 0 L24 24 M96 0 L72 24 M0 96 L24 72 M96 96 L72 72" stroke-opacity="0.065"/>
            <path d="M48 0 L48 14 M48 82 L48 96 M0 48 L14 48 M82 48 L96 48" stroke-opacity="0.075"/>
          </g>
        </pattern>
      </defs>
      <rect width="1200" height="630" fill="url(#islamic-star)"/>
    </svg>
    <div class="vignette"></div>
    <svg class="frame-svg" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="gold-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f6e3b8" stop-opacity="0.72"/>
          <stop offset="50%" stop-color="#d4b170" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#f6e3b8" stop-opacity="0.72"/>
        </linearGradient>
      </defs>
      <rect x="26" y="26" width="1148" height="578" rx="14" fill="none" stroke="url(#gold-grad)" stroke-width="2.2"/>
      <rect x="38" y="38" width="1124" height="554" rx="8" fill="none" stroke="#edd49f" stroke-opacity="0.28" stroke-width="1"/>
      <g fill="#09303c" stroke="#edd49f" stroke-opacity="0.68" stroke-width="1.4">
        <g transform="translate(38,38)"><rect x="-8.5" y="-8.5" width="17" height="17"/><rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)"/><circle r="3" fill="#f0d7a0" stroke="none"/></g>
        <g transform="translate(1162,38)"><rect x="-8.5" y="-8.5" width="17" height="17"/><rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)"/><circle r="3" fill="#f0d7a0" stroke="none"/></g>
        <g transform="translate(38,592)"><rect x="-8.5" y="-8.5" width="17" height="17"/><rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)"/><circle r="3" fill="#f0d7a0" stroke="none"/></g>
        <g transform="translate(1162,592)"><rect x="-8.5" y="-8.5" width="17" height="17"/><rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)"/><circle r="3" fill="#f0d7a0" stroke="none"/></g>
      </g>
    </svg>
    <div class="brand-top">
      <span class="hair"></span>
      <svg class="brand-emblem" viewBox="0 0 240 210" xmlns="http://www.w3.org/2000/svg">
        <g fill="none" stroke="#f2dca9" stroke-width="10" stroke-linecap="round" stroke-linejoin="round">
          <path d="M100 54 c0 15 20 15 20 0 c0 15 20 15 20 0"/>
          <path d="M104 29 L138 17"/>
        </g>
        <g fill="none" stroke="#fdf9ef" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M120 96 C102 82 67 80 38 86 L38 180 C68 174 101 178 120 192 C139 178 172 174 202 180 L202 86 C173 80 138 82 120 96 Z"/>
          <path d="M120 96 L120 192"/>
        </g>
      </svg>
      <span class="brand-name">كُتُبٌ مَشْكُولَةٌ</span>
      <span class="hair left"></span>
    </div>
    <div class="center" id="center">
      <div class="kicker" id="kicker" style="display:none"></div>
      <h1 id="title"></h1>
      <div class="divider">
        <span class="line right"></span>
        <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <rect x="6" y="6" width="12" height="12" fill="none" stroke="#f0d7a0" stroke-width="1.5"/>
          <rect x="6" y="6" width="12" height="12" fill="none" stroke="#f0d7a0" stroke-width="1.5" transform="rotate(45 12 12)"/>
          <circle cx="12" cy="12" r="2.3" fill="#f0d7a0"/>
        </svg>
        <span class="line"></span>
      </div>
      <div class="author" id="author"></div>
      <div class="pills" id="pills"></div>
    </div>
    <div class="footer">
      <div class="domain-wrap"><span class="domain">mashkula.com</span></div>
    </div>
  </div>
</body>
</html>'''


def _home_html():
    return f'''<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<style>
@font-face {{
  font-family: "Amiri";
  src: url("file://{FONTS}/Amiri-Regular.woff2") format("woff2");
  font-weight: 400;
}}
@font-face {{
  font-family: "Amiri";
  src: url("file://{FONTS}/Amiri-Bold.woff2") format("woff2");
  font-weight: 700;
}}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{ width: 1200px; height: 630px; overflow: hidden; background: #082b35; }}
.card {{
  position: relative; width: 1200px; height: 630px;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  background:
    radial-gradient(ellipse 68% 64% at 50% 38%, rgba(32, 134, 156, 0.52) 0%, rgba(18, 88, 106, 0.24) 48%, rgba(7, 34, 43, 0) 80%),
    radial-gradient(circle at 50% 50%, #125668 0%, #0b3a47 56%, #06212a 100%);
  overflow: hidden;
}}
.pattern, .frame-svg {{ position: absolute; inset: 0; width: 1200px; height: 630px; pointer-events: none; }}
.vignette {{
  position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(ellipse 54% 56% at 50% 48%, rgba(12, 57, 70, 0.72) 0%, rgba(9, 44, 54, 0.20) 60%, rgba(4, 20, 26, 0.50) 100%);
}}
.content {{
  position: relative; z-index: 2;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center; padding: 0 88px;
}}
.emblem {{ width: 102px; height: 94px; margin-bottom: 24px; filter: drop-shadow(0 6px 22px rgba(0, 0, 0, 0.34)); }}
h1 {{
  font-family: "Amiri", serif; font-weight: 700; font-size: 116px; line-height: 1.32;
  color: #fdf9ef; text-shadow: 0 4px 26px rgba(0, 0, 0, 0.34);
}}
.divider {{ display: flex; align-items: center; justify-content: center; gap: 18px; margin: 18px 0 22px; width: 480px; }}
.divider .line {{ flex: 1; height: 1.5px; background: linear-gradient(90deg, rgba(236, 212, 162, 0) 0%, rgba(236, 212, 162, 0.75) 55%, rgba(236, 212, 162, 0.92) 100%); }}
.divider .line.right {{ background: linear-gradient(270deg, rgba(236, 212, 162, 0) 0%, rgba(236, 212, 162, 0.75) 55%, rgba(236, 212, 162, 0.92) 100%); }}
.subtitle {{
  font-family: "Amiri", serif; font-weight: 400; font-size: 38px; line-height: 1.58;
  color: #f0e6d0; text-shadow: 0 2px 14px rgba(0, 0, 0, 0.28);
}}
.domain-wrap {{
  margin-top: 30px; display: inline-flex; align-items: center; padding: 9px 30px;
  border-radius: 999px; border: 1px solid rgba(236, 212, 162, 0.40); background: rgba(5, 25, 32, 0.44);
}}
.domain {{
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif;
  font-size: 22px; font-weight: 500; letter-spacing: 0.15em; color: #f0d7a0; direction: ltr; line-height: 1.2;
}}
</style>
</head>
<body>
  <div class="card">
    <svg class="pattern" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="islamic-star" width="96" height="96" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#edd49f" stroke-opacity="0.10" stroke-width="1">
            <rect x="24" y="24" width="48" height="48"/>
            <rect x="24" y="24" width="48" height="48" transform="rotate(45 48 48)"/>
            <polygon points="48,30 66,48 48,66 30,48" stroke-opacity="0.08"/>
            <path d="M0 0 L24 24 M96 0 L72 24 M0 96 L24 72 M96 96 L72 72" stroke-opacity="0.065"/>
            <path d="M48 0 L48 14 M48 82 L48 96 M0 48 L14 48 M82 48 L96 48" stroke-opacity="0.075"/>
          </g>
        </pattern>
      </defs>
      <rect width="1200" height="630" fill="url(#islamic-star)"/>
    </svg>
    <div class="vignette"></div>
    <svg class="frame-svg" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="gold-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f6e3b8" stop-opacity="0.72"/>
          <stop offset="50%" stop-color="#d4b170" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#f6e3b8" stop-opacity="0.72"/>
        </linearGradient>
      </defs>
      <rect x="26" y="26" width="1148" height="578" rx="14" fill="none" stroke="url(#gold-grad)" stroke-width="2.2"/>
      <rect x="38" y="38" width="1124" height="554" rx="8" fill="none" stroke="#edd49f" stroke-opacity="0.28" stroke-width="1"/>
      <g fill="#09303c" stroke="#edd49f" stroke-opacity="0.68" stroke-width="1.4">
        <g transform="translate(38,38)"><rect x="-8.5" y="-8.5" width="17" height="17"/><rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)"/><circle r="3" fill="#f0d7a0" stroke="none"/></g>
        <g transform="translate(1162,38)"><rect x="-8.5" y="-8.5" width="17" height="17"/><rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)"/><circle r="3" fill="#f0d7a0" stroke="none"/></g>
        <g transform="translate(38,592)"><rect x="-8.5" y="-8.5" width="17" height="17"/><rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)"/><circle r="3" fill="#f0d7a0" stroke="none"/></g>
        <g transform="translate(1162,592)"><rect x="-8.5" y="-8.5" width="17" height="17"/><rect x="-8.5" y="-8.5" width="17" height="17" transform="rotate(45)"/><circle r="3" fill="#f0d7a0" stroke="none"/></g>
      </g>
    </svg>
    <div class="content">
      <svg class="emblem" viewBox="0 0 240 210" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="emb-glow" cx="50%" cy="48%" r="50%">
            <stop offset="0%" stop-color="#f2dca9" stop-opacity="0.22"/>
            <stop offset="100%" stop-color="#f2dca9" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <circle cx="120" cy="105" r="98" fill="url(#emb-glow)"/>
        <g fill="none" stroke="#f2dca9" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M100 54 c0 15 20 15 20 0 c0 15 20 15 20 0"/>
          <path d="M104 29 L138 17"/>
        </g>
        <g fill="none" stroke="#fdf9ef" stroke-width="7.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M120 96 C102 82 67 80 38 86 L38 180 C68 174 101 178 120 192 C139 178 172 174 202 180 L202 86 C173 80 138 82 120 96 Z"/>
          <path d="M120 96 L120 192"/>
        </g>
        <g stroke="#f2dca9" stroke-opacity="0.72" stroke-width="4.4" stroke-linecap="round">
          <path d="M58 114 Q79 110 100 116"/><path d="M58 135 Q79 131 100 137"/><path d="M58 156 Q79 152 100 158"/>
          <path d="M140 116 Q161 110 182 114"/><path d="M140 137 Q161 131 182 135"/><path d="M140 158 Q161 152 182 156"/>
        </g>
      </svg>
      <h1>كُتُبٌ مَشْكُولَةٌ</h1>
      <div class="divider">
        <span class="line right"></span>
        <svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <rect x="6" y="6" width="12" height="12" fill="none" stroke="#f0d7a0" stroke-width="1.5"/>
          <rect x="6" y="6" width="12" height="12" fill="none" stroke="#f0d7a0" stroke-width="1.5" transform="rotate(45 12 12)"/>
          <circle cx="12" cy="12" r="2.3" fill="#f0d7a0"/>
        </svg>
        <span class="line"></span>
      </div>
      <p class="subtitle">كُتُبُ السَّلَفِ الصَّالِحِ وَعُلَمَاءِ أَهْلِ السُّنَّةِ بِالشَّكْلِ الْكَامِلِ</p>
      <div class="domain-wrap"><span class="domain">mashkula.com</span></div>
    </div>
  </div>
</body>
</html>'''


def _find_firefox():
    bins = sorted(glob.glob(os.path.expanduser(
        '~/Library/Caches/ms-playwright/firefox-*/firefox/Nightly.app/Contents/MacOS/firefox'
    )))
    return bins[-1] if bins else None


def _has_renderer_deps():
    try:
        import PIL  # noqa: F401
        import playwright  # noqa: F401
        return True
    except ImportError:
        return False


def _renderer_python():
    if _has_renderer_deps():
        return sys.executable
    for cand in FALLBACK_VENV_PYTHONS:
        if os.path.exists(cand):
            return cand
    return None


def build_home_card():
    from PIL import Image
    with tempfile.TemporaryDirectory() as td:
        html_path = os.path.join(td, 'og.html')
        png_path = os.path.join(td, 'og-2x.png')
        with open(html_path, 'w', encoding='utf8') as f:
            f.write(_home_html())
        subprocess.run([
            CHROME, '--headless=new', '--disable-gpu',
            '--window-size=1200,630', '--force-device-scale-factor=2',
            '--hide-scrollbars', f'--screenshot={png_path}', f'file://{html_path}'
        ], check=True, stderr=subprocess.DEVNULL)
        im = Image.open(png_path).convert('RGB').resize((1200, 630), Image.Resampling.LANCZOS)
        im.save(OUT_HOME, format='JPEG', quality=90, subsampling='4:2:0', optimize=True, progressive=False)
        im.save(OUT_HOME_LEGACY, format='JPEG', quality=90, subsampling='4:2:0', optimize=True, progressive=False)
    print(f'Wrote {OUT_HOME} ({os.path.getsize(OUT_HOME) // 1024} KB)')


def _render_chunk(args):
    chunk, shell_html = args
    from PIL import Image
    from playwright.sync_api import sync_playwright

    os.makedirs(OG_DIR, exist_ok=True)
    ff_bin = _find_firefox()
    rendered = 0
    with sync_playwright() as p:
        browser = p.firefox.launch(executable_path=ff_bin) if ff_bin else p.firefox.launch()
        ctx = browser.new_context(viewport={'width': 1200, 'height': 630}, device_scale_factor=1.5)
        page = ctx.new_page()
        page.set_content(shell_html, wait_until='load')
        page.evaluate('document.fonts.ready')
        for s in chunk:
            fs, lh = title_style(s['title'], s['vowelled'])
            clamp = len(bare(s['title'])) > 150
            page.evaluate('''(d) => {
                const k = document.getElementById('kicker');
                if (d.kicker) { k.textContent = d.kicker; k.style.display = 'block'; }
                else { k.style.display = 'none'; }
                const t = document.getElementById('title');
                t.textContent = d.title;
                t.className = d.clamp ? 'clamped' : '';
                t.style.lineHeight = String(d.lh);
                let size = d.fs;
                t.style.fontSize = size + 'px';
                const a = document.getElementById('author');
                const p = document.getElementById('pills');
                if (d.author) {
                    a.textContent = d.author;
                    a.style.display = 'block';
                    p.className = 'pills';
                } else {
                    a.style.display = 'none';
                    p.className = 'pills no-author';
                }
                p.innerHTML = '';
                for (const [text, gold] of d.pills) {
                    const sp = document.createElement('span');
                    sp.className = gold ? 'pill gold' : 'pill';
                    sp.textContent = text;
                    p.appendChild(sp);
                }
                const c = document.getElementById('center');
                while (size > 26 && c.scrollHeight > c.clientHeight + 2) {
                    size -= 2;
                    t.style.fontSize = size + 'px';
                }
            }''', {
                'kicker': s.get('kicker', ''),
                'title': s['title'],
                'fs': fs,
                'lh': lh,
                'clamp': clamp,
                'author': s.get('author', ''),
                'pills': s.get('pills', []),
            })
            raw = page.screenshot(type='png')
            im = Image.open(io.BytesIO(raw)).convert('RGB').resize((1200, 630), Image.Resampling.LANCZOS)
            out = os.path.join(OG_DIR, s['slug'] + '.jpg')
            im.save(out, format='JPEG', quality=JPEG_QUALITY, subsampling='4:2:0', optimize=True, progressive=False)
            rendered += 1
        browser.close()
    return rendered


def render_specs(specs, workers=6):
    if not specs:
        return 0
    os.makedirs(OG_DIR, exist_ok=True)
    shell_html = _card_shell_html()
    n_workers = 1 if len(specs) <= 20 else max(1, min(workers, os.cpu_count() or 4, len(specs)))
    t0 = time.time()
    if n_workers == 1:
        total = _render_chunk((specs, shell_html))
    else:
        chunks = [specs[i::n_workers] for i in range(n_workers)]
        total = 0
        with concurrent.futures.ProcessPoolExecutor(max_workers=n_workers) as ex:
            for count in ex.map(_render_chunk, [(c, shell_html) for c in chunks if c]):
                total += count
    dt = time.time() - t0
    print(f'Rendered {total} OG cards in {dt:.1f}s ({dt / max(1, total) * 1000:.0f} ms/card, {n_workers} workers)')
    return total


def ensure_og_images(specs, force=False, workers=6):
    """Incrementally render missing/changed OG cards and remove stale files in public/og/."""
    os.makedirs(OG_DIR, exist_ok=True)
    manifest = load_manifest()
    valid_slugs = {s['slug'] for s in specs}

    # Remove stale OG files from removed books/authors
    stale = 0
    for fn in os.listdir(OG_DIR):
        if fn.endswith('.jpg') and fn[:-4] not in valid_slugs:
            os.remove(os.path.join(OG_DIR, fn))
            manifest.pop(fn[:-4], None)
            stale += 1

    dirty = []
    for s in specs:
        out = os.path.join(OG_DIR, s['slug'] + '.jpg')
        if force or manifest.get(s['slug']) != s['hash'] or not os.path.exists(out):
            dirty.append(s)

    if dirty:
        if _has_renderer_deps():
            render_specs(dirty, workers=workers)
        else:
            py = _renderer_python()
            if not py:
                print(f'warning: cannot render {len(dirty)} OG cards (install pillow + playwright)', file=sys.stderr)
                return False
            with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf8') as tf:
                json.dump(dirty, tf, ensure_ascii=False)
                tmp_path = tf.name
            try:
                subprocess.run([py, os.path.abspath(__file__), '--from-specs', tmp_path, '--workers', str(workers)], check=True)
            finally:
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    if dirty or stale:
        new_manifest = {s['slug']: s['hash'] for s in specs}
        save_manifest(new_manifest)
        if stale:
            print(f'Removed {stale} stale OG cards')
    return True


def _pdf_page_count(path):
    raw = open(path, 'rb').read()
    return max(1, len(re.findall(rb'/Type\s*/Page(?![a-zA-Z])', raw)))


def _infer_kind(b, books_dir):
    if b.get('kind'):
        return b['kind']
    urls = b.get('source') or []
    if not urls:
        tsv = os.path.join(books_dir, b['slug'], 'src/sources.tsv')
        if os.path.exists(tsv):
            urls = [f[2] for f in (l.split('\t') for l in open(tsv, encoding='utf8')) if len(f) > 2 and f[2].startswith('http')]
    if not urls:
        return 'book'
    u = urls[0]
    if '/alfatawi/' in u or '/benefits/' in u or 'فتاوى' in bare(b['title']):
        return 'fatwa'
    if ('rabee.net' in u and '/book/' not in u) or 'facebook.com' in u:
        return 'article'
    return 'book'


def collect_all_specs():
    data = json.load(open(os.path.join(ROOT, 'books.json'), encoding='utf8'))
    sci_map = json.load(open(os.path.join(ROOT, 'sciences.json'), encoding='utf8')).get('books', {})
    books_dir = os.path.expanduser('~/dev/media-harakat-books/books')
    specs = []
    by_author = {}
    for b in data['books']:
        slug = b['slug']
        pages = None
        if b.get('pdf'):
            pdf_path = os.path.join(PUB, 'pdf', slug + '.pdf')
            if os.path.exists(pdf_path):
                pages = _pdf_page_count(pdf_path)
        sci = sci_map.get(slug, 'أخرى')
        k = _infer_kind(b, books_dir)
        vowelled = b.get('harakat') is not False
        specs.append(book_og_spec(slug, b['title'], b['author'], sci, k, pages, vowelled))
        by_author.setdefault(b['author'], []).append((sci, vowelled))

    author_slugs = data.get('author_slugs', {})
    for i, author in enumerate(data['authors']):
        mine = by_author.get(author)
        if not mine:
            continue
        aslug = author_slugs.get(author) or f'a{i + 1}'
        sci_counts = {}
        vow_count = 0
        for sci, vow in mine:
            if vow:
                vow_count += 1
            if sci and sci != 'أخرى':
                sci_counts[sci] = sci_counts.get(sci, 0) + 1
        top_scis = [s for s, _ in sorted(sci_counts.items(), key=lambda x: (-x[1], x[0]))]
        specs.append(author_og_spec(aslug, author, len(mine), vow_count, top_scis))
    return specs


def main():
    ap = argparse.ArgumentParser(description='Generate mashkula.com OG preview images')
    ap.add_argument('--home', action='store_true', help='Regenerate homepage og-preview.jpg only')
    ap.add_argument('--force', action='store_true', help='Force regenerate all book and author cards')
    ap.add_argument('--slug', nargs='+', help='Regenerate specific slug(s) only')
    ap.add_argument('--workers', type=int, default=6, help='Parallel Playwright worker count')
    ap.add_argument('--from-specs', help='Render a JSON list of pre-built specs (internal)')
    args = ap.parse_args()

    if not _has_renderer_deps():
        py = _renderer_python()
        if py and os.path.abspath(py) != os.path.abspath(sys.executable):
            os.execv(py, [py] + sys.argv)
        raise SystemExit('Requires pillow and playwright (not found in current python or fallback venv)')

    if args.from_specs:
        specs = json.load(open(args.from_specs, encoding='utf8'))
        render_specs(specs, workers=args.workers)
        return

    if args.home:
        build_home_card()
        return

    if not os.path.exists(OUT_HOME):
        build_home_card()

    specs = collect_all_specs()
    if args.slug:
        want = set(args.slug)
        chosen = [s for s in specs if s['slug'] in want]
        if not chosen:
            raise SystemExit(f'No matching slugs: {", ".join(sorted(want))}')
        render_specs(chosen, workers=1)
        manifest = load_manifest()
        for s in chosen:
            manifest[s['slug']] = s['hash']
        save_manifest(manifest)
        return

    ensure_og_images(specs, force=args.force, workers=args.workers)


if __name__ == '__main__':
    main()
