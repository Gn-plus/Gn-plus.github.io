# GN+ platform

Academy platform for GN+ (Dutch and German courses, Egypt). Static site on GitHub Pages, data on Supabase.
It lives at https://gn-plus.github.io (repository `Gn-plus/Gn-plus.github.io`) since 18 Dec 2026. Before that it was https://mahmoudsparrow1.github.io: that repository only sends people on, with the rest of their link.
Owner: Mahmoud (not a developer; speaks Egyptian Arabic; works from his phone). Do the steps for him.

## How it fits together
- `index.html`, `assets/`, `config.js`: what visitors load. Built from `src/`; commit the result.
- `config.js`: Supabase URL and publishable key. Both are public by design. `null` = not connected, shows the demo.
- `db/schema.sql`: the whole database for a fresh project. `db/changes/`: the same, as steps for the live one. `db/accounts.js`: Edge Function `accounts`, deployed **without** JWT verification.
- `db/ring.js`: Edge Function `ring` (also without JWT verification), sends reminders to phones. `db/reminders.sql`: the clock behind it, only for the live project (pg_cron, pg_net, vault); not part of `schema.sql`. Its keys are made on the server and live in the vault: nobody has to type them.
- `src/main.js` start and routes · `gate.js` front door (sign in, sign up, links, waiting) · `tableau.js` its painted tiles, day and night · `shell.js` side menu, top and bottom bar, "more".
- `street.js` the painting on the first page (`painting()`: seven houses, lit by what was done) and the small rows on the cards (`houses()`). A page that returns `{ hero, body }` instead of a list gets the painting above it.
- `theme.js` + `early.js` day and night. `early.js` runs before the first paint and sets `data-theme` on `<html>`; the choice is in `gn:theme`, without one the device decides.
- `spreek.js` speaking ("اتكلم" on the page of words, `#words/speak`): five sentences of `words.txt`, call-centre calls and job interviews of `spreken.txt` (written by Claude, Dutch only; the phone says the other side, the student answers), heard by the browser's own speech recognition, every word green or red (`match()`); what went how stays on the phone (`gn:sp:<id>`), a round counts as study. No recognition (Firefox): the panel says so.
- `ical.js` the lessons of one's groups in the phone's own calendar (a reminder 30 minutes before): one `.ics` file made on the phone (weekly events, a moved lesson left out and added on its new day, Cairo with summer time), and a Google Calendar link per weekly lesson (Google on Android takes no file). What was given is remembered (`gn:cal:<id>`): when the weekly times change, the first page says so. Students and instructors; on the first page and on the page of the account.
- `shelf.js` one's own order of courses ("ثبّته فوق", "اخفيه من القايمة", the owner's wish of 30 Dec 2026): on this phone only (`gn:shelf:<id>`), for the office's library and for the courses of instructors and students. It decides nothing about who may open what; the office's tag "مخفي" (closed to students) is another thing.
- `stats.js` the office's page of numbers (`#stats`, "الإحصائيات", the owner's wish of 30 Dec 2026): use, study minutes, quiz scores, attendance, the way in (signed up to finished a lesson), recurring mistakes with who makes them, most-used and weakest lessons, groups side by side, and a CSV for Excel. Only from what the office already loads (study days 15 back, `spent` 30 and 90), so nothing new is asked of the base; a group chip narrows it all.
- Student codes (`people.code`, four digits, the owner's wish of 31 Dec 2026): given once by the database (`app.give_code()`, change `012`), never changed, shown by `codeTag()` in `shared.js` on the office's page of a student and on the student's own account (`my_code()`), searched in the list of students and in Ctrl K, first column of the statistics sheet. Until `012` is applied nothing shows. The office's page of a student also has `profileStats()` of `stats.js`: the student's own numbers and their place in their groups.
- `words.js` + `words.txt` the word of the day and the ten questions (what somebody knows stays on the phone, `gn:w:<id>`; ten questions call `practise()`, so the day counts). `finder.js` the search (Ctrl K; every view offers `index()`). `follow.js` who needs a word, for the office (`#follow`) and for instructors. `paper.js` certificate and report as a picture, drawn on a canvas on the device. `cheer.js` petals. `fresh.js` what is new, told once: change `NOW` and `NEWS` with the next big change.
- `calendar.js` the calendar of the office and of instructors · `agenda.js` its arithmetic (the same rule is `app.falls()` in the database) · `ics.js` reads Google's export · `remind.js` + `sw.js` reminders on a phone.
- `phone.js` the platform as an app: installing (one tap on Android and computers, three on an iPhone), the page `#app` that goes round to students, taking a newer version. `src/sw.js` becomes `/sw.js` at the build: it keeps the shell (page, script, style, letters, icon) so the app opens without a connection, and never anything from the database. `app.webmanifest` is the app's card; its icons and screens come from `tools/pictures.py`, the code for the camera (`assets/qr.svg`) from the build.
- `device.js` known devices of the office: asking, answering, the list.
- `finger.js` the fingerprint (a passkey) on the own device: signing in, and a new password for who forgot it. The server's half is in `db/accounts.js`.
- `picture.js` makes a logo ready. `crest()` in `shared.js` draws the sign of an academy.
- `office.js` admin · `library.js` courses, units, files, bulk upload · `intake.js` zips, folders, titles, which unit · `accounts.js` kinds of accounts, requests and sign-in links. They share the context `X`.
- `people.js` instructors and students · `lesson.js` + `viewer.js` HTML lessons, played at another address by `stage.txt` (see Lessons) · `player.js` sound, video, pictures, PDF, YouTube, Drive · `sheet.js` Excel/CSV import.
- `api.js` the only file that talks to Supabase · `demo.js` same functions, made-up people · `shared.js`, `ui.js` building blocks.
- The first GN+ lesson, published in the open before the platform existed, stays at the old address: `gn-a1-a2/` in `Mahmoudsparrow1/mahmoudsparrow1.github.io`.

## The app as a file for Android
`gn-plus.apk` is this site with an icon of its own, full screen in Chrome's engine (a Trusted Web Activity, package `com.gnplus.academy`). Nothing of the platform is inside, so a new version of the platform needs no new file. Students get the link `#app`; the file is for the owner, and for Google Play if he ever wants that. The office finds it on the page "الحسابات".
- The source is the branch `android` of this repository; its README says how. A push there builds it on GitHub and leaves the unsigned result on the branch `android-out`. A signed copy in `signed/` is tried on a pretend phone, which leaves notes and pictures on `android-seen`.
- The key it is signed with is not in the repository: the owner has it as a zip, sent to him on 18 Dec 2026. Without that key a new file cannot take the place of an installed one. Never commit it.
- `.well-known/assetlinks.json` carries the fingerprint of the key: site and file vouch for each other, otherwise an address bar shows.

## Kinds of accounts
`academies` holds every kind of student: one row is `plain` (an ordinary student, cannot be removed), `gn` is the house itself, the others are academies the owner teaches for, each with a logo, a colour, codes for calendar titles and his own hourly pay. A student has exactly one (`people.academy_id`), a group too. Sign-up: `#new` (list), `#new-<slug>` (form under that logo, also when not `listed`), `#new-instructor`.
The switch `academies` ("طلاب الأكاديميات" on the page "التحكم") is off unless the owner turns it on. Off, all but `plain` and `gn` are hidden: from the sign-up, links included (`door()`), and from the choices of the office (`X.kinds()`). Students who are in one stay in it, and the calendar keeps them, because that is the owner's own work. He had them hidden on 18 Dec 2026: do not bring them back by yourself.
One academy can stand on the door while the switch is off: `academies.open` (`009`, live since 24 Dec 2026, for the one he asked for; the others stay hidden). Its students have a page of their own, `#in-<slug>`: signing in and signing up under its sign, and a card on the front door leads there.
(`012` student codes: prepared 31 Dec 2026, applied only on the owner's yes.)
(`008` is taken: a fix for instructors and the courses of the house, prepared on 20 Dec 2026 in another session and not applied.)
The names and logos of real academies are in the live database only. In this repository and in the demo they are made up (Tulp, Duin, Molen): keep it so.
`settings.data` holds the switches of the page "التحكم"; what a switch says when nobody touched it is in `app.flag()` and in `ON` (`office.js`). What is switched off is not sent at all.

## Calendar
`events`: one's own appointments, readable and writable by that person only, the office included: nobody else's calendar ever leaves the database. Lessons of groups come from `groups.slots`, with `groups.moves` for a single lesson that moved (`to`) or fell out (`to: null`). An own event that begins together with a lesson of a group of the same academy is the same lesson: the group's is shown, and it rings once.
`app.due()` decides what has to be said this minute; `rung` remembers what was said.

## Courses
A course has units (`units`, a list of `{id, t}` in order) and files (`files.course_id`, `files.unit`, `files.pos`). A file without a course still works on its own.
Who may open it: `courses.audience` is `all`, `groups` (with `course_groups` and `courses.academies`) or `staff`; `course_people` opens it for one student, with or without a last day. A new course is closed until somebody gets it. Inside a course a file is `all` (everybody in the course) or `staff`; both have to allow it: `app.sees_course()` and `app.sees()`.
A unit may carry `on`, the day it opens for students ("مواعيد الفتح" on the page of a course). `app.may()` keeps its files shut until then, `app.begun()` is the rule; instructors see them already.
**A PDF is read inside the platform** (`012`): `reader.js` draws it page by page with pdf.js, in a file of its own (`assets/reader.js`, `assets/reader.work.js`) that only loads when a PDF is opened and is not part of the shell. It fetches parts of the file with the person's own pass (`api.part`), never through a signed address. Over every page stands the name and number of who reads; the office reads it clean. `files.free` says whether students may keep a copy: no, unless the office says yes on the page of the file. This keeps honest people honest and names whoever leaks a photo; it is not a lock (`gn_read` still lets whoever may read a file fetch it), so never promise that.

**Written courses** (`011`): a lesson can be data instead of an uploaded page. It stands in `lessons`, its file has a `path` that begins with `gn/` (nothing is in storage), `lesson()` hands it out and `src/les.txt` draws it, through `built.js`: one look for every course, a change there changes them all. They are written with `app.put_unit()` and `app.put_exam()`, only through the connector. The index, the format and the rules are in `tools/COURSE.md`; `tools/course.mjs` checks one. A written course starts closed: only the owner opens it. Never put its content in this repository.
"Finished" is `study.finished`: a tick by the student, the end of a sound or video, or a lesson that reports `pct: 1`.

## Who sees what
- Only the office touches tables (one RLS policy per table, `app.is_admin()`), except `events`. Instructors and students get data only through `home()`, `save_session()`, `load_study()`, `save_study()`, `track()`, `mark_done()`, `practise()`, `save_push()`, `drop_push()`. A student's `home()` carries the own `days` of study (`app.days_of()`), nobody else's. The front door gets `door()`: names and logos, nothing else. Storage reads go through `app.sees_path()`.
- Instructors get no phone numbers and no money, students no balance, unless the owner switches it on. Notes never leave the office. These are decisions, not gaps.
- `peek(person)`: the office sees the platform through somebody's eyes (read only, without the calendar).
- People sign in with mobile number + password. Behind it is `<number>@gnplus.invalid`, an address that can never receive mail, so there is no e-mail reset: the office sends a one-time link (`#go-<code>`, 14 days, only its hash is stored) or picks a password (`accounts`, `set`).
- Whoever forgot the password (`#forgot`) helps himself with the fingerprint: `accounts` `challenge` asks, the phone signs, `touch` checks and gives a code of ten minutes for `#go-…` (`invites.own`) and a token that signs in directly; when the token fails the page falls back on the code. Without a fingerprint, `forgot` marks the person (`people.forgot_at`) and the office sees it under "محتاج منك"; the answer never tells a stranger whether a number is known.
- `fingers` holds public keys only and is read by the server alone. Switching one on is as heavy as changing the password: the session must have begun with the password less than 15 minutes ago (`amr` in the token), otherwise it is asked once more. A link or a password from the office puts all fingerprints of that person off; a code of one's own does not.
- A password is refused when it was ever stolen somewhere (`stolen()` in `accounts` asks the list of haveibeenpwned.com with five letters of its SHA-1; no answer means yes) or holds the own number. `weigh` tells whoever signs in with an older one like that, and the first page says so (`passNotice`). Five lines do this because the same switch at Supabase costs money.
- The page has a Content-Security-Policy, made in `tools/build.mjs`: code only from here, data only from our database, outside pages only for lessons, YouTube and Drive. Something new from outside has to be added there, or the browser refuses it (`e2e.py` fails on any refusal).
- **A fingerprint and an installed app belong to one web address.** When the platform moves: `SITE` in `tools/build.mjs`, `HOME` in `src/stage.txt` (and publish it), `homes` in `db/accounts.js` (and deploy it), the address in `.github/workflows/awake.yml` and `db/ring.js`, and the file for Android (`site` in `app/build.gradle` on its branch, a higher `versionCode`, the same key, `assetlinks.json` at the new address); everybody installs the app and switches the fingerprint on again. So move before students come.
- **The office opens on known devices only** (`devices`, `007`, the owner's wish of 19 Dec 2026). Number and password bring a new browser to `role: held`: `app.is_admin()`, `app.pid()` and `app.staff_pid()` say nothing for a session that `app.let_in()` does not know. `device.js` calls `knock()` with a secret that this browser keeps (`gn:device`) at every start; an old device sees the question with two digits (`my_devices()`, `answer_device()`). In without asking: the first device of a person, and one where the fingerprint was given in the last ten minutes (`amr` `otp`). One session per device. A link from the office (`invites` with `own` false, when it is used) puts all old devices of that person out; that is also the way back for an owner who lost them all. When `007` came the owner had just signed out and a dead session was entered as his device; it was taken out with his word (19 Dec, 00:26), so his next sign-in became the first device. To try something as the office in SQL, put a `session_id` in the claims and a row in `devices`.
- The office cannot send itself a link. If the owner is locked out without a fingerprint, put a hash in `invites` for his own row (one day) and give him the link in the chat.

## State
Opening days and written courses went live on 27 Dec 2026 (`011`), with the first whole level, `nl-a1` ("هولندي A1 كامل", 8 units and an exam), written by Claude at the owner's wish and closed until he has read it.
The new look, the street, the words, night, search, follow-up, report and certificate went live on 27 Dec 2026, with `010` on the database (asked for by the owner: "develop the look, live on the same repository"). The words were written by Claude and still have to be read by him. After `010` every role was tried on the live database with `begin read only`: a student gets the own days, an instructor none, a stranger is refused, and `admin_all()` adds up.
Live since 18 Dec 2026 on the free project `gn-plus` (`lygloqbpqlwxtdopxlwq`, Frankfurt). His other project `CallCenteracademy` is not ours: leave it alone.
Courses, the new front door and the bulk upload came later that day; kinds of accounts, the calendar and the control page (`003`) the same afternoon; fingerprints and the forgotten password (`004`) and the switch that hides the academies (`005`) in the evening; lessons apart, the lock on the page, no stolen passwords and `006` at night, after the owner asked whether everything is safe. `test/digest.sql` gives the same lines here and there. The advisor's warnings about security-definer functions are by design; `invites`, `pushes`, `rung`, `fingers` and `devices` have no policy on purpose.
A real upload by the owner worked on the live site (18 Dec).
**Since the evening of 18 Dec there are real people in it.** Look at the live database with `begin read only`, as one role after the other: that night a stranger, a student and an instructor each saw nothing in any table, and every function of the office answered 42501. What writes there, also when it undoes itself (`test/rehearsal.sql`, `test/live.mjs`, trying to sign up), only after asking the owner.
Still open:
- `test/rehearsal.sql` passed 45 of 45 here, never on the real database.
- Reminders: the code is in, the clock is not. Apply `db/reminders.sql`, deploy `db/ring.js` as `ring`, then put `push: true` in `config.js`. Until then the pages say nothing about reminders.
- The app has been installed by Chromium here (no complaints, offered at once, opens without a connection, takes a newer version). On a pretend phone (Android 15) both ways work: Chrome offers and installs it, and the file opens full screen, takes links to the platform and starts without a connection. Not yet on a real iPhone.
- Two fingerprints were switched on at the old address; those rows in `fingers` answer nobody any more. The function itself ran all its checks in the Deno version of the project. Real ones work: an iPhone at the new address, Android phones at the old one (18 Dec).
- The free plan makes no copies of the database. The office can take one ("نسخة من البيانات" on the page "التحكم"), without the files.
- A student signed up and came in on the live site (18 Dec). The same checks over the web were not run there yet. `GN_CODE=<code of a spare office account> node test/live.mjs` does all of it, but needs the project's host on the session's allowed domains.
- Does `*.supabase.co` open on Egyptian Wi-Fi and mobile data? It does for the owner. (`*.netlify.app` does not.)
- Once a student has opened the lesson inside the platform, take down the open copies of the GN+ lesson (`gn-a1-a2/` at the old address and his Netlify site), as promised.

## Never
- Never commit student data, invite links, the service key, or a locked lesson: this repository is public.
- Never ask the owner for a password.

## Work on it
```
npm install && npm run build          # src/ -> assets/, index.html
node test/db.test.mjs                 # every role against every table and function, real Postgres engine
node test/server.mjs 8124 &           # stand-in for Supabase on this machine, serves the site too
node test/accounts.test.mjs           # needs a fresh server; test/finger.mjs is a phone with a reader, made of software
node test/agenda.test.mjs             # calendar arithmetic and Google's file
node test/words.test.mjs              # the word lists and the questions made out of them
node tools/course.mjs dump.json       # a written course, as it came out of the database
node test/ring.test.mjs               # reminders, with the example of RFC 8291
python3 test/e2e.py                   # the whole journey in a browser (notifications need Playwright's full Chromium)
python3 tools/leaks.py .             # is there a key or a number in any version of any file? this repository is public
python3 tools/logos.py apply a         # the app's icons, the notification badge and the word mark (src/logo.svg), from the GN letters; option a was chosen 1 Jan 2027
python3 tools/pictures.py             # the screens shown before installing, after a change of looks
# a fingerprint needs a name, not a number: open http://localhost:8124 for it, not 127.0.0.1
# test/rehearsal.sql                  # on the real database through the connector: made-up people in every role, and it undoes itself (the "error" is the outcome)
GN_CODE=… node test/live.mjs          # the real project, as office, instructor, student and stranger; cleans up after itself
```
The database is live: change it with a migration through the Supabase connector (a file in `db/changes/`), only ever adding, and put the same change in `db/schema.sql`. Database first, then the site: pages that are open keep using the old functions. Run the tests first. After a change to a role or a policy, also try it on the real project as a student.
Pushing to `main` publishes the site within a minute or two.
**Trying before publishing** (the owner's wish of 30 Dec 2026: one improvement a day, tried before students get it): do the work on a branch `daily/<date>-<name>`, then `node tools/build.mjs --preview` and commit only `preview/` to `main`. It is at https://gn-plus.github.io/preview/ (with `?demo=student` etc. too), on the real database and the real accounts, outside the app on the phone. Live only after his yes: merge the branch, build, push. What was done each day: `/mnt/project-files/gn-plus-improvements/log.md` in his Claude project.

## Lessons
Any self-contained HTML file can be uploaded in the library. It runs in a frame with its own copy of `localStorage`, saved per student.
**A lesson is a page with code of its own, so it is played at another address** and reaches nothing of the platform: not the login of whoever opened it, not the page, not the database. That address is the old one, `https://mahmoudsparrow1.github.io/stage/` (`stage` in `config.js`): a copy of `src/stage.txt`, put as `stage/index.html` in the branch `main` of `Mahmoudsparrow1/mahmoudsparrow1.github.io`. After a change of `stage.txt` publish it there too, before the platform. **That repository has to stay:** without it no lesson opens. Never serve that page as a page at the platform's own address; that is why it is a `.txt`.
A lesson can report results:
```js
window.MM?.report({ quiz: [17, 20], miss: ['النفي'], pct: 0.4, items: [{ k: 'words', label: 'كلمات حفظها', v: 30, of: 50 }] })
```
Every field is optional. `miss` is a list of topics answered wrong (Arabic, short); `pct` is 0 to 1. Only the office can upload.

## Look and words
- A street along a canal: cobalt on white glaze by day, the same street with its lamps on by night. Fonts El Messiri and Readex Pro. Every colour is a variable in `style.css` with a value for day and one for night (`:root` and `:root[data-theme=night]`): never write a bare colour in a rule, unless it stands in the painting or on a ground of its own.
- Three rules. **Light is what has been done**: `--lamp` is for lit windows, progress and what was finished. **What can be pressed is a tile with an edge** (3px below it) and goes down under a finger; what can only be read lies flat. **The painting hangs on the first page only**, everything below it is quiet.
- A level has its own glaze (`.tile.tA2`, `.tB1`, …): the higher, the deeper. An article has its own colour (`.art-de`, `.art-het`, …) wherever a word stands.
- One stylesheet, short class names: before a new one, look in `style.css` and in `tableau.css` whether it exists already (`start` and `hoek` did, and took a page apart). After a change look at the pages, day and night, 320px and wide: the tests do not see a painting that fell apart.
- Egyptian Arabic, short and plain. Avoid wording that assumes a man ("عليه", "ابعتله"): say "باقي", "ابعت لينك".
- Write `GN+` followed by U+200E inside Arabic text, or the plus jumps to the wrong side. `nm()` does it for titles.
- Colour marks the kind of file (`.sign`), a state, or the one main button.
- Errors in a form are shown in the form: `no('…')` from `ui.js`. No nested dialogs.
- Phone first. Check 320px. Titles may be Dutch: wrap them in `nm()`.
