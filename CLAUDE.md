# GN+ platform

Academy platform for GN+ (Dutch and German courses, Egypt). Static site on GitHub Pages, data on Supabase.
Owner: Mahmoud (not a developer; speaks Egyptian Arabic; works from his phone). Do the steps for him.

## How it fits together
- `index.html`, `assets/`, `config.js`: what visitors load. Built from `src/`; commit the result.
- `config.js`: Supabase URL and publishable key. Both are public by design. `null` = not connected, shows the demo.
- `db/schema.sql`: the whole database for a fresh project. `db/accounts.js`: Edge Function `accounts`, deployed **without** JWT verification.
- `src/main.js` start, sign-in, routes · `office.js` admin · `people.js` instructors and students · `lesson.js` + `viewer.js` HTML lessons · `sheet.js` Excel/CSV import · `api.js` the only file that talks to Supabase · `demo.js` same functions, made-up people · `shared.js`, `ui.js` building blocks.
- `gn-a1-a2/`: the first GN+ lesson, published in the open before the platform existed.

## Who sees what
- Only the office touches tables (one RLS policy per table, `app.is_admin()`). Instructors and students get data only through `home()`, `save_session()`, `load_study()`, `save_study()`, `track()`. Storage reads go through `app.sees_path()`.
- Instructors never receive phone numbers, notes or money. Students see no balance. These are decisions, not gaps.
- People sign in with mobile number + password. Behind it is `<number>@gnplus.invalid`, an address that can never receive mail, so there is no e-mail reset: the office sends a one-time link (`#go-<code>`, 14 days, only its hash is stored).

## Launch (not done while `config.js` says `null`)
1. Done: free project `gn-plus` (`lygloqbpqlwxtdopxlwq`, Frankfurt) in the owner's organisation. His other project `CallCenteracademy` is not ours: leave it alone.
2. Apply `db/schema.sql` (the connector asks the owner to confirm in the chat, so he has to be there; `test/digest.sql` gives the same lines here and there when it went in whole), deploy `db/accounts.js` as `accounts` without JWT verification, run the security advisors.
3. Put the URL and the publishable key in `config.js`, `npm run build`, push.
4. Check on the real project what the stand-in cannot prove: that Auth accepts `@gnplus.invalid` addresses through the admin API, that the function finds its secret key, and that an instructor and a student get nothing beyond `home()`.
   `GN_CODE=<code of a spare office account> node test/live.mjs` does all of that when the project's host is on the allowed domains of the session.
5. First office account: insert the person (`kind = 'admin'`) and an invite with the sha256 of a random 32-hex code; give the owner `https://mahmoudsparrow1.github.io/#go-<code>` in chat only.
6. Ask him to open it on Wi-Fi and on mobile data: some Egyptian networks block hosting domains (`*.netlify.app` is blocked; nothing is known about `*.supabase.co`).
7. When it works, take down the open copies of the GN+ lesson (`gn-a1-a2/` here and his Netlify site) as promised.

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
GN_CODE=… node test/live.mjs          # the real project, as office, instructor, student and stranger; cleans up after itself
```
The database is live: change it with a migration through the Supabase connector and put the same change in `db/schema.sql`. Run the tests first. After a change to a role or a policy, also try it on the real project as a student.
Pushing to `main` publishes the site within a minute or two.

## Lessons
Any self-contained HTML file can be uploaded on the files page. It runs in a frame with its own copy of `localStorage`, saved per student. A lesson can report results:
```js
window.MM?.report({ quiz: [17, 20], miss: ['النفي'], pct: 0.4, items: [{ k: 'words', label: 'كلمات حفظها', v: 30, of: 50 }] })
```
Every field is optional. `miss` is a list of topics answered wrong (Arabic, short); `pct` is 0 to 1. Lessons run with the rights of whoever opens them, so only the office can upload.

## Look and words
- Cobalt on white glaze, taken from the academy's own lesson file: the blue Delft band, tile grout (3px `--voeg`) between items of a list, Delft tiles for groups. Fonts El Messiri and Readex Pro. Nothing else decorative.
- Egyptian Arabic, short and plain. Avoid wording that assumes a man ("عليه", "ابعتله"): say "باقي", "ابعت لينك".
- Write `GN+` followed by U+200E inside Arabic text, or the plus jumps to the wrong side. `nm()` does it for titles.
- Phone first. Check 320px. Titles may be Dutch: wrap them in `nm()`.
