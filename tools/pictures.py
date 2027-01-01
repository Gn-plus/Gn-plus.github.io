#!/usr/bin/env python3
"""The app's pictures: icons that may be cut round, and the screens that a phone shows before installing.
     node test/server.mjs 8124 &   then   python3 tools/pictures.py      (made-up people only, from the demo)"""
import asyncio, io, re
from pathlib import Path
from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent; OUT = ROOT / 'assets'; BASE = 'http://127.0.0.1:8124/'
svg = (OUT / 'icon.svg').read_text()
OLD = '<svg x="9"' in svg                                             # the icons are drawn by tools/logos.py now; this only makes the screens
if OLD: word = re.search(r'<svg x="9".*?</svg>', svg, re.S).group(0); band = svg[svg.index('<g transform="translate(0 78.500)'):-len('</svg>')]
put = lambda x, y, w: re.sub(r'x="9" y="22" width="82" height="32.300"', f'x="{x}" y="{y}" width="{w}" height="{w * 87.4 / 221.8:.3f}"', word)
# a phone may cut the icon into a circle: what matters stays within the middle 80%
CUT = OLD and f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#fff"/>{put(18.5, 27, 63)}<rect y="69" width="100" height="31" fill="#21468B"/>{band.replace("translate(0 78.500)", "translate(0 75)")}</svg>'
shape = OLD and re.search(r'<clipPath id="lg"><path d="([^"]+)"', svg).group(1)
MONO = OLD and f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><svg x="17" y="37" width="66" height="26" viewBox="-3.2 -78.9 221.8 87.4"><path d="{shape}" fill="#fff"/></svg></svg>'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def draw(code, size, name, flat=True):
            g = await b.new_page(viewport={'width': size, 'height': size}); await g.set_content(f'<style>*{{margin:0}}svg{{display:block}}body>svg{{width:{size}px;height:{size}px}}</style>{code}')
            im = Image.open(io.BytesIO(await g.screenshot(omit_background=not flat))); await g.close()
            if not flat: im = Image.merge('RGBA', [Image.new('L', im.size, 255)] * 3 + [im.getchannel('A')])
            (im.convert('RGB') if flat else im).save(OUT / name, optimize=True)
        if OLD:
            for s in (192, 512): await draw(svg, s, f'icon-{s}.png'); await draw(CUT, s, f'icon-cut-{s}.png')
            await draw(svg, 180, 'icon-180.png'); await draw(MONO, 512, 'icon-mono.png', False)

        async def screen(name, role, route, w, h, before=None, scale=2, theme='day'):
            c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=scale, locale='ar-EG', timezone_id='Africa/Cairo', is_mobile=w < 700, has_touch=w < 700); await c.add_init_script(f"localStorage.setItem('gn:theme', '{theme}')"); g = await c.new_page()
            await g.clock.install(time='2026-12-27T18:30:00+02:00')                  # in the evening the lamps are on
            await g.goto(f'{BASE}?demo={role}#{route}'); await g.wait_for_selector('.dock, .shell')
            if before: await before(g)
            await g.wait_for_timeout(900); await g.evaluate("document.querySelector('.demo')?.remove()"); im = Image.open(io.BytesIO(await g.screenshot())).convert('RGB').quantize(128 if w < 700 else 255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
            im.save(OUT / 'app' / name, optimize=True); print(name, im.size, (OUT / 'app' / name).stat().st_size // 1024, 'KB'); await c.close()
        async def quiz(g):
            await g.get_by_role('button', name='ابدأ 10 أسئلة').click()
            for i in range(6): await g.locator('.opt').nth(i % 2).click(); await g.locator('.after .btn').click()
        async def course(g): await g.locator('a.course').first.click()
        await screen('1.png', 'student', '', 412, 880); await screen('2.png', 'student', 'library', 412, 880, course)
        await screen('3.png', 'student', 'progress', 412, 880); await screen('4.png', 'student', 'words', 412, 880, quiz, theme='night')
        await screen('wide.png', 'student', '', 1280, 800, scale=1)
        await b.close()
asyncio.run(main())
