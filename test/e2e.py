#!/usr/bin/env python3
"""The whole platform in a real browser, against test/server.mjs (real Postgres engine, real schema, real accounts code).
     node test/server.mjs 8124 &   then   python3 test/e2e.py [--shots DIR]"""
import asyncio, hashlib, io, json, re, sys, tempfile, urllib.parse, urllib.request, zipfile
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

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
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
        await expect(A.locator('main')).to_contain_text('المنصة جاهزة وفاضية')
        check('the link gives the office its account and an empty platform', 'go-' not in A.url)
        await shot(A, '01-welcome')
        B = await phone('second use'); await B.goto(BASE + '#go-' + code)
        await expect(B.locator('h1')).to_contain_text('اللينك مش شغال'); check('the same link does not work twice', True); await B.context.close()

        print('\nInstructors and groups')
        await go(A, 'instructors'); await press(A, 'ضيف انستراكتور'); d = sheet(A)
        await fill(d, 'الاسم بالكامل', 'ريهام   سعيد'); await fill(d, 'رقم الموبايل', '010 1111 2222'); await fill(d, 'بيدرّس إيه', 'هولندي A1-B1'); await fill(d, 'سعر الساعة بالجنيه', '200')
        await press(d, 'احفظ'); await expect(A.locator('h1')).to_have_text('ريهام سعيد')
        check('an instructor is saved with a clean number', one("select phone from public.people where kind='instructor'") == '201011112222')
        await press(A, 'ابعت لينك الدخول'); url = await sheet(A).locator('.url').inner_text(); wa = await sheet(A).get_by_role('link', name='ابعته على واتساب').get_attribute('href')
        check('the WhatsApp message goes to her number with her link', wa.startswith('https://wa.me/201011112222?text=') and urllib.parse.quote(url, safe='') in wa)
        await shot(A, '02-link'); await A.keyboard.press('Escape')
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
        await A.locator('input[type=file]').set_input_files({'name': 'طلبة.xlsx', 'mimeType': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'buffer': book})
        await expect(A.locator('main')).to_contain_text('هيتضاف 2 طالبين' if False else 'هيتضاف طالبين'); await expect(A.locator('main')).to_contain_text('موجودين عندك قبل كده: 1')
        await press(A, 'ضيفهم'); await expect(A.locator('h1')).to_have_text('الطلبة')
        check('an Excel file works, with numbers Excel cut the zero from', one("select phone from public.people where name='كريم فتحي'") == '201055556666' and one("select note from public.people where name='كريم فتحي'") == 'بيدفع كاش')
        check('a missing group is made, and somebody known is added to it, not doubled', one("select count(*)::int from public.members m join public.groups g on g.id=m.group_id where g.name='ألماني جديد'") == 2 and one("select count(*)::int from public.people where name='سارة عادل'") == 1)
        await go(A, 'import'); await A.locator('input[type=file]').set_input_files({'name': 'a.csv', 'mimeType': 'text/csv', 'buffer': 'الاسم;تليفون\r\n"حسن; الكبير";01077778888\r\n'.encode('windows-1256')})
        await expect(A.locator('main')).to_contain_text('حسن; الكبير'); check('a CSV saved by an Arabic Excel is readable', True)
        await go(A, 'students'); await press(A, 'ضيف طالب'); d = sheet(A); await fill(d, 'الاسم بالكامل', 'حد تاني'); await fill(d, 'رقم الموبايل', '01022223333'); await press(d, 'احفظ')
        await toast(A, 'متسجل باسم سارة عادل'); check('the same number cannot be used twice', True); await A.keyboard.press('Escape')
        await A.get_by_label('دوّر').fill('0102222'); check('students can be found by number', await A.locator('.list .person').count() == 1); await A.get_by_label('دوّر').fill('')

        print('\nFiles')
        await go(A, 'files')
        await A.locator('input[type=file]').set_input_files([str(LESSON)]); d = sheet(A)
        check('the title comes out of the page itself', 'تحضير' in await d.get_by_label('الاسم اللي هيظهر للطلبة').input_value())
        await fill(d, 'الاسم اللي هيظهر للطلبة', 'تحضير محادثات'); await fill(d, 'الفولدر', 'محادثة'); await press(d, 'هولندي مسائي')
        check('choosing a group switches "everyone" off', await d.get_by_role('button', name='كل الطلبة').get_attribute('aria-pressed') == 'false')
        await shot(A, '04-upload'); await press(d, 'ارفع'); await toast(A, 'الملف اترفع')
        await A.locator('input[type=file]').set_input_files([{'name': 'كتاب A1.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 test'}, {'name': 'plan.docx', 'mimeType': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'buffer': b'PK test'}]); d = sheet(A)
        await press(d, 'الانستراكتورز بس'); await press(d, 'ارفع'); await toast(A, 'اترفع ملفين')
        await press(A, 'ضيف لينك'); d = sheet(A); await fill(d, 'اللينك', 'https://www.youtube.com/watch?v=1'); await fill(d, 'الاسم', 'فيديو النطق'); await press(d, 'ضيفه'); await toast(A, 'اتضاف')
        check('four files are there, three of them in storage', one('select count(*)::int from public.files') == 4 and one('select count(*)::int from storage.objects') == 3)
        check('what is stored has no Arabic in its address', all(re.fullmatch(r'[0-9a-f-]{36}\.\w+', r['path']) for r in sql('select path from public.files where path is not null')))
        big = Path(tempfile.mkdtemp()) / 'big.mp4'; big.write_bytes(b'0' * 52428801); await A.locator('input[type=file]').set_input_files(str(big)); await toast(A, 'أكبر من 50 ميجا'); check('a file over 50 MB is refused with what to do instead', True)
        await A.locator('a.item', has_text='كتاب A1').click(); await press(A, 'عدّل'); d = sheet(A); await press(d, 'كل الطلبة'); await press(d, 'احفظ'); await toast(A, 'اتحفظ')
        check('who sees a file can be changed', one("select audience from public.files where title='كتاب A1'") == 'all')

        print('\nA student signs up')
        S = await phone('student'); await S.goto(BASE); await S.get_by_role('link', name='اعمل حساب').click()
        await fill(S, 'اسمك بالكامل', 'سارة عادل محمد'); await fill(S, 'رقم الموبايل', '010 2222 3333'); await fill(S, 'اختار باسورد', 'sara-pass-1'); await S.get_by_label('مستواك').select_option('A1')
        await shot(S, '05-signup'); await press(S, 'اعمل الحساب'); await expect(S.locator('h1')).to_have_text('طلبك وصل'); check('she waits for the office', True)
        await A.reload(); await A.get_by_role('link', name='الرئيسية').first.click(); await expect(A.locator('.count')).to_have_text('1'); await A.get_by_role('link', name=re.compile('مستنيين موافقتك')).click()
        await expect(A.locator('main')).to_contain_text('وهيتربط ببياناته'); await shot(A, '06-request'); await press(A, 'اقبل'); await expect(sheet(A)).to_contain_text('اتفتح'); await A.keyboard.press('Escape')
        check('she is tied to the record that was already there', one("select count(*)::int from public.people where phone='201022223333' and user_id is not null") == 1)
        await press(S, 'شوف لو وافقوا'); await expect(S.locator('h1')).to_have_text('أهلًا يا سارة')
        t = await S.locator('main').inner_text(); check('she sees her next lesson, her instructor and the Zoom link', 'النهارده 11 م' in t and 'ريهام سعيد' in t and await S.get_by_role('link', name='ادخل الحصة').first.get_attribute('href') == 'https://zoom.us/j/123', t[:200])
        await go(S, 'files'); t = await S.locator('main').inner_text(); check('she sees the files meant for her, and not the one for instructors', 'تحضير محادثات' in t and 'كتاب A1' in t and 'فيديو النطق' in t and 'plan' not in t, t); await shot(S, '07-files')

        print('\nShe studies')
        await S.get_by_role('button', name=re.compile('تحضير محادثات')).click(); await expect(S.locator('.saved')).to_have_text('محفوظ'); fr = S.frame_locator('.viewer iframe')
        await expect(fr.locator('h1').first).to_be_visible(); f = S.frames[-1]; await shot(S, '08-lesson')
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
        await S.frames[-1].evaluate("MM.report({pct:.4})"); await S.locator('.viewer').get_by_role('button', name='رجوع').click(); await expect(S.locator('h1')).to_have_text('الملفات'); await expect(S.locator('main')).to_contain_text('خلصت 40%'); check('the list shows how far she is', True)
        async with S.context.expect_event('request', lambda r: '/object/sign/files/' in r.url and 'token=' in r.url) as hit: await S.get_by_role('button', name=re.compile('كتاب A1')).click()
        r = await (await hit.value).response(); check('a PDF opens in its own tab through a link that only works for a while', r.status == 200 and len(S.context.pages) == 2, (r.status, len(S.context.pages))); [await x.close() for x in S.context.pages[1:]]
        staff = one("select id from public.files where title='plan'"); await go(S, 'open/' + staff); await S.wait_for_timeout(400); check('a file that is not hers does not open', await S.locator('.viewer').count() == 0)

        print('\nThe instructor')
        await I.reload(); await expect(I.locator('main')).to_contain_text('حصة واحدة النهارده'); await shot(I, '09-instructor'); await I.get_by_role('link', name='سجّل الحضور').click()
        await press(I, 'احفظ الحضور'); await toast(I, 'فاضل 3 طلبة من غير علامة'); check('attendance is not saved half filled', one('select count(*)::int from public.sessions') == 0)
        await press(I, 'الكل حضر'); await I.get_by_role('radiogroup', name='أحمد سامي').get_by_role('radio', name='غاب').click(); await fill(I, 'اتشرح إيه', 'Thema 1: Hallo'); await shot(I, '10-attendance'); await press(I, 'احفظ الحضور'); await toast(I, 'الحضور اتحفظ')
        s = sql('select minutes,topic,att,rate::float from public.sessions')[0]; check('attendance is saved with the length and her rate', s['minutes'] == 90 and s['rate'] == 200 and sorted(s['att'].values()) == ['a', 'p', 'p'] and s['topic'] == 'Thema 1: Hallo', s)
        t = await I.locator('main').inner_text(); check('she sees who came and who studied', 'الحضور 1 من 1' in t and 'أحسن كويز 9 من 10' in t, t[:400]); await shot(I, '11-group')
        await go(I, 'files'); t = await I.locator('main').inner_text(); check('she sees the files for instructors', 'plan' in t and 'كتاب A1' in t)
        await go(I, ''); seen = json.dumps(await I.evaluate("(async()=>{const k=Object.keys(localStorage).find(k=>k==='gn:auth');const t=JSON.parse(localStorage.getItem(k)).access_token;const C=window.GN_CONFIG;const r=await fetch(C.url+'/rest/v1/rpc/home',{method:'POST',headers:{apikey:C.key,authorization:'Bearer '+t,'content-type':'application/json'},body:'{}'});return r.json()})()"), ensure_ascii=False)
        check('no phone number, note or money reaches her phone at all', not re.search(r'2010[2-9]\d{7}|بيدفع كاش|"rate"|"phone"', seen)); await go(I, 'money'); await expect(I.locator('h1')).to_have_text('مش موجود'); check('there is no money page for her', True)

        print('\nMoney')
        await A.reload(); await go(A, 'money'); await expect(A.locator('main')).to_contain_text('مستحق 300 جنيه'); check('an hour and a half at 200 makes 300', True)
        await press(A, 'سجّل دفع'); d = sheet(A); check('the amount is filled in already', await d.get_by_label('المبلغ بالجنيه').input_value() == '300'); await press(d, 'احفظ'); await toast(A, 'اتسجل')
        await go(A, 'groups'); await A.locator('.wall a', has_text='هولندي مسائي').click(); await press(A, 'مبلغ مطلوب من كل المجموعة'); d = sheet(A); await fill(d, 'المبلغ على كل طالب', '1500'); await press(d, 'سجّله'); await toast(A, 'اتسجل')
        check('a fee is put on every student of the group', one("select count(*)::int from public.ledger where type='due' and amount=1500") == 3)
        await go(A, 'students'); await A.locator('a.item', has_text='سارة عادل').click(); await expect(A.locator('main')).to_contain_text('باقي 1,500 جنيه'); await press(A, 'سجّل دفعة'); d = sheet(A); await fill(d, 'المبلغ بالجنيه', '700'); await press(d, 'احفظ'); await expect(A.locator('main')).to_contain_text('باقي 800 جنيه'); check('part of it is paid, the rest stays', True)
        t = await A.locator('main').inner_text(); check('the office sees her attendance and her study on the same page', 'الحضور 1 من 1' in t and '9 من 10' in t and 'النفي' in t, t); 
        if SHOTS: await A.screenshot(path=str(SHOTS / 'e-12-student.png'), full_page=True)
        await go(A, 'money'); check('the month adds up', 'اتحصّل من الطلبة' in (t := await A.locator('main').inner_text()) and '700 جنيه' in t and '400 جنيه' in t, t[:300])

        print('\nChanging and closing')
        await go(A, 'students'); await A.locator('a.item', has_text='سارة عادل').click(); await press(A, 'عدّل'); d = sheet(A); await fill(d, 'رقم الموبايل', '01099990000'); await press(d, 'احفظ'); await toast(A, 'اتحفظ')
        check('her login follows her new number', one("select count(*)::int from auth.users where email='201099990000@gnplus.invalid'") == 1)
        await press(A, 'وقّف الحساب'); await sheet(A).get_by_role('button', name='وقّف').click(); await toast(A, 'الحساب اتوقف'); await S.reload(); await expect(S.locator('h1')).to_have_text('حسابك واقف دلوقتي'); check('a stopped student gets in nowhere', True)
        await press(A, 'رجّع الحساب'); await toast(A, 'الحساب رجع'); await S.reload(); await expect(S.locator('h1')).to_have_text('الملفات'); check('and is back with one tap', True)
        await press(A, 'لينك لباسورد جديد'); url = await sheet(A).locator('.url').inner_text(); await A.keyboard.press('Escape'); N = await phone('new password'); await N.goto(url); await fill(N, 'الباسورد الجديد', 'sara-pass-2'); await press(N, 'احفظ وادخل'); await expect(N.locator('h1')).to_have_text('أهلًا يا سارة'); check('a forgotten password is replaced with a link', True)
        await press(N, 'خروج'); await expect(N.locator('h1')).to_have_text('ادخل على المنصة'); await fill(N, 'رقم الموبايل', '01099990000'); await fill(N, 'الباسورد', 'sara-pass-1'); await press(N, 'دخول'); await toast(N, 'الرقم أو الباسورد غلط'); check('the old password is dead', True)
        await fill(N, 'الباسورد', 'sara-pass-2'); await press(N, 'دخول'); await expect(N.locator('h1')).to_have_text('أهلًا يا سارة'); await go(N, 'account'); await fill(N, 'الباسورد الحالي', 'wrong-one-1'); await fill(N, 'الباسورد الجديد', 'sara-pass-3'); await press(N, 'غيّر الباسورد'); await toast(N, 'غلط')
        await fill(N, 'الباسورد الحالي', 'sara-pass-2'); await press(N, 'غيّر الباسورد'); await toast(N, 'الباسورد اتغير'); check('she changes it herself, if she knows the current one', one("select pass from auth.users where email like '201099990000%'") == 'sara-pass-3'); await N.context.close()
        await go(A, 'files'); await A.locator('a.item', has_text='تحضير محادثات').click(); await press(A, 'اخفيه'); await toast(A, 'اتخفى'); await S.reload(); await expect(S.locator('h1')).to_have_text('الملفات'); check('a hidden file is gone for the student', 'تحضير محادثات' not in await S.locator('main').inner_text())
        await press(A, 'عدّل'); d = sheet(A); await d.get_by_label('استبدل الملف بنسخة جديدة').set_input_files({'name': 'v2.html', 'mimeType': 'text/html', 'buffer': '<!doctype html><title>2</title><h1>نسخة تانية</h1>'.encode()}); await press(d, 'احفظ'); await toast(A, 'اتحفظ'); await press(A, 'اظهره'); await toast(A, 'ظهر')
        check('a new version takes the place of the old one', one('select count(*)::int from storage.objects') == 3 and one(f"select name from public.files where id='{lesson}'") == 'v2.html'); await S.reload(); await go(S, 'open/' + lesson); await expect(S.frame_locator('.viewer iframe').locator('h1')).to_have_text('نسخة تانية'); check('and her saved work is still there', await S.frames[-1].evaluate("localStorage.getItem('my-work')") == 'closed offline')
        await press(A, 'امسح'); await sheet(A).get_by_role('button', name='امسح نهائي').click(); await toast(A, 'اتمسح'); check('a deleted file is gone from storage too', one('select count(*)::int from storage.objects') == 2 and one(f"select count(*)::int from public.study where file_id='{lesson}'") == 0)
        Z = await phone('stranger'); await Z.goto(BASE + '#new-instructor'); await fill(Z, 'اسمك بالكامل', 'حد غريب'); await fill(Z, 'رقم الموبايل', '01088887777'); await fill(Z, 'اختار باسورد', 'stranger-1'); await fill(Z, 'بتدرّس إيه', 'هولندي'); await press(Z, 'اعمل الحساب'); await expect(Z.locator('h1')).to_have_text('طلبك وصل')
        await A.reload(); await go(A, 'requests'); await press(A, 'ارفض'); await sheet(A).get_by_role('button', name='ارفض').click(); await toast(A, 'اترفض'); check('somebody who is refused leaves nothing behind', one("select count(*)::int from auth.users where email like '201088887777%'") == 0 and one('select count(*)::int from public.requests') == 0); await Z.context.close()
        await go(A, 'students'); await A.locator('a.item', has_text='نورهان علي').click(); await press(A, 'امسح الطالب'); await sheet(A).get_by_role('button', name='امسح نهائي').click(); await toast(A, 'اتمسح'); check('a student can be removed for good', one("select count(*)::int from public.people where name='نورهان علي'") == 0)

        print('\nSafe copies and settings')
        await go(A, 'settings')
        async with A.expect_download() as dl: await press(A, 'الطلبة والانستراكتورز (Excel)')
        csv = Path(await (await dl.value).path()).read_bytes().decode('utf-8'); check('the list downloads and opens in Excel', csv.startswith('\ufeff') and 'سارة عادل' in csv and '01099990000' in csv and '"800"' in csv, csv[:200])
        async with A.expect_download() as dl: await press(A, 'كل البيانات')
        j = json.loads(Path(await (await dl.value).path()).read_text()); check('so does everything else', len(j['people']) == one('select count(*)::int from public.people') and len(j['ledger']) == 5)
        await press(A, 'انسخ رسالة الطلبة'); check('the sign-up message is copied with the link', '#new' in await A.evaluate('navigator.clipboard.readText()'))
        await press(A, 'ضيف حد للإدارة'); d = sheet(A); await fill(d, 'الاسم بالكامل', 'شريك الإدارة'); await fill(d, 'رقم الموبايل', '01066660000'); await press(d, 'ضيفه'); url = await sheet(A).locator('.url').inner_text(); await A.keyboard.press('Escape'); M = await phone('partner'); await M.goto(url); await M.get_by_label('اختار باسورد', exact=True).fill('partner-1'); await press(M, 'احفظ وادخل'); await expect(M.locator('.tabs')).to_contain_text('الفلوس'); check('a second person can run the office', True); await M.context.close()

        print('\nWhen the internet is gone')
        http('_test/offline?on=1'); await A.reload(); await expect(A.locator('main')).to_contain_text('مفيش اتصال', timeout=45000); http('_test/offline?on=0'); await press(A, 'جرّب تاني'); await expect(A.locator('.tabs')).to_be_visible(); check('the page says so and recovers', True)

        print('\nEvery page on a small phone')
        wide = []
        for role, pages in {'admin': ['', 'students', 'instructors', 'groups', 'files', 'money', 'settings', 'import', 'requests', 'gaps'], 'instructor': ['', 'groups', 'files', 'account'], 'student': ['', 'files', 'attendance', 'account']}.items():
            g = await phone('demo ' + role, 320, 640); await g.goto(f'{BASE}?demo={role}'); await g.wait_for_selector('.tabs')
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
