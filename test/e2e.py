#!/usr/bin/env python3
"""The whole platform in a real browser, against test/server.mjs (real Postgres engine, real schema, real accounts code).
     node test/server.mjs 8124 &   then   python3 test/e2e.py [--shots DIR]"""
import asyncio, base64, hashlib, io, json, re, struct, sys, tempfile, urllib.parse, urllib.request, zipfile, zlib
from datetime import date, timedelta
from pathlib import Path
from playwright.async_api import async_playwright, expect

BASE = 'http://127.0.0.1:8124/'
SHOTS = Path(sys.argv[sys.argv.index('--shots') + 1]) if '--shots' in sys.argv else None
LESSON = next((p for p in [Path('/home/claude/work/gn.plain.html'), Path('test/lesson.html')] if p.exists()), None)
passed, failed, errors = 0, [], []

def check(name, ok, more=''):
    global passed
    if ok: passed += 1; print('  ok  ', name)
    else: failed.append(name); print('  FAIL', name, more)
def http(path, method='GET'):
    with urllib.request.urlopen(urllib.request.Request(BASE + path, method=method)) as r: return json.loads(r.read() or 'null')
def sql(q): return http('_test/sql?q=' + urllib.parse.quote(q))
def one(q): r = sql(q); return list(r[0].values())[0] if r else None

def xlsx(rows):
    """a real .xlsx with shared strings, an inline string, a number cell and a gap in a row"""
    strings, body = [], ''
    col = lambda i: 'ABCDEFGH'[i]
    for r, row in enumerate(rows, 1):
        cells = ''
        for c, v in enumerate(row):
            if v is None: continue
            if isinstance(v, int): cells += f'<c r="{col(c)}{r}"><v>{v}</v></c>'
            elif c == 4: cells += f'<c r="{col(c)}{r}" t="inlineStr"><is><t>{v}</t></is></c>'
            else:
                if v not in strings: strings.append(v)
                cells += f'<c r="{col(c)}{r}" t="s"><v>{strings.index(v)}</v></c>'
        body += f'<row r="{r}">{cells}</row>'
    ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'; R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', '<Types/>')
        z.writestr('xl/workbook.xml', f'<workbook {ns} xmlns:r="{R}"><sheets><sheet name="طلبة" sheetId="2" r:id="rId7"/></sheets></workbook>')
        z.writestr('xl/_rels/workbook.xml.rels', f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId7" Target="worksheets/sheet2.xml"/></Relationships>')
        z.writestr('xl/worksheets/sheet1.xml', f'<worksheet {ns}><sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData></worksheet>')
        z.writestr('xl/worksheets/sheet2.xml', f'<worksheet {ns}><sheetData>{body}</sheetData></worksheet>')
        z.writestr('xl/sharedStrings.xml', f'<sst {ns}>' + ''.join(f'<si><t>{s}</t></si>' for s in strings) + '</sst>')
    return b.getvalue()

def wav(seconds=.4):
    n = int(8000 * seconds); d = bytes(128 for _ in range(n))
    return b'RIFF' + (36 + n).to_bytes(4, 'little') + b'WAVEfmt ' + (16).to_bytes(4, 'little') + (1).to_bytes(2, 'little') + (1).to_bytes(2, 'little') + (8000).to_bytes(4, 'little') + (8000).to_bytes(4, 'little') + (1).to_bytes(2, 'little') + (8).to_bytes(2, 'little') + b'data' + n.to_bytes(4, 'little') + d
def png(w, h, px):
    """a picture: px(x, y) answers (r, g, b, a)"""
    raw = b''.join(b'\0' + b''.join(bytes(px(x, y)) for x in range(w)) for y in range(h)); part = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + part(b'IDAT', zlib.compress(raw)) + part(b'IEND', b'')
page = lambda title: f'<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>{title}</title></head><body><h1>{title}</h1></body></html>'.encode()
item = lambda name, body=b'x', mime='': {'name': name, 'mimeType': mime or 'application/octet-stream', 'buffer': body}
def zipped(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, v in files.items(): z.writestr(n, v)
    return b.getvalue()

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        async def phone(name, w=390, h=844, **more):
            c = await browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, locale='ar-EG', timezone_id='Africa/Cairo', has_touch=True, is_mobile=True, accept_downloads=True, **more)
            c.set_default_timeout(9000)
            await c.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
            g = await c.new_page()
            g.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
            return g
        go = lambda g, r: g.evaluate('r => { location.hash = r }', r)
        toast = lambda g, t: expect(g.locator('#toast')).to_contain_text(t)
        async def fill(box, label, v): await box.get_by_label(label, exact=True).fill(v)
        async def shot(g, n):
            if SHOTS: await g.wait_for_timeout(300); await g.screenshot(path=str(SHOTS / f'e-{n}.png'))
        press = lambda g, t, **k: g.get_by_role('button', name=t, exact=True, **k).click()
        sheet = lambda g: g.locator('dialog[open]').last
        tap = lambda g, t: g.get_by_role('link', name=t, exact=True).filter(visible=True).first.click()
        letter = lambda g: sheet(g).locator('.letter').inner_text()
        go_code = lambda t: re.search(r'https?://\S+#go-[0-9a-f]{32}', t).group(0)
        async def bring(g, files, name='ارفع ملفات'):
            async with g.expect_file_chooser() as fc: await g.get_by_role('button', name=name, exact=True).first.click()
            await (await fc.value).set_files(files); await expect(sheet(g)).to_contain_text('ارفع'); return sheet(g)
        async def close(g): await g.keyboard.press('Escape'); await expect(g.locator('dialog[open]')).to_have_count(0)

        http('_test/reset', 'POST')
        code = 'a1' * 16
        sql("insert into public.people(kind,name,phone) values ('admin','محمود الأسواني','01092444750')")
        sql(f"insert into public.invites(person_id,hash,expires_at) select id,'{hashlib.sha256(code.encode()).hexdigest()}',now()+interval '14 days' from public.people")

        print('\nThe office opens its account')
        A = await phone('office')
        await A.goto(BASE + '#go-' + code)
        await expect(A.locator('h1')).to_contain_text('أهلًا يا محمود')
        await A.get_by_label('اختار باسورد', exact=True).fill('123'); await press(A, 'احفظ وادخل')
        check('a password of 3 letters is refused', await A.locator('h1').inner_text() == 'أهلًا يا محمود')
        await A.get_by_label('اختار باسورد', exact=True).fill('office-pass-1'); await press(A, 'احفظ وادخل')
        await expect(A.locator('main')).to_contain_text('جهّز المنصة في 6 خطوات')
        check('the link gives the office its account and tells what to do first', 'go-' not in A.url and await A.locator('.setup li').count() == 6)
        await shot(A, '01-welcome')
        B = await phone('second use'); await B.goto(BASE + '#go-' + code)
        await expect(B.locator('h1')).to_contain_text('اللينك مش شغال'); check('the same link does not work twice', True); await B.context.close()

        print('\nInstructors and groups')
        await go(A, 'instructors'); await press(A, 'ضيف انستراكتور'); d = sheet(A)
        await fill(d, 'الاسم بالكامل', 'ريهام   سعيد'); await fill(d, 'رقم الموبايل', '010 1111 2222'); await fill(d, 'بيدرّس إيه', 'هولندي A1-B1'); await fill(d, 'سعر الساعة بالجنيه', '200')
        await press(d, 'احفظ'); await expect(A.locator('h1')).to_have_text('ريهام سعيد')
        check('an instructor is saved with a clean number', one("select phone from public.people where kind='instructor'") == '201011112222')
        await press(A, 'ابعت لينك الدخول'); url = go_code(await letter(A)); wa = await sheet(A).get_by_role('link', name='ابعته على واتساب').get_attribute('href')
        check('the WhatsApp message goes to her number with her link', wa.startswith('https://wa.me/201011112222?text=') and urllib.parse.quote(url, safe='') in wa)
        await shot(A, '02-link'); await close(A)
        I = await phone('instructor'); await I.goto(url); await I.get_by_label('اختار باسورد', exact=True).fill('reham-pass-1'); await press(I, 'احفظ وادخل')
        await expect(I.locator('main')).to_contain_text('لسه مفيش مجموعات باسمك'); check('the instructor opens her account from the link', True)

        today = (date.today().weekday() + 1) % 7
        await go(A, 'groups'); await press(A, 'مجموعة جديدة'); d = sheet(A)
        await fill(d, 'اسم المجموعة', 'هولندي مسائي'); await d.get_by_label('الانستراكتور', exact=True).select_option(label='ريهام سعيد')
        await d.get_by_label('اليوم', exact=True).select_option(str(today)); await fill(d, 'الساعة', '23:00'); await fill(d, 'دقيقة', '90')
        await press(d, 'ضيف ميعاد'); await d.get_by_label('اليوم', exact=True).nth(1).select_option(str((today + 3) % 7))
        await fill(d, 'لينك Zoom', 'https://zoom.us/j/123'); await press(d, 'احفظ')
        await expect(A.locator('h1')).to_have_text('هولندي مسائي')
        check('a group keeps its two times', one('select jsonb_array_length(slots) from public.groups') == 2)

        print('\nStudents come in')
        await go(A, 'import')
        await A.get_by_label('أو الصق الخلايا هنا').fill('الاسم\tالموبايل\tالمستوى\tالمجموعة\nسارة عادل\t01022223333\tA1\tهولندي مسائي\nأحمد سامي\t٠١٠٣٣٣٣٤٤٤٤\tA1 new\tهولندي مسائي\nمنة خالد\t\tA2\tهولندي مسائي\n\t01044445555\tA1\t\nسارة مكررة\t01022223333\tA1\t')
        await expect(A.locator('main')).to_contain_text('هيتضاف 3 طلبة'); await expect(A.locator('main')).to_contain_text('الاسم فاضي أو الرقم متكرر: 2')
        await shot(A, '03-import'); await press(A, 'ضيفهم'); await expect(A.locator('h1')).to_have_text('الطلبة')
        check('pasted cells become students', one("select count(*)::int from public.people where kind='student'") == 3 and one("select phone from public.people where name='أحمد سامي'") == '201033334444' and one("select level from public.people where name='أحمد سامي'") == 'A1')
        check('and they sit in their group', one('select count(*)::int from public.members') == 3)
        await go(A, 'import'); book = xlsx([['م', 'اسم الطالب', 'رقم الواتس', 'المجموعة', 'ملاحظات'], [1, 'كريم فتحي', 1055556666, 'ألماني جديد', 'بيدفع كاش'], [2, 'نورهان علي', '+20 106 666 7777', None, None], [3, 'سارة عادل', 1022223333, 'ألماني جديد', None]])
        await A.locator('#app input[type=file]').set_input_files({'name': 'طلبة.xlsx', 'mimeType': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'buffer': book})
        await expect(A.locator('main')).to_contain_text('هيتضاف 2 طالبين' if False else 'هيتضاف طالبين'); await expect(A.locator('main')).to_contain_text('موجودين عندك قبل كده: 1')
        await press(A, 'ضيفهم'); await expect(A.locator('h1')).to_have_text('الطلبة')
        check('an Excel file works, with numbers Excel cut the zero from', one("select phone from public.people where name='كريم فتحي'") == '201055556666' and one("select note from public.people where name='كريم فتحي'") == 'بيدفع كاش')
        check('a missing group is made, and somebody known is added to it, not doubled', one("select count(*)::int from public.members m join public.groups g on g.id=m.group_id where g.name='ألماني جديد'") == 2 and one("select count(*)::int from public.people where name='سارة عادل'") == 1)
        await go(A, 'import'); await A.locator('#app input[type=file]').set_input_files({'name': 'a.csv', 'mimeType': 'text/csv', 'buffer': 'الاسم;تليفون\r\n"حسن; الكبير";01077778888\r\n'.encode('windows-1256')})
        await expect(A.locator('main')).to_contain_text('حسن; الكبير'); check('a CSV saved by an Arabic Excel is readable', True)
        await go(A, 'students'); await press(A, 'ضيف طالب'); d = sheet(A); await fill(d, 'الاسم بالكامل', 'حد تاني'); await fill(d, 'رقم الموبايل', '01022223333'); await press(d, 'احفظ')
        await expect(d.locator('.err')).to_contain_text('متسجل باسم سارة عادل'); check('the same number cannot be used twice, and the form says whose it is', True); await close(A)
        await A.get_by_label('دوّر').fill('0102222'); check('students can be found by number', await A.locator('.list .person').count() == 1); await A.get_by_label('دوّر').fill('')

        print('\nKinds of accounts')
        await go(A, 'accounts'); await press(A, 'ضيف أكاديمية'); d = sheet(A); await fill(d, 'اسم الأكاديمية', 'Tulp Academie'); await fill(d, 'بتكتبها إزاي في التقويم', 'Tu TLP')
        red = png(400, 300, lambda x, y: (179, 38, 74, 255) if 100 <= x < 300 and 100 <= y < 180 else (255, 255, 255, 255)); await d.locator('input[type=file]').set_input_files(item('logo.png', red, 'image/png')); await expect(d.locator('.crest img')).to_be_visible()
        size = await d.locator('.crest img').evaluate('i => [i.naturalWidth, i.naturalHeight]'); check('the empty edge of a logo is cut off, and its colour is taken over', size == [200, 80] and (await d.get_by_label('لون الأكاديمية').input_value()).lower() in ['#b3264a', '#b22649'], (size, await d.get_by_label('لون الأكاديمية').input_value())); await shot(A, '03b-academy')
        await press(d, 'احفظ'); await expect(sheet(A).locator('.letter')).to_contain_text('#new-tulp-academie'); tulp = sql("select * from public.academies where slug='tulp-academie'")[0]; check('the academy is there, with a link of its own', tulp['codes'] == 'tu tlp' and tulp['listed'] and re.match('data:image/(webp|png);base64,', tulp['logo']) and len(tulp['logo']) < 200000)
        await press(A, 'شوف الصفحة'); await expect(A.locator('.joining .crest img')).to_be_visible(); await expect(A.locator('.joining')).to_contain_text('طالب Tulp Academie'); await fill(A, 'الاسم بالكامل', 'حد'); await fill(A, 'رقم الموبايل', '01012121212'); await fill(A, 'اختار باسورد', 'no-account-1'); await press(A, 'اعمل الحساب'); await expect(A.locator('.err')).to_contain_text('معاينة'); check('the office can look at the sign-up page without signing anybody up', one('select count(*)::int from public.requests') == 0)
        await press(A, 'ارجع للإدارة'); await expect(A.locator('h1')).to_have_text('الحسابات'); await press(A, 'ضيف أكاديمية'); d = sheet(A); await fill(d, 'اسم الأكاديمية', 'الأكاديمية البيضا')
        white = png(120, 60, lambda x, y: (255, 255, 255, 255) if 20 <= x < 100 and 20 <= y < 40 else (0, 0, 0, 0)); await d.locator('input[type=file]').set_input_files(item('wit.png', white, 'image/png')); await expect(d.locator('.crest img')).to_be_visible(); await d.get_by_label('لون الأكاديمية').fill('#0b7a75'); await A.wait_for_timeout(200)
        dot = await d.locator('.crest img').evaluate("async i => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return [...g.getImageData(2, 2, 1, 1).data] }"); check('a white logo gets a plate in the colour of the academy', abs(dot[0] - 11) < 12 and abs(dot[1] - 122) < 12 and abs(dot[2] - 117) < 12 and dot[3] == 255, dot)
        await press(d, 'احفظ'); await expect(sheet(A).locator('.letter')).to_be_visible(); check('a name in Arabic gets a link that works too', re.fullmatch('a[a-z0-9]{3,5}', one("select slug from public.academies where name='الأكاديمية البيضا'")) is not None); await close(A)
        await press(A, 'عدّل طالب الأكاديمية البيضا'); await sheet(A).get_by_label('يظهر في صفحة التسجيل').uncheck(); await press(sheet(A), 'احفظ'); await toast(A, 'اتحفظ')
        await shot(A, '03c-kinds')

        print('\nThe library')
        await tap(A, 'المكتبة'); await expect(A.locator('main')).to_contain_text('ابدأ بكورس جاهز'); await A.locator('.start button', has_text='هولندي A1').click(); d = sheet(A)
        check('a new course is offered to the groups of that level', await d.get_by_role('button', name='هولندي مسائي').get_attribute('aria-pressed') == 'true' and await d.get_by_role('button', name='كل الطلبة').get_attribute('aria-pressed') == 'false')
        on = lambda: d.locator('.chip[aria-pressed=true]').all_inner_texts(); await d.get_by_label('المستوى', exact=True).select_option('B1'); away = await on(); await d.get_by_label('المستوى', exact=True).select_option('A1'); check('and follows when the level is changed', away == [] and await on() == ['هولندي مسائي'], away)
        await fill(d, 'اسم الكورس', 'Taal Compleet A1'); await d.get_by_label('الوحدات، كل سطر وحدة').fill('Thema 1: Hallo\nThema 2: De school\n\n'); await shot(A, '04-course'); await press(d, 'اعمل الكورس')
        await expect(A.locator('h1')).to_have_text('Taal Compleet A1'); c = sql("select c.id, title, audience, jsonb_array_length(units) n, (select count(*)::int from public.course_groups) g from public.courses c")[0]; check('the course stands there with its two units', c['n'] == 2 and c['audience'] == 'groups' and c['g'] == 1 and await A.locator('.unit').count() == 2, c)
        d = await bring(A, [item('thema_02 woorden.pdf', b'%PDF-1.4 test', 'application/pdf'), item('Taal Compleet - Thema 1 oefening.html', page('Oefening: ik ben'), 'text/html'), item('luisteren thema 2.wav', wav(), 'audio/wav'), item('Thema 10 extra.pdf', b'%PDF-1.4 ten'), item('plan.docx', b'PK test')])
        t = await d.inner_text(); check('titles come out of the pages, units out of the names', await d.locator('.up input:not([type=checkbox])').evaluate_all('l => l.map(x => x.value)') == ['luisteren thema 2', 'plan', 'Oefening: ik ben', 'Thema 10 extra', 'thema 02 woorden'] and await d.locator('.up small').all_inner_texts() == ['3 كيلو، Thema 2', '1 كيلو، من غير وحدة', '1 كيلو، Thema 1', '1 كيلو، Thema 10', '1 كيلو، Thema 2'], await d.locator('.up small').all_inner_texts())
        await shot(A, '05-upload'); await press(d, 'ارفع'); await toast(A, 'اترفع 5 ملفات')
        u = {r['title']: r['u'] for r in sql("select f.title, (select x->>'t' from jsonb_array_elements(c.units) x where x->>'id'=f.unit) u from public.files f join public.courses c on c.id=f.course_id")}
        check('every file is in its unit, and a unit that was missing is made', u == {'Oefening: ik ben': 'Thema 1: Hallo', 'thema 02 woorden': 'Thema 2: De school', 'luisteren thema 2': 'Thema 2: De school', 'Thema 10 extra': 'Thema 10', 'plan': None}, u)
        check('what is stored has no Arabic or spaces in its address', all(re.fullmatch(r'[0-9a-f-]{36}\.\w+', r['path']) for r in sql('select path from public.files')) and one('select count(*)::int from storage.objects') == 5)
        check('a sound file keeps its kind, so that a phone can play it', sorted(r['mime'] for r in sql("select mime from public.files where name ~ '(wav|html)$'")) == ['audio/wav', 'text/html'])
        if SHOTS: await A.screenshot(path=str(SHOTS / 'e-06-course.png'), full_page=True)
        z = zipped({'A1/Thema 1/lezen 1.html': page('Lezen'), 'A1/Thema 1/lezen 2.html': page('Lezen'), 'A1/Thema 3: Wonen/huis.txt': 'huis', '__MACOSX/A1/._x': 'x', 'A1/.DS_Store': 'x'}); d = await bring(A, [item('werk.zip', z, 'application/zip')])
        check('a zip is opened, without the rubbish inside; two pages with one title keep their file names', await d.locator('.up input:not([type=checkbox])').evaluate_all('l => l.map(x => x.value)') == ['lezen 1', 'lezen 2', 'huis']); await press(d, 'ارفع'); await toast(A, 'اترفع 3 ملفات')
        check('folders become units', [r['t'] for r in sql("select x->>'t' t from public.courses c, jsonb_array_elements(c.units) with ordinality as e(x, n) order by n")] == ['Thema 1: Hallo', 'Thema 2: De school', 'Thema 10', 'Thema 3: Wonen'])
        d = await bring(A, [item('thema_02 woorden.pdf', b'%PDF-1.4 test', 'application/pdf'), item('nieuw.pdf', b'%PDF-1.4 new')]); await expect(d).to_contain_text('مرفوع قبل كده'); check('a file that is there already is left out', await d.locator('.up input[type=checkbox]').evaluate_all('l => l.map(x => x.checked)') == [True, False]); await close(A)
        z = zipped({'B1/Kleurrijker/Thema 6/a.txt': 'a', 'B1/Kleurrijker/Thema 7/b.txt': 'b', 'B1/c.txt': 'c'}); d = await bring(A, [item('x.zip', z, 'application/zip'), item('los.txt', b'los')]); t = await d.locator('.up small').all_inner_texts(); check('a zip keeps its units when there are other files next to it, also deeper inside', [x.split('، ')[1] for x in t] == ['من غير وحدة', 'من غير وحدة', 'Thema 6', 'Thema 7'], t); await close(A)
        z = zipped({'هولندي B1/Thema 6 Opleiding/gesprek.html': page('Gesprek'), 'هولندي B1/Thema 6 Opleiding/woorden.pdf': '%PDF'}); d = await bring(A, [item('b1.zip', z, 'application/zip')]); check('on the page of a course, files go to that course', await d.get_by_label('الكورس', exact=True).input_value() == c['id'])
        await close(A); await tap(A, 'المكتبة'); d = await bring(A, [item('b1.zip', z, 'application/zip')]); check('and from the library it becomes one', await d.get_by_label('اسم الكورس الجديد').input_value() == 'هولندي B1'); await press(d, 'ارفع'); await toast(A, 'اترفع ملفين'); await expect(A.locator('.notice')).to_contain_text('لسه مقفول'); r = sql("select level, lang, audience, units->0->>'t' u from public.courses where title='هولندي B1'")[0]; check('with its level, its unit, and closed until a group gets it', r == {'level': 'B1', 'lang': 'nl', 'audience': 'groups', 'u': 'Thema 6 Opleiding'}, r)
        await press(A, 'خيارات الكورس'); await press(sheet(A), 'امسح الكورس'); await sheet(A).get_by_role('button', name='امسح نهائي').click(); await toast(A, 'الكورس اتمسح'); await go(A, 'course/' + c['id']); await expect(A.locator('h1')).to_have_text('Taal Compleet A1')
        d = await bring(A, [item('foto.html', b'<title>Foto</title><img src="img/huis.png"><img src="data:image/png;base64,x"><script src="https://x.nl/a.js"></script>', 'text/html')]); t = await d.locator('.up small').inner_text(); check('a page that needs files next to it gives a warning', 'huis.png' in t and 'a.js' not in t, t); await close(A)
        big = Path(tempfile.mkdtemp()) / 'big.mp4'; big.write_bytes(b'0' * 52428801); d = await bring(A, str(big)); await expect(d).to_contain_text('أكبر من 50 ميجا'); await press(d, 'ارفع'); await expect(d.locator('.err')).to_contain_text('علّم على ملف واحد'); check('a file over 50 MB is refused with what to do instead', True); await close(A)
        http('_test/fail?uploads=1'); d = await bring(A, [item('a.pdf', b'%PDF-1.4 a'), item('b.pdf', b'%PDF-1.4 b')]); await press(d, 'ارفع'); await expect(d.locator('.err')).to_contain_text('ملف واحد مترفعش'); n = one('select count(*)::int from public.files'); await press(d, 'جرّب اللي فشل تاني'); await toast(A, 'الملف اترفع'); check('when one fails the rest goes on, and only that one is tried again', n == 9 and one('select count(*)::int from public.files') == 10 and one("select count(*)::int from public.files where name='a.pdf'") == 1, n)
        http('_test/slow?ms=500'); n = one('select count(*)::int from public.files'); d = await bring(A, [item(f'stop {i}.txt', b'stop') for i in range(9)]); await press(d, 'ارفع'); await expect(d.locator('.total')).to_contain_text('اترفع 3 من 9'); await press(d, 'اقفل'); await expect(d).to_contain_text('توقف الرفع؟'); await shot(A, '05b-stop'); await press(d, 'كمّل رفع'); await A.keyboard.press('Escape'); await press(d, 'وقّف'); await expect(A.locator('dialog[open]')).to_have_count(0); http('_test/slow?ms=0'); await toast(A, 'من 9'); await A.wait_for_timeout(3600)
        k = one('select count(*)::int from public.files') - n; check('an upload does not vanish with a wrong tap, and can be stopped; what is up stays', 3 <= k < 9 and one('select count(*)::int from storage.objects') == one('select count(*)::int from public.files where path is not null') and await A.locator('.item', has_text='stop').count() == k, k)
        await press(A, 'رتّب وانقل'); [await A.locator('.file label', has_text=re.compile('^stop')).nth(i).click() for i in range(k)]; await press(A, 'امسح'); await sheet(A).get_by_role('button', name='امسح نهائي').click(); await toast(A, 'اتمسح'); await press(A, 'خلصت الترتيب')
        await press(A, 'لينك'); d = sheet(A); await fill(d, 'اللينك', 'https://youtu.be/dQw4w9WgXcQ?t=3'); await fill(d, 'الاسم', 'فيديو النطق'); await d.get_by_label('الوحدة', exact=True).select_option(label='Thema 2: De school'); await press(d, 'ضيفه'); await toast(A, 'اتضاف')
        await A.locator('a.item', has_text='plan').click(); await press(A, 'عدّل'); d = sheet(A); await d.get_by_label('للانستراكتورز بس').check(); await press(d, 'احفظ'); await toast(A, 'اتحفظ'); check('an answer sheet can be for instructors only', one("select audience from public.files where title='plan'") == 'staff')
        await tap(A, 'Taal Compleet A1'); await press(A, 'رتّب وانقل'); await press(A, 'أخّر Oefening: ik ben'); await expect(A.locator('.unit').first.locator('li').nth(1)).to_contain_text('Oefening'); await A.wait_for_timeout(300); check('files are put in order with a tap', [r['title'] for r in sql("select title from public.files where unit=(select units->0->>'id' from public.courses limit 1) order by pos")] == ['lezen 1', 'Oefening: ik ben', 'lezen 2'])
        for t in ['a', 'b']: await A.locator('.file label', has_text=re.compile(f'^{t}$')).click()
        await press(A, 'انقل'); d = sheet(A); await d.get_by_label('الوحدة', exact=True).select_option(label='+ وحدة جديدة'); await fill(d, 'اسم الوحدة الجديدة', 'Herhaling'); await press(d, 'انقل'); await toast(A, 'اتنقل'); check('several files move together, into a new unit if need be', one("select count(*)::int from public.files f join public.courses c on c.id=f.course_id, jsonb_array_elements(c.units) x where x->>'id'=f.unit and x->>'t'='Herhaling'") == 2)
        for t in ['a', 'b']: await A.locator('.file label', has_text=re.compile(f'^{t}$')).click()
        await press(A, 'امسح'); await sheet(A).get_by_role('button', name='امسح نهائي').click(); await toast(A, 'اتمسح'); await press(A, 'خلصت الترتيب'); check('and are removed together, from storage too', one('select count(*)::int from storage.objects') == 8 and one("select count(*)::int from public.files where title in ('a','b')") == 0)
        await press(A, 'خيارات Herhaling'); await press(sheet(A), 'امسح الوحدة'); await toast(A, 'الوحدة اتمسحت'); await press(A, 'خيارات Thema 10'); await press(sheet(A), 'أخّرها'); await expect(A.locator('.unit h2').nth(2)).to_have_text('Thema 3: Wonen'); check('units are moved and removed', one("select string_agg(x->>'t', '|') from public.courses c, jsonb_array_elements(c.units) x") == 'Thema 1: Hallo|Thema 2: De school|Thema 3: Wonen|Thema 10')
        await tap(A, 'المكتبة'); d = await bring(A, str(LESSON)); await d.get_by_label('الكورس', exact=True).select_option(label='من غير كورس'); check('a file can stand on its own', await d.get_by_role('button', name='كل الطلبة').get_attribute('aria-pressed') == 'true'); await d.locator('.up input:not([type=checkbox])').fill('تحضير محادثات'); await press(d, 'هولندي مسائي'); check('choosing a group switches "everyone" off', await d.get_by_role('button', name='كل الطلبة').get_attribute('aria-pressed') == 'false'); await press(d, 'ارفع'); await toast(A, 'الملف اترفع')
        check('and goes to that group', one("select count(*)::int from public.file_groups") == 1 and one("select course_id is null from public.files where title='تحضير محادثات'"))
        if SHOTS: await A.screenshot(path=str(SHOTS / 'e-07-library.png'), full_page=True)
        await A.locator('.drop').first.evaluate("e => { const d = new DataTransfer(); d.items.add(new File(['%PDF-1.4 sleep'], 'gesleept A1.pdf', { type: 'application/pdf' })); e.dispatchEvent(new DragEvent('dragover', { dataTransfer: d, bubbles: true, cancelable: true })); e.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })); }"); await expect(sheet(A).locator('.up input:not([type=checkbox])')).to_have_value('gesleept A1'); check('files can be dropped on the page from a computer', True); await close(A)
        await A.get_by_label('دوّر في كل الملفات').fill('school'); check('the search knows titles and units', await A.locator('main .list .item').count() == 3); await A.get_by_label('دوّر في كل الملفات').fill('')

        print('\nA student signs up')
        S = await phone('student'); await S.goto(BASE); await expect(S.locator('h1')).to_contain_text('أهلًا وسهلًا'); check('the front door greets in Dutch', await S.locator('.groet .nl').inner_text() in ['Goedemorgen', 'Goedemiddag', 'Goedenavond']); await shot(S, '08-door'); await S.get_by_role('link', name='حساب جديد').click()
        await expect(S.locator('.kindcard')).to_have_count(4); t = await S.locator('.door-in').inner_text(); check('she is asked what kind of student she is; an academy that is not listed stays out', 'طالب عادي' in t and 'Tulp Academie' in t and 'انستراكتور' in t and 'البيضا' not in t, t); await shot(S, '08b-kinds')
        await S.locator('.kindcard', has_text='Tulp').click(); await expect(S.locator('.joining .crest img')).to_be_visible(); check('and the sign of her academy stands above the form', await S.locator('.joining').inner_text() == 'اعمل حسابك\nطالب Tulp Academie غيّر' or 'طالب Tulp Academie' in await S.locator('.joining').inner_text())
        await fill(S, 'الاسم بالكامل', 'سارة عادل محمد'); await fill(S, 'رقم الموبايل', '0102222'); await fill(S, 'اختار باسورد', 'sara-pass-1'); await press(S, 'اعمل الحساب'); await expect(S.locator('.err')).to_contain_text('رقم الموبايل ناقص'); check('a number that is too short is caught at once', True)
        await fill(S, 'رقم الموبايل', '010 2222 3333'); await S.get_by_label('المستوى').select_option('A1'); await shot(S, '09-signup'); await press(S, 'اعمل الحساب'); await expect(S.locator('h1')).to_have_text('طلبك وصل'); check('she waits for the office, under the same sign', await S.locator('.door-top .crest img').count() == 1)
        O = await phone('unlisted'); await O.goto(BASE + '#new-' + one("select slug from public.academies where name='الأكاديمية البيضا'")); await expect(O.locator('.joining')).to_contain_text('طالب الأكاديمية البيضا'); check('an academy that is not listed opens with its own link', await O.locator('.joining a').count() == 0); await O.context.close()
        await A.reload(); await expect(A.locator('.dock .count')).to_contain_text('1'); await go(A, ''); await A.get_by_role('link', name=re.compile('مستنيين موافقتك')).click()
        await expect(A.locator('main')).to_contain_text('وهيتربط ببياناته'); check('the office sees from which academy', await A.locator('.req .crest img').count() == 1 and await A.locator('.req').get_by_label('نوع الحساب').evaluate('s => s.selectedOptions[0].text') == 'طالب Tulp Academie'); await shot(A, '10-accounts'); await press(A, 'اقبل'); await expect(sheet(A)).to_contain_text('اتفتح'); await close(A)
        check('she is tied to the record that was already there', one("select count(*)::int from public.people where phone='201022223333' and user_id is not null") == 1)
        await press(S, 'شوف لو وافقوا'); await expect(S.locator('h1')).to_have_text('أهلًا يا سارة'); check('her kind is kept, and the sign hangs in the platform', one("select academy_id from public.people where phone='201022223333'") == tulp['id'] and await S.locator('.top .crest img').count() == 1)
        t = await S.locator('main').inner_text(); check('she sees her next lesson, her instructor, the Zoom link and her course', 'النهارده 11 م' in t and 'ريهام سعيد' in t and 'خلصت 0 من 8' in t and await S.get_by_role('link', name='ادخل الحصة').first.get_attribute('href') == 'https://zoom.us/j/123', t[:400]); await shot(S, '11-home')

        print('\nLinks for everybody')
        await go(A, 'accounts'); t = await A.locator('main').inner_text(); check('the accounts page knows who still has none', 'لسه من غير حساب' in t and 'أحمد سامي' in t and 'ناقصهم رقم موبايل' in t and 'منة خالد' in t, t)
        n = await A.locator('section', has_text='ابعت لينك الدخول').first.locator('li').count(); await press(A, f'ابعت لـ {n} ورا بعض'); d = sheet(A); await expect(d.get_by_role('link', name=re.compile('^ابعت لـ'))).to_be_visible(); a = d.locator('.queue a'); wa = urllib.parse.unquote(await a.get_attribute('href')); who = await d.locator('h3').inner_text()
        check('one after the other, each with a link of their own', f'أهلًا يا {who.split()[0]}' in wa and '#go-' in wa and one('select count(*)::int from public.invites') == 1, wa[:120]); await shot(A, '12-queue')
        await a.evaluate("e => { e.removeAttribute('href'); e.removeAttribute('target') }"); await a.click(); await expect(d).to_contain_text(f'2 من {n}'); await press(d, 'اللي بعده'); await expect(d).to_contain_text(f'3 من {n}'); await close(A); await expect(A.locator('main')).to_contain_text('آخر لينك النهارده'); check('the page remembers who got one', True)
        X = await phone('from the queue'); await X.goto(go_code(wa)); await expect(X.locator('h1')).to_contain_text(f'أهلًا يا {who.split()[0]}'); check('and that link opens for that person', True); await X.context.close()

        print('\nHer courses')
        await tap(S, 'الكورسات'); await S.locator('a.course').click(); await expect(S.locator('h1')).to_have_text('Taal Compleet A1'); t = await S.locator('main').inner_text(); check('she sees the units, and not the answers for instructors', 'Thema 1: Hallo' in t and 'Thema 10' in t and 'plan' not in t, t); await shot(S, '13-course')
        await S.locator('.tick').first.click(); await expect(S.locator('.hero')).to_contain_text('خلصت 1 من 8'); check('a tick says it is done', one('select count(*)::int from public.study where finished') == 1); await S.locator('.tick').first.click(); await expect(S.locator('.hero')).to_contain_text('خلصت 0 من 8')
        async def unfold(t):
            u = S.locator('details.unit', has=S.locator('h2', has_text=t)); 
            if await u.get_attribute('open') is None: await u.locator('summary').click()
            return u
        u = await unfold('Thema 2'); await u.locator('.item', has_text='luisteren').click(); await expect(S.locator('.stage audio')).to_be_visible(); await S.locator('audio').evaluate('a => a.play()'); await expect(S.locator('.btn.done')).to_be_visible(); await shot(S, '14-audio'); check('a sound plays inside, and is done when it has ended', one("select finished from public.study s join public.files f on f.id=s.file_id where f.title='luisteren thema 2'") is True)
        await press(S, 'رجوع'); await expect(S.locator('.hero')).to_contain_text('خلصت 1 من 8'); u = await unfold('Thema 2'); await u.locator('.item', has_text='فيديو النطق').click(); await expect(S.locator('.stage iframe')).to_have_attribute('src', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0'); check('a YouTube lesson opens inside the platform', True); await press(S, 'رجوع')

        print('\nShe studies')
        await tap(S, 'الكورسات'); await S.get_by_role('button', name=re.compile('تحضير محادثات')).first.click(); await expect(S.locator('.saved')).to_have_text('محفوظ'); fr = S.frame_locator('.viewer iframe')
        await expect(fr.locator('h1').first).to_be_visible(); f = S.frames[-1]; await shot(S, '15-lesson')
        await f.evaluate("localStorage.setItem('my-work','half done'); window.MM.report({quiz:[17,20],miss:['النفي','النفي'],pct:.4,items:[{k:'t',label:'مواضيع',v:3,of:16}]})")
        await S.wait_for_timeout(1600); lesson = one("select id from public.files where title='تحضير محادثات'")
        r = sql(f"select opens,pct::float,quizzes,misses,data from public.study where file_id='{lesson}'")[0]
        check('her work and her result are in the database', r['opens'] == 1 and r['pct'] == .4 and r['quizzes'][0]['s'] == 17 and r['misses'] == {'النفي': 2} and 'half done' in r['data'], r)
        await S.reload(); await expect(S.locator('.saved')).to_have_text('محفوظ'); check('after a reload her work is back', await S.frames[-1].evaluate("localStorage.getItem('my-work')") == 'half done')
        http('_test/offline?on=1'); await S.frames[-1].evaluate("localStorage.setItem('my-work','done offline')"); await expect(S.locator('.saved')).to_contain_text('مش متصل', timeout=12000)
        http('_test/offline?on=0'); await S.evaluate("dispatchEvent(new Event('online'))"); await expect(S.locator('.saved')).to_have_text('محفوظ'); check('what she did without internet is saved when it returns', 'done offline' in one(f"select data from public.study where file_id='{lesson}'"))
        http('_test/offline?on=1'); await S.frames[-1].evaluate("localStorage.setItem('my-work','closed offline'); MM.report({quiz:[9,10],miss:['الماضي']})"); await S.wait_for_timeout(300); await S.goto('about:blank'); http('_test/offline?on=0'); await S.goto(BASE + '#open/' + lesson); await expect(S.locator('.saved')).to_have_text('محفوظ')
        check('even when the page was closed without internet', await S.frames[-1].evaluate("localStorage.getItem('my-work')") == 'closed offline' and 'closed offline' in one(f"select data from public.study where file_id='{lesson}'"))
        r = sql(f"select quizzes,misses from public.study where file_id='{lesson}'")[0]; check('and the result she got then counts too, once', [q['s'] for q in r['quizzes']] == [17, 9] and r['misses'] == {'النفي': 2, 'الماضي': 1}, r)
        await S.frames[-1].evaluate("MM.report({pct:.4})"); await S.locator('.viewer').get_by_role('button', name='رجوع').click(); await expect(S.locator('h1')).to_have_text('الكورسات'); await expect(S.locator('main')).to_contain_text('وصلت 40%'); check('the list shows how far she is', True)
        async with S.context.expect_event('request', lambda r: '/object/sign/files/' in r.url and 'token=' in r.url) as hit: await go(S, 'course/' + c['id']); u = await unfold('Thema 2'); await u.locator('.item', has_text='woorden').click()
        r = await (await hit.value).response(); check('a PDF opens in its own tab through a link that only works for a while', r.status == 200 and len(S.context.pages) == 2, (r.status, len(S.context.pages))); [await x.close() for x in S.context.pages[1:]]
        staff = one("select id from public.files where title='plan'"); await go(S, 'open/' + staff); await S.wait_for_timeout(400); check('a file that is not hers does not open', await S.locator('.viewer').count() == 0); await tap(S, 'تقدمي'); await expect(S.locator('h1')).to_have_text('تقدمي'); t = await S.locator('main').inner_text(); check('her progress page has courses, results, mistakes and attendance', 'نتايجك' in t and '9/10' in t and 'النفي' in t and 'الحضور' in t, t); await shot(S, '16-progress')

        print('\nThe instructor')
        await I.reload(); await expect(I.locator('main')).to_contain_text('حصة واحدة النهارده'); await shot(I, '17-instructor'); await I.get_by_role('link', name='سجّل الحضور').click()
        await press(I, 'احفظ الحضور'); await toast(I, 'فاضل 3 طلبة من غير علامة'); check('attendance is not saved half filled', one('select count(*)::int from public.sessions') == 0)
        await press(I, 'الكل حضر'); await I.get_by_role('radiogroup', name='أحمد سامي').get_by_role('radio', name='غاب').click(); await fill(I, 'اتشرح إيه', 'Thema 1: Hallo'); await shot(I, '18-attendance'); await press(I, 'احفظ الحضور'); await toast(I, 'الحضور اتحفظ')
        s = sql('select minutes,topic,att,rate::float from public.sessions')[0]; check('attendance is saved with the length and her rate', s['minutes'] == 90 and s['rate'] == 200 and sorted(s['att'].values()) == ['a', 'p', 'p'] and s['topic'] == 'Thema 1: Hallo', s)
        t = await I.locator('main').inner_text(); check('she sees who came and who studied', 'الحضور 1 من 1' in t and '9/10' in t, t[:400]); await shot(I, '19-group')
        await tap(I, 'الكورسات'); await I.locator('a.course').click(); await expect(I.locator('h1')).to_have_text('Taal Compleet A1'); t = await I.locator('main').inner_text(); check('she sees the whole course, with the files for instructors', 'plan' in t and 'للانستراكتورز' in t and 'Oefening' in t and await I.locator('.tick').count() == 0, t)
        await go(I, ''); seen = json.dumps(await I.evaluate("(async()=>{const k=Object.keys(localStorage).find(k=>k==='gn:auth');const t=JSON.parse(localStorage.getItem(k)).access_token;const C=window.GN_CONFIG;const r=await fetch(C.url+'/rest/v1/rpc/home',{method:'POST',headers:{apikey:C.key,authorization:'Bearer '+t,'content-type':'application/json'},body:'{}'});return r.json()})()"), ensure_ascii=False)
        check('no phone number, note or money reaches her phone at all', not re.search(r'2010[2-9]\d{7}|بيدفع كاش|"rate"|"phone"', seen)); await go(I, 'money'); await expect(I.locator('h1')).to_have_text('مش موجود'); check('there is no money page for her', True)

        print('\nMoney')
        await A.reload(); await go(A, 'money'); await expect(A.locator('main')).to_contain_text('مستحق 300 جنيه'); check('an hour and a half at 200 makes 300', True)
        await press(A, 'سجّل دفع'); d = sheet(A); check('the amount is filled in already', await d.get_by_label('المبلغ بالجنيه').input_value() == '300'); await press(d, 'احفظ'); await toast(A, 'اتسجل')
        await go(A, 'groups'); await A.locator('.wall a', has_text='هولندي مسائي').click(); await press(A, 'مبلغ مطلوب من كل المجموعة'); d = sheet(A); await fill(d, 'المبلغ على كل طالب', '1500'); await press(d, 'سجّله'); await toast(A, 'اتسجل')
        check('a fee is put on every student of the group', one("select count(*)::int from public.ledger where type='due' and amount=1500") == 3)
        await go(A, 'students'); await A.locator('a.item', has_text='سارة عادل').click(); await expect(A.locator('main')).to_contain_text('باقي 1,500 جنيه'); await press(A, 'سجّل دفعة'); d = sheet(A); await fill(d, 'المبلغ بالجنيه', '700'); await press(d, 'احفظ'); await expect(A.locator('main')).to_contain_text('باقي 800 جنيه'); check('part of it is paid, the rest stays', True)
        t = await A.locator('main').inner_text(); check('the office sees her attendance and her study on the same page', 'الحضور 1 من 1' in t and '9 من 10' in t and 'النفي' in t, t); 
        check('and how far she is in her course', '1 من 8' in t, t)
        if SHOTS: await A.screenshot(path=str(SHOTS / 'e-20-student.png'), full_page=True)
        await go(A, 'money'); check('the month adds up', 'اتحصّل من الطلبة' in (t := await A.locator('main').inner_text()) and '700 جنيه' in t and '400 جنيه' in t, t[:300])

        print('\nThe calendar')
        day = lambda n: (date.today() + timedelta(n)).isoformat(); wd = (date.today().weekday() + 1) % 7; sat = (6 - wd) % 7 or 7; SHORT = ['أحد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة', 'سبت']
        ev = lambda: sql('select id, title, academy_id, day::text, t, m, mode, rule, array(select x::text from unnest(skip) x) as skip, alarm, uid from public.events order by created_at, title'); row = lambda g, t: g.locator('.slotrow', has_text=t)
        shut = lambda g: expect(g.locator('dialog[open]')).to_have_count(0)
        chosen = lambda box: box.locator('.chip[aria-pressed=true]').all_inner_texts(); menu = lambda g, t: sheet(g).locator('.act', has_text=re.compile(f'^{t}$')).click()
        await tap(A, 'التقويم'); await expect(A.locator('main')).to_contain_text('مواعيدك على تقويم تاني'); await expect(row(A, 'هولندي مسائي')).to_be_visible(); check('the lessons of the groups stand in the calendar by themselves', True)
        await press(A, 'ميعاد جديد'); d = sheet(A); await fill(d, 'اسم الميعاد', 'Tu.A1.On'); check('a title says which academy it is, and that it is online', 'Tulp Academie' in await chosen(d) and 'أونلاين، تذكير قبله بنص ساعة' in await d.locator('summary').inner_text(), (await chosen(d), await d.locator('summary').inner_text()))
        await fill(d, 'اليوم', day(sat)); await fill(d, 'من', '13:00'); check('the end moves along with the beginning', await d.get_by_label('لحد', exact=True).input_value() == '15:00'); await d.get_by_label('يتكرر').select_option('w1'); await d.locator('.chip', has_text='اتنين').click(); await d.locator('summary').click(); await fill(d, 'اللينك', 'zoom.us/j/9'); await d.locator('summary').click(); await shot(A, '21-event')
        await press(d, 'ضيفه'); bad = await d.evaluate("d => !d.querySelector('input[type=url]').validity.valid"); check('an address without https is not taken, and the form opens there', bad and not ev() and await d.locator('details').get_attribute('open') is not None); await fill(d, 'اللينك', 'https://zoom.us/j/9'); await press(d, 'ضيفه'); await shut(A); await toast(A, 'الميعاد اتضاف'); e = ev()[0]
        check('a lesson that comes back on two days a week', e['rule'] == {'f': 'w', 'n': 1, 'd': [1, 6]} and e['day'] == day(sat) and e['t'] == '13:00' and e['m'] == 120 and e['mode'] == 'on' and e['academy_id'] == tulp['id'] and e['alarm'] == 30, e); await expect(row(A, 'Tu.A1.On')).to_contain_text('Tulp Academie، أونلاين، ساعتين'); await shot(A, '22-day')
        await press(A, 'ميعاد جديد'); d = sheet(A); await fill(d, 'اسم الميعاد', 'كشف سنان'); await d.locator('.chip', has_text='شخصي').click(); await fill(d, 'من', '14:30'); await expect(d.locator('.clash')).to_contain_text('Tu.A1.On'); check('it warns when something is there already', True); await fill(d, 'من', '15:00'); await expect(d.locator('.clash')).to_be_hidden(); check('and is quiet when one begins as the other ends', True); await press(d, 'ضيفه'); await shut(A); await toast(A, 'الميعاد اتضاف'); check('something private belongs to no academy', ev()[1]['academy_id'] is None)
        await row(A, 'Tu.A1.On').click(); d = sheet(A); await expect(d).to_contain_text('كل أسبوع: السبت والاثنين'); check('a tap shows it, with the way in', await d.get_by_role('link', name='ادخل').get_attribute('href') == 'https://zoom.us/j/9'); await press(d, 'عدّل'); await menu(A, 'الميعاد ده بس'); d = sheet(A); check('one of a row does not repeat itself', await d.get_by_label('يتكرر').count() == 0 or not await d.get_by_label('يتكرر').is_visible()); await fill(d, 'من', '18:00'); await press(d, 'احفظ'); await shut(A); await toast(A, 'اتحفظ'); e = ev()
        check('only that one moves; the row leaves a gap there', len(e) == 3 and e[0]['skip'] == [day(sat)] and e[2]['day'] == day(sat) and e[2]['t'] == '18:00' and e[2]['rule'] is None and e[2]['title'] == 'Tu.A1.On', e)
        for _ in range(9): await A.get_by_role('button', name='اللي بعده', exact=True).click()
        await row(A, 'Tu.A1.On').click(); await press(sheet(A), 'عدّل'); await menu(A, 'ده واللي بعده'); d = sheet(A); await fill(d, 'اسم الميعاد', 'Tu.A2.On'); await press(d, 'احفظ'); await shut(A); await toast(A, 'اتحفظ'); e = ev(); check('from a day on it is different, and before that it stays', len(e) == 4 and e[0]['rule']['until'] == day(sat + 8) and e[3]['day'] == day(sat + 9) and e[3]['title'] == 'Tu.A2.On' and e[3]['rule'] == {'f': 'w', 'n': 1, 'd': [1, 6]}, e)
        await row(A, 'Tu.A2.On').click(); await press(sheet(A), 'انسخه'); d = sheet(A); await fill(d, 'من', '20:00'); await press(d, 'ضيفه'); await shut(A); await toast(A, 'الميعاد اتضاف'); check('a copy is one of its own', len(ev()) == 5)
        await row(A, '8 م').click(); await press(sheet(A), 'امسح'); await sheet(A).get_by_role('button', name='امسح', exact=True).click(); await shut(A); await toast(A, 'اتمسح'); await row(A, 'Tu.A2.On').click(); await press(sheet(A), 'امسح'); await menu(A, 'كل المواعيد المتكررة'); await press(sheet(A), 'امسحهم كلهم'); await shut(A); await expect(row(A, 'Tu.A2.On')).to_have_count(0); check('one goes, or the whole row', [x['title'] for x in ev()] == ['Tu.A1.On', 'كشف سنان', 'Tu.A1.On'], ev())
        cal = lambda extra='': ('BEGIN:VCALENDAR\r\n' + '\r\n'.join(['BEGIN:VEVENT', f'DTSTART;TZID=Africa/Cairo:{day(1).replace("-", "")}T090000', f'DTEND;TZID=Africa/Cairo:{day(1).replace("-", "")}T110000', 'RRULE:FREQ=WEEKLY', 'UID:w1@g', 'SUMMARY:Tlp B1 off', 'LOCATION:الدقي', 'END:VEVENT', 'BEGIN:VEVENT', f'DTSTART;VALUE=DATE:{day(3).replace("-", "")}', f'DTEND;VALUE=DATE:{day(4).replace("-", "")}', 'UID:d1@g', 'SUMMARY:فسحة', 'END:VEVENT', 'BEGIN:VEVENT', 'DTSTART:20200101T100000Z', 'DTEND:20200101T110000Z', 'UID:old@g', 'SUMMARY:زمان', 'END:VEVENT', extra, 'END:VCALENDAR'])).encode()
        await press(A, 'هات مواعيد من تقويم تاني'); d = sheet(A); await d.locator('input[type=file]').set_input_files(item('export.ical.zip', zipped({'me@gmail.com.ics': cal()}), 'application/zip')); await expect(d).to_contain_text('لقيت ميعادين'); await shot(A, '23-import'); await press(d, 'ضيفهم للتقويم'); await toast(A, 'اتضاف ميعادين'); e = [x for x in ev() if x['uid']]
        check('the zip Google makes comes in: what is still to come, with academy and place', sorted((x['title'], x['mode'], x['academy_id'] == tulp['id'], x['t']) for x in e) == [('Tlp B1 off', 'off', True, '09:00'), ('فسحة', '', False, None)], e)
        await press(A, 'هات مواعيد من تقويم تاني'); d = sheet(A); await d.locator('input[type=file]').set_input_files(item('again.ics', cal(), 'text/calendar')); await expect(d).to_contain_text('موجود عندك'); await press(d, 'ضيفهم للتقويم'); await toast(A, 'علّم على ميعاد'); await close(A); check('bringing it in twice makes nothing double', len([x for x in ev() if x['uid']]) == 2)
        check('nobody else can see any of it', sql("select count(*)::int c from public.events where person_id <> (select id from public.people where name='محمود الأسواني')")[0]['c'] == 0 and 'كشف سنان' not in json.dumps(await I.evaluate("(async()=>{const t=JSON.parse(localStorage.getItem('gn:auth')).access_token,C=window.GN_CONFIG;const r=await fetch(C.url+'/rest/v1/events?select=*',{headers:{apikey:C.key,authorization:'Bearer '+t}});return r.json()})()"), ensure_ascii=False))
        w = await browser.new_context(viewport={'width': 1280, 'height': 900}, locale='ar-EG', timezone_id='Africa/Cairo', storage_state=await A.context.storage_state()); D = await w.new_page(); D.set_default_timeout(9000); D.on('pageerror', lambda e: errors.append(f'computer: {e}')); await D.goto(BASE + '#calendar'); await D.get_by_role('radio', name='أسبوع').click(); await expect(D.locator('.week')).to_be_visible(); b = await D.locator('.wc').nth(3).bounding_box(); n = await D.locator('.wt span').count(); await D.mouse.click(b['x'] + 4, b['y'] + b['height'] / n * 1.6); d = sheet(D); await expect(d).to_contain_text('ميعاد جديد')
        first = int((await D.locator('.week').evaluate("w => w.querySelector('.wt span').textContent")).split()[0]); check('the evening lesson stands in one piece, past midnight', first == 9 and n == 16, (first, n)); check('on a computer a click in the week starts an appointment there and then', await d.get_by_label('من', exact=True).input_value() == f'{first + 1:02d}:30' and await d.get_by_label('اليوم', exact=True).input_value() == (date.today() - timedelta((wd + 1) % 7) + timedelta(3)).isoformat(), (first, await d.get_by_label('من', exact=True).input_value())); await D.keyboard.press('Escape'); await shot(D, '24-week'); await D.get_by_role('radio', name='شهر').click(); await expect(D.locator('.maand .md')).not_to_have_count(0); await shot(D, '25-month'); await w.close()

        print('\nA lesson moves')
        await go(A, 'groups'); await A.locator('.wall a', has_text='هولندي مسائي').click(); await A.locator('.list .item', has_text='انقل أو الغي').first.click(); await press(sheet(A), 'انقل الحصة دي'); d = sheet(A); await fill(d, 'اليوم الجديد', day(1)); await fill(d, 'الساعة', '17:00'); await press(d, 'انقلها'); await expect(sheet(A).locator('.letter')).to_contain_text('اتنقلت'); await press(sheet(A), 'نزّله إعلان للمجموعة'); await toast(A, 'الإعلان نزل للمجموعة')
        await S.reload(); await go(S, ''); await expect(S.locator('h1')).to_have_text('أهلًا يا سارة'); t = await S.locator('main').inner_text(); check('the student reads it, and sees the new hour', 'بكرا 5 م' in t and 'بدل' in t and 'اتنقلت' in t, t[:400]); await shot(S, '26-moved'); await press(S, 'قريته، اخفيه'); await S.reload(); await expect(S.locator('h1')).to_have_text('أهلًا يا سارة'); check('what she has read stays away', await S.locator('.word').count() == 0)
        await I.reload(); await go(I, 'calendar'); await I.locator('.strip7 button').nth((wd + 2) % 7).click() if (wd + 1) % 7 != 6 else await press(I, 'اللي بعده'); await expect(row(I, 'هولندي مسائي')).to_contain_text('5 م'); check('the instructor has it in her calendar too', True); await row(I, 'هولندي مسائي').click(); check('but cannot move it herself', await sheet(I).get_by_role('button', name='انقل الحصة دي').count() == 0); await close(I)
        await A.locator('.list .item', has_text='بدل').first.click(); await press(sheet(A), 'رجّعها لميعادها'); await toast(A, 'رجعت لميعادها'); check('and back again', one("select jsonb_array_length(moves) from public.groups where name='هولندي مسائي'") == 0)
        await A.locator('.list .item', has_text='انقل أو الغي').first.click(); await press(sheet(A), 'الغي الحصة دي'); await press(sheet(A), 'الغيها'); await expect(sheet(A).locator('.letter')).to_contain_text('اتلغت'); await close(A); await S.reload(); await expect(S.locator('h1')).to_have_text('أهلًا يا سارة'); check('a cancelled lesson is gone for her', 'النهارده' not in await S.locator('main').inner_text()); sql("update public.groups set moves='[]'"); await A.reload()

        print('\nThe office decides')
        flip = lambda g, t: g.locator('.toggle', has_text=t).locator('input').click()
        await go(A, 'settings'); await flip(A, 'الحضور والغياب'); await flip(A, 'باقي الحساب'); await A.wait_for_timeout(400); check('switches save themselves', one("select data from public.settings") == {'s_attendance': False, 's_balance': True}); await S.reload(); await expect(S.locator('main')).to_contain_text('باقي 800 جنيه'); await go(S, 'progress'); await expect(S.locator('h1')).to_have_text('تقدمي'); check('she sees her balance now, and no attendance', 'الحضور' not in await S.locator('main').inner_text()); await flip(A, 'الحضور والغياب'); await flip(A, 'باقي الحساب'); await flip(A, 'أرقام الطلبة'); await A.wait_for_timeout(400); await I.reload(); await go(I, 'groups'); await I.locator('.wall a').first.click(); await expect(I.get_by_role('link', name='واتساب سارة عادل')).to_have_attribute('href', re.compile('wa.me/201022223333')); check('an instructor gets the numbers only when the office says so', True); await flip(A, 'أرقام الطلبة')
        await go(A, 'library'); await press(A, 'كورس جديد'); d = sheet(A); await d.get_by_label('المستوى', exact=True).select_option('B2'); await fill(d, 'اسم الكورس', 'كورس خاص'); await press(d, 'اعمل الكورس'); await expect(A.locator('h1')).to_have_text('كورس خاص'); await go(A, 'students'); await A.locator('a.item', has_text='سارة عادل').click(); await press(A, 'افتح كورس'); d = sheet(A); await d.get_by_label('الكورس', exact=True).select_option(label='كورس خاص'); await fill(d, 'لحد يوم', day(5)); await press(d, 'افتحه'); await toast(A, 'الكورس اتفتح'); await expect(A.locator('main')).to_contain_text('مفتوح للحساب ده لحد')
        await go(S, 'library'); await S.reload(); await expect(S.locator('main')).to_contain_text('كورس خاص'); t = await S.locator('main').inner_text(); check('a course can be opened for one student, up to a day', 'مفتوح لحد' in t and one('select count(*)::int from public.course_people') == 1, t); await shot(A, '27-student')
        await press(A, 'شوف المنصة زي الطالب'); await expect(A.locator('h1')).to_have_text('أهلًا يا سارة'); await expect(A.locator('.mask')).to_contain_text('سارة عادل'); await tap(A, 'الكورسات'); await A.locator('a.course', has_text='Taal Compleet').click(); await A.locator('.tick').first.click(); await toast(A, 'انت بتتفرج بس'); check('the office walks around as her, and changes nothing', one('select count(*)::int from public.study where finished') == 1); await shot(A, '28-mask'); await press(A, 'ارجع للإدارة'); await expect(A.locator('h1')).to_have_text('سارة عادل'); await A.locator('.own').get_by_role('button', name='اقفله').click(); await toast(A, 'الكورس اتقفل'); check('and closes it again', one('select count(*)::int from public.course_people') == 0)
        await go(A, 'students'); await A.locator('a.item', has_text='أحمد سامي').click(); await press(A, 'اكتب باسورد'); d = sheet(A); word = await d.get_by_label('الباسورد', exact=True).input_value(); await press(d, 'احفظه'); t = await letter(A); check('the office picks a password and gets the message for it', word in t and '01033334444' in t and len(word) >= 8, t); await close(A); H = await phone('password from the office'); await H.goto(BASE); await fill(H, 'رقم الموبايل', '01033334444'); await fill(H, 'الباسورد', word); await press(H, 'دخول'); await expect(H.locator('h1')).to_have_text('أهلًا يا أحمد'); check('with which he comes in', True)
        await go(A, 'settings'); await press(A, 'إعلان جديد'); d = sheet(A); await fill(d, 'الإعلان', 'امتحان GN+ يوم الخميس'); await d.locator('.chip', has_text='طلاب Tulp Academie').click(); await press(d, 'نزّله'); await toast(A, 'الإعلان نزل'); await S.reload(); await go(S, ''); await expect(S.locator('.word')).to_contain_text('امتحان'); await H.reload(); await expect(H.locator('h1')).to_have_text('أهلًا يا أحمد'); check('news goes to one kind of students only', 'امتحان' not in await H.locator('main').inner_text())
        await go(A, 'students'); await press(A, 'حدد كذا طالب'); [await A.locator('.list label', has_text=t).click() for t in ['أحمد سامي', 'منة خالد']]; await shot(A, '29-many'); await press(A, 'غيّر النوع'); d = sheet(A); await d.get_by_label('نوع الحساب').select_option(label='طالب Tulp Academie'); await press(d, 'احفظ'); await toast(A, 'النوع اتغير'); check('many students change kind at once', one(f"select count(*)::int from public.people where academy_id='{tulp['id']}'") == 3); await press(A, 'خلصت'); await H.reload(); await expect(H.locator('.word', has_text='امتحان')).to_have_count(1); check('and see their academy and its news from then on', await H.locator('.top .crest img').count() == 1)
        await A.locator('.filter .chip', has_text='Tulp').click(); await expect(A.locator('.list .person')).to_have_count(3); await A.get_by_label('اعرض').select_option('off'); await expect(A.locator('.list .person')).to_have_count(1); check('the list is sifted by kind and by what is missing', 'منة خالد' in await A.locator('.list').inner_text())
        await go(A, 'settings'); await flip(A, 'الطلبة يسجلوا بنفسهم'); await A.wait_for_timeout(400); K = await phone('late'); await K.goto(BASE + '#new-gn'); await expect(K.locator('h1')).to_have_text('التسجيل مقفول دلوقتي'); await K.goto(BASE + '#new'); await K.reload(); await expect(K.locator('.kindcard')).to_have_count(1); check('signing up can be closed for students', True); await flip(A, 'الطلبة يسجلوا بنفسهم'); await flip(A, 'اقبل اللي رقمه عندي لوحده'); await fill(A, 'كلمة ترحيب في صفحة الدخول', 'التسجيل مفتوح لحد السبت'); await press(A, 'احفظ'); await toast(A, 'اتحفظ')
        await K.goto(BASE); await expect(K.locator('.door .notice')).to_have_text('التسجيل مفتوح لحد السبت'); check('the office writes on the front door', True); await K.goto(BASE + '#new-student'); await fill(K, 'الاسم بالكامل', 'كريم فتحي'); await fill(K, 'رقم الموبايل', '01055556666'); await fill(K, 'اختار باسورد', 'karim-pass-1'); await press(K, 'اعمل الحساب'); await expect(K.locator('h1')).to_have_text('أهلًا يا كريم'); check('whoever the office wrote down comes in at once, if it wants that', one('select count(*)::int from public.requests') == 0); await K.context.close(); await flip(A, 'اقبل اللي رقمه عندي لوحده'); await A.wait_for_timeout(300)

        print('\nReminders')
        fake = "(() => { const K = 'fake-push', get = () => { const j = JSON.parse(localStorage.getItem(K)); return j && { endpoint: j.endpoint, toJSON: () => j, unsubscribe: async () => { localStorage.removeItem(K); return true; } }; }, b = x => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, ''); PushManager.prototype.getSubscription = async () => get(); PushManager.prototype.subscribe = async o => { window.asked = o; const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']); localStorage.setItem(K, JSON.stringify({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + Math.random().toString(36).slice(2), keys: { p256dh: b(await crypto.subtle.exportKey('raw', k.publicKey)), auth: b(crypto.getRandomValues(new Uint8Array(16))) } })); return get(); }; })()"
        full = await p.chromium.launch(channel='chromium'); q = await full.new_context(viewport={'width': 390, 'height': 844}, locale='ar-EG', timezone_id='Africa/Cairo', storage_state=await A.context.storage_state()); await q.grant_permissions(['notifications'], origin=BASE.rstrip('/')); Q = await q.new_page(); Q.set_default_timeout(9000); Q.on('pageerror', lambda e: errors.append(f'reminders: {e}'))      # the small browser knows no notifications
        await Q.add_init_script(fake); http('_test/rang'); await Q.goto(BASE + '#calendar'); await expect(Q.locator('.bell')).to_contain_text('التذكير مقفول'); await press(Q, 'فعّل التذكير'); await toast(Q, 'هيوصلك إشعار تجربة'); check('a phone asks for reminders and gets a first one', one('select count(*)::int from public.pushes') == 1 and len(http('_test/rang')) == 1 and await Q.evaluate('asked.userVisibleOnly && asked.applicationServerKey.length') == 65 and await Q.locator('.bell').count() == 0)
        cdp = await q.new_cdp_session(Q); regs = []; cdp.on('ServiceWorker.workerRegistrationUpdated', lambda e: regs.extend(e['registrations'])); await cdp.send('ServiceWorker.enable'); await Q.wait_for_timeout(400); await cdp.send('ServiceWorker.deliverPushMessage', {'origin': BASE.rstrip('/'), 'registrationId': regs[-1]['registrationId'], 'data': json.dumps({'title': 'Tu.A1.On', 'body': 'بعد 30 دقيقة، 1 م', 'url': 'calendar', 'tag': 'a'})}); await Q.wait_for_timeout(500)
        n = await Q.evaluate("navigator.serviceWorker.getRegistration().then(r => r.getNotifications()).then(l => l.map(x => [x.title, x.body, x.data.url]))"); check('what arrives is shown', n == [['Tu.A1.On', 'بعد 30 دقيقة، 1 م', 'calendar']], n)
        await go(Q, 'settings'); await expect(Q.locator('main')).to_contain_text('شغال على الجهاز ده'); await press(Q, 'جرّبه'); await toast(Q, 'الإشعار في الطريق'); check('it can be tried', len(http('_test/rang')) == 1); await press(Q, 'وقّفه'); await toast(Q, 'التذكير وقف'); check('and switched off', one('select count(*)::int from public.pushes') == 0); await full.close(); await H.context.close(); await go(S, 'progress')

        print('\nChanging and closing')
        await go(A, 'students'); await A.locator('a.item', has_text='سارة عادل').click(); await press(A, 'عدّل'); d = sheet(A); await fill(d, 'رقم الموبايل', '01099990000'); await press(d, 'احفظ'); await shut(A); await toast(A, 'اتحفظ')
        check('her login follows her new number', one("select count(*)::int from auth.users where email='201099990000@gnplus.invalid'") == 1)
        await press(A, 'وقّف الحساب'); await sheet(A).get_by_role('button', name='وقّف').click(); await toast(A, 'الحساب اتوقف'); await S.reload(); await expect(S.locator('h1')).to_have_text('حسابك واقف دلوقتي'); check('a stopped student gets in nowhere', True)
        await press(A, 'رجّع الحساب'); await toast(A, 'الحساب رجع'); await S.reload(); await expect(S.locator('h1')).to_have_text('تقدمي'); check('and is back with one tap', True)
        await press(A, 'لينك لباسورد جديد'); url = go_code(await letter(A)); await close(A); N = await phone('new password'); await N.goto(url); await fill(N, 'الباسورد الجديد', 'sara-pass-2'); await press(N, 'احفظ وادخل'); await expect(N.locator('.dock')).to_be_visible(); await expect(N.locator('h1')).to_have_text('أهلًا يا سارة'); check('a forgotten password is replaced with a link', True)
        await go(N, 'account'); await press(N, 'خروج'); await expect(N.locator('h1')).to_contain_text('أهلًا وسهلًا'); await fill(N, 'رقم الموبايل', '01099990000'); await fill(N, 'الباسورد', 'sara-pass-1'); await press(N, 'دخول'); await expect(N.locator('.err')).to_contain_text('الرقم أو الباسورد غلط'); check('the old password is dead, and the form says so', True)
        await fill(N, 'الباسورد', 'sara-pass-2'); await press(N, 'دخول'); await expect(N.locator('h1')).to_have_text('أهلًا يا سارة'); await go(N, 'account'); await fill(N, 'الباسورد الحالي', 'wrong-one-1'); await fill(N, 'الباسورد الجديد', 'sara-pass-3'); await press(N, 'غيّر الباسورد'); await expect(N.locator('.err')).to_contain_text('غلط')
        await fill(N, 'الباسورد الحالي', 'sara-pass-2'); await press(N, 'غيّر الباسورد'); await toast(N, 'الباسورد اتغير'); check('she changes it herself, if she knows the current one', one("select pass from auth.users where email like '201099990000%'") == 'sara-pass-3'); await N.context.close()
        await go(A, 'library'); await A.locator('a.item', has_text='تحضير محادثات').click(); await press(A, 'اخفيه'); await toast(A, 'اتخفى'); await go(S, 'library'); await S.reload(); await expect(S.locator('h1')).to_have_text('Taal Compleet A1'); check('a hidden file is gone for the student', 'تحضير محادثات' not in await S.locator('main').inner_text())
        await press(A, 'عدّل'); d = sheet(A); await d.get_by_label('استبدل الملف بنسخة جديدة').set_input_files({'name': 'v2.html', 'mimeType': 'text/html', 'buffer': '<!doctype html><title>2</title><h1>نسخة تانية</h1>'.encode()}); await press(d, 'احفظ'); await toast(A, 'اتحفظ'); await press(A, 'اظهره'); await toast(A, 'ظهر')
        check('a new version takes the place of the old one', one('select count(*)::int from storage.objects') == 9 and one(f"select name from public.files where id='{lesson}'") == 'v2.html'); await S.reload(); await go(S, 'open/' + lesson); await expect(S.frame_locator('.viewer iframe').locator('h1')).to_have_text('نسخة تانية'); check('and her saved work is still there', await S.frames[-1].evaluate("localStorage.getItem('my-work')") == 'closed offline')
        await press(A, 'امسح'); await sheet(A).get_by_role('button', name='امسح نهائي').click(); await toast(A, 'اتمسح'); check('a deleted file is gone from storage too', one('select count(*)::int from storage.objects') == 8 and one(f"select count(*)::int from public.study where file_id='{lesson}'") == 0)
        Z = await phone('stranger'); await Z.goto(BASE + '#new-instructor'); await fill(Z, 'الاسم بالكامل', 'حد غريب'); await fill(Z, 'رقم الموبايل', '01088887777'); await fill(Z, 'اختار باسورد', 'stranger-1'); await fill(Z, 'بتدرّس إيه', 'هولندي'); await press(Z, 'اعمل الحساب'); await expect(Z.locator('h1')).to_have_text('طلبك وصل')
        await A.reload(); await go(A, 'accounts'); await press(A, 'ارفض'); await sheet(A).get_by_role('button', name='ارفض').click(); await toast(A, 'اترفض'); check('somebody who is refused leaves nothing behind', one("select count(*)::int from auth.users where email like '201088887777%'") == 0 and one('select count(*)::int from public.requests') == 0); await Z.context.close()
        await go(A, 'students'); await A.locator('a.item', has_text='نورهان علي').click(); await press(A, 'امسح الطالب'); await sheet(A).get_by_role('button', name='امسح نهائي').click(); await toast(A, 'اتمسح'); check('a student can be removed for good', one("select count(*)::int from public.people where name='نورهان علي'") == 0)
        await go(A, 'groups'); await A.locator('.wall a', has_text='هولندي مسائي').click(); await expect(A.locator('main')).to_contain_text('الكورسات المفتوحة'); await press(A, 'عدّل'); d = sheet(A); await press(d, 'Taal Compleet A1'); await press(d, 'احفظ'); await toast(A, 'اتحفظت'); await S.reload(); await expect(S.locator('main')).to_contain_text('لسه مفيش كورسات'); check('a course is closed for a group from the group itself', one('select count(*)::int from public.course_groups') == 0)
        back = A.url.split('#')[1]; await go(A, 'course/' + c['id']); await expect(A.locator('.notice')).to_contain_text('مفيش طالب شايفه'); await press(A, 'اختار مين يفتحه'); await expect(sheet(A).get_by_label('اسم الكورس', exact=True)).to_have_value('Taal Compleet A1'); await close(A); check('and the course page says that nobody sees it, with the way to open it', True); await go(A, back); await expect(A.locator('h1')).to_have_text('هولندي مسائي')
        await press(A, 'عدّل'); d = sheet(A); await press(d, 'Taal Compleet A1'); await press(d, 'احفظ'); await toast(A, 'اتحفظت'); await S.reload(); await expect(S.locator('h1')).to_have_text('Taal Compleet A1'); check('and opened again, with what she had done', 'خلصت 1 من 8' in await S.locator('.hero').inner_text())
        await go(A, 'course/' + c['id']); await press(A, 'خيارات الكورس'); await press(sheet(A), 'اخفيه عن الكل'); await toast(A, 'الكورس اتخفى'); await S.reload(); await expect(S.locator('main')).to_contain_text('لسه مفيش كورسات'); check('a hidden course is gone for her', True); await press(A, 'خيارات الكورس'); await press(sheet(A), 'اظهره'); await toast(A, 'الكورس ظهر')
        await press(A, 'خيارات الكورس'); await press(sheet(A), 'امسح الكورس'); await expect(sheet(A)).to_contain_text('9 ملفات'); await sheet(A).get_by_role('button', name='امسح نهائي').click(); await toast(A, 'الكورس اتمسح'); check('removing a course takes its files along', one('select count(*)::int from public.files') == 0 and one('select count(*)::int from storage.objects') == 0); sql("delete from public.courses")

        print('\nSafe copies and settings')
        await go(A, 'settings')
        async with A.expect_download() as dl: await press(A, 'الطلبة والانستراكتورز (Excel)')
        csv = Path(await (await dl.value).path()).read_bytes().decode('utf-8'); check('the list downloads and opens in Excel', csv.startswith('\ufeff') and 'سارة عادل' in csv and '01099990000' in csv and '"800"' in csv, csv[:200])
        async with A.expect_download() as dl: await press(A, 'كل البيانات')
        j = json.loads(Path(await (await dl.value).path()).read_text()); check('so does everything else', len(j['people']) == one('select count(*)::int from public.people') and len(j['ledger']) == 5)
        await go(A, 'accounts'); await press(A, 'انسخ رسالته'); check('the sign-up message is copied with the link', '#new' in await A.evaluate('navigator.clipboard.readText()')); await go(A, 'settings')
        await press(A, 'ضيف حد للإدارة'); d = sheet(A); await fill(d, 'الاسم بالكامل', 'شريك الإدارة'); await fill(d, 'رقم الموبايل', '01066660000'); await press(d, 'ضيفه'); await expect(sheet(A).locator('.letter')).to_be_visible(); url = go_code(await letter(A)); await close(A); M = await phone('partner'); await M.goto(url); await M.get_by_label('اختار باسورد', exact=True).fill('partner-1'); await press(M, 'احفظ وادخل'); await M.locator('.dock').get_by_role('link', name=re.compile('المزيد')).click(); await expect(M.locator('main')).to_contain_text('الفلوس'); check('a second person can run the office', True); await M.context.close()

        print('\nWhen the internet is gone')
        http('_test/offline?on=1'); await A.reload(); await expect(A.locator('main')).to_contain_text('مفيش اتصال', timeout=45000); http('_test/offline?on=0'); await press(A, 'جرّب تاني'); await expect(A.locator('.dock')).to_be_visible(); check('the page says so and recovers', True)

        print('\nEvery page on a small phone')
        wide = []
        for role, pages in {'admin': ['', 'calendar', 'door', 'door-tulp', 'students', 'instructors', 'groups', 'library', 'accounts', 'money', 'settings', 'import', 'gaps', 'more'], 'instructor': ['', 'calendar', 'groups', 'library', 'account'], 'student': ['', 'library', 'progress', 'account']}.items():
            g = await phone('demo ' + role, 320, 640); await g.goto(f'{BASE}?demo={role}'); await g.wait_for_selector('.dock')
            await go(g, 'library'); await g.locator('a.course').first.click(); await g.wait_for_timeout(200); pages = pages + [g.url.split('#')[1]]
            for r in pages:
                await go(g, r); await g.wait_for_timeout(120)
                if await g.evaluate('document.documentElement.scrollWidth > innerWidth'): wide.append(f'{role}/{r}')
            await g.context.close()
        check('nothing sticks out at 320 pixels', not wide, wide)
        check('no page threw an error', not errors, errors)
        await browser.close()
    print(f'\n{passed} of {passed + len(failed)} checks passed' + ''.join('\n  FAILED ' + f for f in failed))
    sys.exit(bool(failed))
asyncio.run(main())
