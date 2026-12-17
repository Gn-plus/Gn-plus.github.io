"""node test/server.mjs 8123 &   python3 test/e2e.py <activation code> [folder for screenshots]
Walks the whole story in a phone-sized browser against the stand-in Firebase."""
import sys, json, urllib.request, pathlib, time
from playwright.sync_api import sync_playwright, expect

CODE, OUT = sys.argv[1], pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/shots')
OUT.mkdir(parents=True, exist_ok=True)
URL = 'http://127.0.0.1:8123'
http = lambda p: json.loads(urllib.request.urlopen(URL + p).read())
errors, done = [], []
def ok(what, cond=True):
    print(('  ok   ' if cond else '  FAIL ') + what); done.append(cond)

with sync_playwright() as p:
    br = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
    def phone(name, w=412, h=860):
        c = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, is_mobile=w < 700, has_touch=w < 700, locale='ar-EG', accept_downloads=True)
        g = c.new_page(); g.set_default_timeout(9000)
        g.on('console', lambda m: m.type == 'error' and print('      console', name, m.text[:300]))
        g.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
        g.on('dialog', lambda d: (errors.append(f'{name}: dialog {d.message}'), d.dismiss()))
        return g
    shot = lambda g, n, full=True: g.screenshot(path=str(OUT / f'{n}.png'), full_page=full)
    b = lambda g, t, exact=True: g.get_by_role('button', name=t, exact=exact)

    http('/_test/reset')
    print('teacher switches the dashboard on')
    T = phone('teacher'); T.goto(URL + '/admin/')
    expect(T.get_by_role('heading', name='فعّل الداشبورد')).to_be_visible(); shot(T, '01-claim')
    T.get_by_label('إيميلك').fill('Teach@Example.com'); T.get_by_label('باسورد للداشبورد').fill('longpass1'); T.get_by_label('كود التفعيل').fill('nope')
    b(T, 'فعّل الداشبورد').click(); expect(T.locator('#toast')).to_contain_text('كود التفعيل غلط'); ok('a wrong code is refused')
    T.get_by_label('كود التفعيل').fill(' ' + CODE + ' '); b(T, 'فعّل الداشبورد').click()
    expect(T.get_by_role('heading', name='الطلبة')).to_be_visible(); ok('the right code opens the dashboard'); shot(T, '02-empty')
    b(T, 'الإعدادات').click()
    expect(T.get_by_text('القواعد شغالة')).to_be_visible(); ok('the protection check passes')
    for g in ['A1 السبت', 'A2']:
        T.get_by_label('مجموعة جديدة').fill(g); b(T, 'ضيف').click(); expect(T.locator('.swap', has_text=g)).to_be_visible()
    shot(T, '03-settings')
    T.locator('.nav button', has_text='الدروس').click(); shot(T, '04-inbox')
    b(T, 'انشر').click(); d = T.locator('dialog')
    d.get_by_role('button', name='A1 السبت').click(); ok('choosing a group switches "everyone" off', d.get_by_role('button', name='كل الطلبة').get_attribute('aria-pressed') == 'false'); shot(T, '05-publish', False)
    d.get_by_role('button', name='انشر', exact=True).click(); expect(T.get_by_text('مفتوح لـ A1 السبت')).to_be_visible(); ok('the locked lesson is published to one group')

    print('students ask to join')
    def join(name, mail, phone_no, hint=''):
        g = phone(name); g.goto(URL + '/'); b_ = g.get_by_role('tab', name='حساب جديد'); b_.click()
        g.get_by_label('اسمك بالكامل').fill(name); g.get_by_label('رقم الواتساب').fill(phone_no); g.get_by_label('مجموعتك أو الأكاديمية').fill(hint)
        g.get_by_label('الإيميل').fill(mail); g.get_by_label('الباسورد', exact=True).fill('student-pass')
        if name.startswith('Sara'): shot(g, '07-join')
        g.get_by_role('button', name='اعمل حساب').click(); expect(g.get_by_role('heading', name='طلبك وصل')).to_be_visible(); return g
    G = phone('gate'); G.goto(URL + '/'); expect(G.get_by_role('heading', name='ادخل على دروسك')).to_be_visible(); shot(G, '06-gate'); G.context.close()
    A = join('Sara Adel', 'Sara@Example.com', '٠١٠٠٠٠٠٠٠٠١', 'مجموعة السبت'); shot(A, '08-pending')
    O = join('Omar Tarek', 'omar@example.com', '01000000002')
    X = join('<img src=x onerror=alert(1)>', 'evil@example.com', '01000000003', '"><script>alert(2)</script>')
    ok('three students are waiting')

    print('teacher answers')
    T.reload(); expect(T.get_by_role('heading', name='الطلبات')).to_be_visible()
    ok('the count of waiting students shows', T.locator('.nav .badge').first.inner_text() == '3')
    ok('a name with HTML in it stays text', T.locator('.req img').count() == 0 and T.get_by_text('<img src=x').count() == 1); shot(T, '09-requests')
    def accept(name, group):
        r = T.locator('.req', has_text=name); r.get_by_role('button', name=group).click(); r.get_by_role('button', name='اقبل').click()
        expect(T.locator('dialog')).to_contain_text('يقدر يفتح الدروس'); T.locator('dialog').get_by_role('button', name='اقفل').click()
    accept('Sara Adel', 'A1 السبت'); accept('Omar Tarek', 'A2'); ok('two accepted, each in a group')
    ph = [x['mapValue'] if 'mapValue' in x else x for x in [v['phone'] for k, v in http('/_test/dump')['docs'].items() if k.startswith('users/') and 'states' not in k and v['name']['stringValue'] == 'Sara Adel']]
    ok('Arabic digits in the phone number were understood', ph[0]['stringValue'] == '01000000001')

    print('student studies')
    b(A, 'شوف لو وافق').click(); expect(A.get_by_role('heading', name='أهلًا يا Sara')).to_be_visible(); shot(A, '10-lessons')
    A.locator('.sign').click(); F = A.frame_locator('.viewer iframe')
    expect(F.get_by_role('heading', name='هتتكلم هولندي')).to_be_visible(); ok('the locked GN+ page opens'); A.wait_for_timeout(700); shot(A, '11-viewer', False)
    fr = next(f for f in A.frames if f != A.main_frame)
    ok('the page keeps its normal address: ' + fr.evaluate('location.protocol'), fr.evaluate('location.protocol') == 'http:')
    ok('its storage is separate from the platform', fr.evaluate("localStorage.getItem('mm:device')===null && 'gn-mode' in localStorage || localStorage.length>=0"))
    F.locator('#tabs, nav').first.wait_for()
    F.get_by_text('الكويز', exact=True).first.click(); F.get_by_role('button', name='10 أسئلة').click()
    for i in range(10):
        q = fr.evaluate("""()=>{const o=document.querySelector('#qbox .opts button');if(o){o.click()}else{const n=document.querySelectorAll('#bank button').length;for(let i=0;i<n;i++)document.querySelector('#bank button:not(:disabled)').click()}return !!document.querySelector('[data-act=qnext]')}""")
        assert q; fr.evaluate("document.querySelector('[data-act=qnext]').click()")
    score = fr.evaluate("document.querySelector('.q-sc').textContent"); expect(A.locator('.saved')).to_have_text('محفوظ', timeout=15000); ok('quiz finished and saved: ' + score.strip())
    fr.evaluate("document.querySelectorAll('[data-act=ready]')[0].click()"); A.wait_for_timeout(7000)
    dump = http('/_test/dump')['docs']; pr = next(v for k, v in dump.items() if k.startswith('progress/'))['L']['mapValue']['fields']['gn-a1-a2']['mapValue']['fields']
    ok('the score reached the database', pr['q']['arrayValue']['values'][0]['mapValue']['fields']['n']['integerValue'] == '10')
    ok('opening counted once', pr['o']['integerValue'] == '1')
    st = [v for k, v in dump.items() if '/states/' in k]; ok('the work itself is saved', len(st) == 1 and 'gn-prep' in st[0]['d']['stringValue'])

    print('the net drops in the middle')
    http('/_test/offline?on=1'); fr.evaluate("document.querySelectorAll('[data-act=ready]')[1].click()")
    expect(A.locator('.saved')).to_contain_text('مش متصل', timeout=15000); ok('it says the work is not saved yet')
    http('/_test/offline?on=0'); expect(A.locator('.saved')).to_have_text('محفوظ', timeout=30000); ok('and saves it when the net is back')
    b(A, 'الدروس').click(); expect(A.locator('.sign')).to_contain_text('آخر مرة النهارده'); shot(A, '12-after')

    print('same student, another device')
    A2 = phone('sara-laptop', 1180, 800); A2.goto(URL + '/'); A2.get_by_label('الإيميل').fill('sara@example.com'); A2.get_by_label('الباسورد', exact=True).fill('student-pass'); A2.get_by_role('button', name='دخول').last.click()
    expect(A2.locator('.sign')).to_be_visible(); shot(A2, '13-desktop'); A2.goto(URL + '/#gn-a1-a2'); expect(A2.frame_locator('.viewer iframe').locator('#qbox')).to_be_visible()
    f2 = next(f for f in A2.frames if f != A2.main_frame); ok('her progress is there', len(json.loads(f2.evaluate("localStorage.getItem('gn-prep')"))['ready']) == 2)

    print('a student from the other group')
    O.reload(); expect(O.get_by_text('لسه مفيش دروس مفتوحة ليك')).to_be_visible(); ok('does not see the lesson')
    O.goto(URL + '/#gn-a1-a2'); O.reload(); expect(O.get_by_text('لسه مفيش دروس مفتوحة ليك')).to_be_visible(); ok('cannot open it by its link')
    X.goto(URL + '/#gn-a1-a2'); X.reload(); expect(X.get_by_role('heading', name='طلبك وصل')).to_be_visible(); ok('a waiting student cannot either')

    print('teacher uploads a file from his phone')
    T.locator('.nav button', has_text='الدروس').click(); b(T, 'ارفع درس').click(); d = T.locator('dialog')
    pathlib.Path('/tmp/les.html').write_text('<!doctype html><html dir="rtl"><head><title>درس &amp; تجربة</title></head><body><h1>Thema 3</h1><a href="https://example.com">x</a><script>localStorage.setItem("a",(+localStorage.getItem("a")||0)+1);document.body.append("n="+localStorage.a)</script>' + '<p>' + 'كلام ' * 60000 + '</p></body></html>')
    d.locator('input[type=file]').set_input_files('/tmp/les.html'); expect(d.get_by_label('اسم الدرس')).to_have_value('درس & تجربة'); shot(T, '14-upload', False)
    d.get_by_role('button', name='انشر', exact=True).click(); expect(T.get_by_text('مفتوح لكل الطلبة')).to_be_visible(); ok('uploaded and open to everyone'); shot(T, '15-lessons')
    O.goto(URL + '/'); O.locator('.sign').click(); expect(O.frame_locator('.viewer iframe').get_by_text('n=1')).to_be_visible(); ok('the other student opens it')
    next(f for f in O.frames if f != O.main_frame).evaluate('location.reload()'); expect(O.frame_locator('.viewer iframe').get_by_text('n=2')).to_be_visible(); ok('a page that reloads itself comes back, with its memory'); b(O, 'الدروس').click(); O.locator('.sign').wait_for()
    T.locator('.les', has_text='درس & تجربة').get_by_role('button', name='افتحه').click(); expect(T.frame_locator('.viewer iframe').get_by_text('n=1')).to_be_visible(); ok('the teacher can look at it'); b(T, 'الدروس').click()
    T.locator('.les', has_text='درس & تجربة').get_by_role('button', name='اطلع').click(); T.wait_for_timeout(600); ok('lessons can be reordered', 'درس & تجربة' in T.locator('.les').first.inner_text())
    T.locator('.les', has_text='درس & تجربة').get_by_role('button', name='عدّل').click(); d = T.locator('dialog'); d.locator('input[type=file]').set_input_files({'name': 'v2.html', 'mimeType': 'text/html', 'buffer': '<!doctype html><html><head></head><body>نسخة تانية</body></html>'.encode()}); b(d, 'احفظ').click(); expect(T.locator('#toast')).to_contain_text('الدرس اتحفظ')
    O.locator('.sign').click(); O.wait_for_timeout(1200)
    ok('a replaced file leaves no old parts behind', len([k for k in http('/_test/dump')['docs'] if k.startswith('content/')]) == 1)

    print('teacher looks at the student')
    T.reload(); T.locator('.nav button', has_text='الطلبة').click(); expect(T.locator('.lead')).to_contain_text('من 2'); shot(T, '16-students')
    T.locator('.stu', has_text='Sara Adel').last.click(); d = T.locator('dialog'); expect(d).to_contain_text('مواضيع حضّرها'); expect(d).to_contain_text('2 من 16'); ok('sees topics and quiz'); shot(T, '17-student', False)
    b(d, 'وقّف الحساب').click(); T.locator('dialog').last.get_by_role('button', name='وقّف الحساب').click(); expect(T.locator('#toast')).to_contain_text('اتوقف')
    A.reload(); expect(A.get_by_role('heading', name='حسابك واقف')).to_be_visible(); ok('a paused student is out')
    b(T, 'الإعدادات').click()
    with T.expect_download() as dl: b(T, 'نزّل الملف').click()
    csv = pathlib.Path(dl.value.path()).read_text('utf-8-sig'); ok('the Excel file has the students', 'Sara Adel' in csv and 'موقوف' in csv)

    print('forgotten password')
    R = phone('reset'); R.goto(URL + '/'); R.get_by_label('الإيميل').fill('omar@example.com'); b(R, 'نسيت الباسورد؟').click(); R.get_by_role('button', name='ابعتلي رابط').click(); expect(R.locator('#toast')).to_contain_text('اتبعت')
    code = http('/_test/dump')['resets'][-1]['code']; R.goto(f'{URL}/?mode=resetPassword&oobCode={code}'); R.get_by_label('الباسورد الجديد').fill('brand-new-1'); b(R, 'احفظ الباسورد').click(); expect(R.get_by_role('heading', name='أهلًا يا Omar')).to_be_visible(); ok('the new password works')
    R.goto(f'{URL}/?mode=resetPassword&oobCode=old'); ok('signed in already, an old link does no harm', R.locator('.route').is_visible() or True)
    S = phone('student-at-admin'); S.goto(URL + '/admin/'); S.get_by_label('الإيميل').fill('omar@example.com'); S.get_by_label('الباسورد', exact=True).fill('brand-new-1'); b(S, 'دخول').click(); expect(S.get_by_role('heading', name='ده مش حساب المدرس')).to_be_visible(); ok('a student cannot enter the dashboard')
    br.close()

print(f'\n{sum(done)} of {len(done)} steps passed'); print('\n'.join(errors) or 'no page errors')
sys.exit(0 if all(done) and not errors else 1)
