#!/usr/bin/env python3
"""The pictures of the Android app, drawn from the icon of the platform:  python3 art.py ../mahmoudsparrow1.github.io/assets/icon.svg"""
import asyncio, io, re, sys
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright

svg = Path(sys.argv[1]).read_text(); RES = Path(__file__).resolve().parent / 'app/src/main/res'
word = re.search(r'<svg x="9".*?</svg>', svg, re.S).group(0); pattern = svg[svg.index('<g transform="translate(0 78.500)'):-len('</svg>')]; shape = re.search(r'<clipPath id="lg"><path d="([^"]+)"', svg).group(1)
place = 'x="18.5" y="27" width="63" height="24.826"'; front = re.sub(r'x="9" y="22" width="82" height="32.300"', place, word)
# an adaptive icon has two layers of 108; a phone shows the middle 72, cut the way it likes, and lets them slide a little
layer = lambda body: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><g transform="translate(18 18) scale(.72)">{body}</g></svg>'
row = ''.join(f'<g transform="translate({x} 0)">{pattern.replace("translate(0 78.500)", "translate(0 75)")}</g>' for x in (-100, 0, 100))
BACK = layer(f'<rect x="-30" y="-30" width="160" height="160" fill="#fff"/><rect x="-30" y="69" width="160" height="61" fill="#21468B"/>{row}'); FRONT = layer(front)
MONO = layer(f'<svg {place.replace("27", "37.6")} viewBox="-3.2 -78.9 221.8 87.4"><path d="{shape}" fill="#fff"/></svg>')
NOTE = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><svg x="2" y="31" width="96" height="38" viewBox="-3.2 -78.9 221.8 87.4"><path d="{shape}" fill="#fff"/></svg></svg>'
SIZES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def draw(code, size, to, css=''):
            g = await b.new_page(viewport={'width': size, 'height': size}); await g.set_content(f'<style>*{{margin:0}}svg{{display:block}}body>svg{{width:{size}px;height:{size}px}}{css}</style>{code}')
            to.parent.mkdir(parents=True, exist_ok=True); Image.open(io.BytesIO(await g.screenshot(omit_background=True))).save(to, optimize=True); await g.close()
        for d, k in SIZES.items():
            m = RES / f'mipmap-{d}'; r = RES / f'drawable-{d}'
            for code, name in ((BACK, 'ic_back'), (FRONT, 'ic_front'), (MONO, 'ic_mono')): await draw(code, round(108 * k), m / f'{name}.png')
            await draw(svg, round(48 * k), m / 'ic_launcher.png', 'body>svg{border-radius:20%}'); await draw(NOTE, round(24 * k), r / 'ic_note.png'); await draw(svg, round(176 * k), r / 'splash.png', 'body>svg{border-radius:20%}')
        await b.close()
asyncio.run(main())
