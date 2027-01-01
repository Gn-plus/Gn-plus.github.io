#!/usr/bin/env python3
"""Three ways to draw the GN+ icon and word mark, from the letters of src/logo.svg.   python3 tools/logos.py   (pip install cairosvg)"""
import re, cairosvg, sys
from pathlib import Path
OUT=Path(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1] != 'apply' else Path(__file__).resolve().parent.parent / 'src/designs/logo'; OUT.mkdir(parents=True, exist_ok=True)
s=open(Path(__file__).resolve().parent.parent / 'src/logo.svg').read()
d=re.search(r'<clipPath id="lg"><path d="([^"]+)"',s).group(1)
G,N,P=re.findall(r'M[^M]+',d)
GN=G+N
# glyph boxes (font units, y up negative): GN x 4.3..153.2, y -71.4..1 ; plus x 160.9..211.1, y -54.7..-6
def gn(x,y,w,fill,extra=''):            # GN letters with left/top at x,y, width w
    k=w/148.9; return f'<path d="{GN}" fill="{fill}" transform="translate({x-4.3*k:.3f} {y+71.4*k:.3f}) scale({k:.5f})" {extra}/>'
def plus(cx,cy,w,fill):                  # the plus centred at cx,cy, width w
    k=w/50.2; return f'<path d="{P}" fill="{fill}" transform="translate({cx-186*k:.3f} {cy+30.35*k:.3f}) scale({k:.5f})"/>'
BLUE='#1F4BB8'; DEEP='#15358A'; SKY='#4F7BFF'; ORANGE='#FF6A3D'; RED='#C8102E'; NAVY='#0F1B3D'; NLBLUE='#21468B'
grad=lambda i,a,b,c: f'<linearGradient id="{i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{a}"/><stop offset=".55" stop-color="{b}"/><stop offset="1" stop-color="{c}"/></linearGradient>'

def A(cut=False, mono=False):
    z=.8 if cut else 1; o=50-50*z
    inner = gn(o+14*z,o+39*z,54*z,'#fff') + f'<circle cx="{o+80*z}" cy="{o+30*z}" r="{12*z}" fill="{ORANGE}" stroke="#fff" stroke-opacity=".9" stroke-width="{1.6*z}"/>' + plus(o+80*z,o+30*z,14*z,'#fff')
    if mono: return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{gn(o+14*z,o+39*z,54*z,"#fff")}<circle cx="{o+80*z}" cy="{o+30*z}" r="{10.5*z}" fill="none" stroke="#fff" stroke-width="{3*z}"/>{plus(o+80*z,o+30*z,11*z,"#fff")}</svg>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>{grad("ga",SKY,BLUE,DEEP)}<radialGradient id="gl" cx=".2" cy=".15" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" fill="url(#ga)"/><rect width="100" height="100" fill="url(#gl)"/>{inner}<rect x="{o+14*z}" y="{o+71*z}" width="{16*z}" height="{3.2*z}" rx="{1.6*z}" fill="{RED}"/><rect x="{o+32*z}" y="{o+71*z}" width="{16*z}" height="{3.2*z}" rx="{1.6*z}" fill="#fff"/><rect x="{o+50*z}" y="{o+71*z}" width="{18*z}" height="{3.2*z}" rx="{1.6*z}" fill="{SKY}" opacity=".9"/></svg>'

def B(cut=False, mono=False):
    z=.82 if cut else 1; o=50-50*z
    bub=f'<path d="M{o+22*z} {o+18*z}h{56*z}a{12*z} {12*z} 0 0 1 {12*z} {12*z}v{30*z}a{12*z} {12*z} 0 0 1 -{12*z} {12*z}h-{36*z}l-{14*z} {12*z}v-{12*z}h-{6*z}a{12*z} {12*z} 0 0 1 -{12*z} -{12*z}v-{30*z}a{12*z} {12*z} 0 0 1 {12*z} -{12*z}z"'
    if mono: return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{bub} fill="none" stroke="#fff" stroke-width="{4*z}" stroke-linejoin="round"/>{gn(o+20*z,o+31*z,44*z,"#fff")}{plus(o+76*z,o+44*z,13*z,"#fff")}</svg>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>{grad("gb","#FF8A5C",ORANGE,"#E8481C")}</defs><rect width="100" height="100" fill="url(#gb)"/>{bub} fill="#fff"/>{gn(o+20*z,o+31*z,44*z,BLUE)}{plus(o+76*z,o+44*z,13*z,ORANGE)}</svg>'

def C(cut=False, mono=False):
    z=.8 if cut else 1; o=50-50*z
    if mono: return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{gn(o+8*z,o+30*z,58*z,"#fff")}{plus(o+82*z,o+44*z,21*z,"#fff")}</svg>'
    b=100-o-14*z
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#fff"/>'
      f'<rect y="{b}" width="100" height="{100-b}" fill="{NLBLUE}"/><rect y="{b-4*z}" width="100" height="{4*z}" fill="#fff"/><rect y="{b-8*z}" width="100" height="{4*z}" fill="{RED}"/>'
      f'{gn(o+8*z,o+30*z,58*z,NAVY)}{plus(o+82*z,o+44*z,21*z,ORANGE)}</svg>')

# the word marks for the top of the platform, on light and on dark
def wordmark(kind, dark=False):
    ink='#fff' if dark else NAVY
    if kind=='a': return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40">{gn(2,8,66,"#fff" if dark else BLUE)}<circle cx="82" cy="14" r="11" fill="{ORANGE}"/>{plus(82,14,13,"#fff")}</svg>'
    if kind=='b': return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><path d="M6 4h88a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H24l-9 6v-6H6a6 6 0 0 1-6-6V10a6 6 0 0 1 6-6z" fill="{ORANGE}"/>'
        f'{gn(14,8.5,46,"#fff")}{plus(80,19,12,"#fff")}</svg>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40">{gn(2,1,64,ink)}{plus(83,16.5,21,ORANGE)}<rect x="2" y="36" width="24" height="3" rx="1.5" fill="{RED}"/><rect x="28" y="36" width="24" height="3" rx="1.5" fill="{"#fff" if dark else "#D9E1F2"}"/><rect x="54" y="36" width="24" height="3" rx="1.5" fill="{NLBLUE if not dark else SKY}"/></svg>'

for name,f in (('a',A),('b',B),('c',C)):
    for kind,args in (('icon',{}),('cut',{'cut':True}),('mono',{'mono':True})):
        svg=f(**args); (OUT/f'{name}-{kind}.svg').write_text(svg)
        cairosvg.svg2png(bytestring=svg.encode(), write_to=str(OUT/f'{name}-{kind}.png'), output_width=256)
for n in 'abc':
    for dk in (False,True):
        w=wordmark(n,dk); (OUT/f'{n}-logo{"-dark" if dk else ""}.svg').write_text(w); cairosvg.svg2png(bytestring=w.encode(), write_to=str(OUT/f'{n}-logo{"-dark" if dk else ""}.png'), output_width=300)
print('ok')

# python3 tools/logos.py apply a   puts the chosen one in place: the app's icons, the notification badge, the word mark on top of the platform
if len(sys.argv) > 2 and sys.argv[1] == 'apply':
    pick = sys.argv[2]; ROOT = Path(__file__).resolve().parent.parent; AS = ROOT / 'assets'; L = ROOT / 'src/designs/logo'
    f = {'a': A, 'b': B, 'c': C}[pick]
    icon, cut, mono = f(), f(cut=True), f(mono=True)
    (AS / 'icon.svg').write_text(icon)
    for s in (180, 192, 512): cairosvg.svg2png(bytestring=icon.encode(), write_to=str(AS / f'icon-{s}.png'), output_width=s, output_height=s)
    for s in (192, 512): cairosvg.svg2png(bytestring=cut.encode(), write_to=str(AS / f'icon-cut-{s}.png'), output_width=s, output_height=s)
    cairosvg.svg2png(bytestring=mono.encode(), write_to=str(AS / 'icon-mono.png'), output_width=512, output_height=512)
    cairosvg.svg2png(bytestring=mono.encode(), write_to=str(AS / 'badge.png'), output_width=96, output_height=96)
    (ROOT / 'src/logo.svg').write_text(wordmark(pick))
    print('applied', pick)
