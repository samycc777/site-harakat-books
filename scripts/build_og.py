#!/usr/bin/env python3
"""Generate public/og-image.jpg (1200x630, < 200 KB progressive 4:4:4 JPEG) for mashkula.com
social link previews (WhatsApp, Telegram, X, Facebook, iMessage) using the site's Amiri font."""
import os, subprocess, tempfile
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, 'fonts-src')
OUT = os.path.join(ROOT, 'public', 'og-preview.jpg')
OUT_LEGACY = os.path.join(ROOT, 'public', 'og-image.jpg')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

HTML = f'''<!doctype html>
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
</html>
'''


def main():
    with tempfile.TemporaryDirectory() as td:
        html_path = os.path.join(td, 'og.html')
        png_path = os.path.join(td, 'og-2x.png')
        with open(html_path, 'w', encoding='utf8') as f:
            f.write(HTML)
        subprocess.run([
            CHROME, '--headless=new', '--disable-gpu',
            '--window-size=1200,630', '--force-device-scale-factor=2',
            '--hide-scrollbars', f'--screenshot={png_path}', f'file://{html_path}'
        ], check=True, stderr=subprocess.DEVNULL)
        im = Image.open(png_path).convert('RGB').resize((1200, 630), Image.Resampling.LANCZOS)
        # Baseline 4:2:0 sRGB JPEG (< 150 KB): required for reliable WhatsApp preview decoding
        im.save(OUT, format='JPEG', quality=90, subsampling='4:2:0', optimize=True, progressive=False)
        im.save(OUT_LEGACY, format='JPEG', quality=90, subsampling='4:2:0', optimize=True, progressive=False)
    print(f'Wrote {OUT} ({os.path.getsize(OUT) // 1024} KB)')


if __name__ == '__main__':
    main()
