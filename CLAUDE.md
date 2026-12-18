# GN+ platform

Academy platform for GN+ (Dutch and German courses, Egypt). Static site on GitHub Pages, data on Supabase.
Owner: Mahmoud (not a developer; speaks Egyptian Arabic; works from his phone). Do the steps for him.

## How it fits together
- `index.html`, `assets/`, `config.js`: what visitors load. Built from `src/`; commit the result.
- `config.js`: Supabase URL and publishable key. Both are public by design. `null` = not connected, shows the demo.
- `db/schema.sql`: the whole database for a fresh project. `db/changes/`: the same, as steps for the live one. `db/accounts.js`: Edge Function `accounts`, deployed **without** JWT verification.
- `src/main.js` start and routes · `gate.js` front door (sign in, sign up, links, waiting) · `tableau.js` its painted tiles, day and night · `shell.js` side menu, bottom bar, "more".
- `office.js` admin · `library.js` courses, units, files, bulk upload · `intake.js` zips, folders, titles, which unit · `accounts.js` requests and sign-in links. The three share the context `X`.
- `people.js` instructors and students · `lesson.js` + `viewer.js` HTML lessons · `player.js` sound, video, pictures, YouTube, Drive · `sheet.js` Excel/CSV import.
- `api.js` the only file that talks to Supabase · `demo.js` same functions, made-up people · `shared.js`, `ui.js` building blocks.
- `gn-a1-a2/`: the first GN+ lesson, published in the open before the platform existed.

## Courses
A course has units (`units`, a list of `{id, t}` in order) and files (`files.course_id`, `files.unit`, `files.pos`). A file without a course still works on its own.
Who may open it: `courses.audience` is `all`, `groups` (with `course_groups`) or `staff`. A new course is closed until a group gets it. Inside a course a file is `all` (everybody in the course) or `staff`; both have to allow it: `app.sees_course()` and `app.sees()`.
"Finished" is `study.finished`: a tick by the student, the end of a sound or video, or a lesson that reports `pct: 1`.

## Who sees what
- Only the office touches tables (one RLS policy per table, `app.is_admin()`). Instructors and students get data only through `home()`, `save_session()`, `load_study()`, `save_study()`, `track()`, `mark_done()`. Storage reads go through `app.sees_path()`.
- Instructors never receive phone numbers, notes or money. Students see no balance. These are decisions, not gaps.
- People sign in with mobile number + password. Behind it is `<number>@gnplus.invalid`, an address that can never receive mail, so there is no e-mail reset: the office sends a one-time link (`#go-<code>`, 14 days, only its hash is stored).

## State
Live since 18 Dec 2026 on the free project `gn-plus` (`lygloqbpqlwxtdopxlwq`, Frankfurt). His other project `CallCenteracademy` is not ours: leave it alone.
Courses, the new front door and the bulk upload came later that day. `test/digest.sql` gives the same 260 lines here and there. The advisor's warnings about security-definer functions are by design; `invites` has no policy on purpose.
`test/rehearsal.sql`, run on the real database, passed 26 of 26: every role, every function, the storage rules.
Still open:
- Not yet tried on the real project: making logins through the `accounts` function, a real upload, and the same checks over the web. `GN_CODE=<code of a spare office account> node test/live.mjs` does all of it, but needs the project's host on the session's allowed domains.
- Does `*.supabase.co` open on Egyptian Wi-Fi and mobile data? (`*.netlify.app` does not.)
- Once it works, take down the open copies of the GN+ lesson (`gn-a1-a2/` here and his Netlify site), as promised.

## Never
- Never commit student data, invite links, the service key, or a locked lesson: this repository is public.
- Never ask the owner for a password.

## Work on it
```
npm install && npm run build          # src/ -> assets/, index.html
node test/db.test.mjs                 # every role against every table and function, real Postgres engine
node test/server.mjs 8124 &           # stand-in for Supabase on this machine, serves the site too
node test/accounts.test.mjs           # needs a fresh server
python3 test/e2e.py                   # the whole journey in a browser
# test/rehearsal.sql                  # on the real database through the connector: made-up people in every role, and it undoes itself (the "error" is the outcome)
GN_CODE=… node test/live.mjs          # the real project, as office, instructor, student and stranger; cleans up after itself
```
The database is live: change it with a migration through the Supabase connector (a file in `db/changes/`), only ever adding, and put the same change in `db/schema.sql`. Database first, then the site: pages that are open keep using the old functions. Run the tests first. After a change to a role or a policy, also try it on the real project as a student.
Pushing to `main` publishes the site within a minute or two.

## Lessons
Any self-contained HTML file can be uploaded in the library. It runs in a frame with its own copy of `localStorage`, saved per student. A lesson can report results:
```js
window.MM?.report({ quiz: [17, 20], miss: ['النفي'], pct: 0.4, items: [{ k: 'words', label: 'كلمات حفظها', v: 30, of: 50 }] })
```
Every field is optional. `miss` is a list of topics answered wrong (Arabic, short); `pct` is 0 to 1. Lessons run with the rights of whoever opens them, so only the office can upload.

## Look and words
- Cobalt on white glaze, taken from the academy's own lesson file: the blue Delft band, tile grout (3px `--voeg`) between items of a list, Delft tiles for groups. Fonts El Messiri and Readex Pro. Nothing else decorative.
- Egyptian Arabic, short and plain. Avoid wording that assumes a man ("عليه", "ابعتله"): say "باقي", "ابعت لينك".
- Write `GN+` followed by U+200E inside Arabic text, or the plus jumps to the wrong side. `nm()` does it for titles.
- The front door carries the picture; inside it stays quiet. Colour marks the kind of file (`.sign`), a state, or the one main button.
- Errors in a form are shown in the form: `no('…')` from `ui.js`. No nested dialogs.
- Phone first. Check 320px. Titles may be Dutch: wrap them in `nm()`.
