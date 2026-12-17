# Mahmoud's Dutch lessons platform

GitHub Pages site (https://mahmoudsparrow1.github.io) + Firebase (Auth, Firestore, free Spark plan).
Netlify and Cloudflare's free domains are blocked or unreliable in Egypt, where the students are. Do not move there.
Everything a person reads is in Egyptian Arabic, right to left. Talk to Mahmoud the same way.

- `/` students: sign up, wait for approval, open lessons. `/admin/` the teacher's dashboard. `/setup/` Firebase steps. `?demo` on the first two shows fake data.
- `src/` is the source; `assets/`, the three `index.html` files and `firestore.rules` are built. Never edit the built files.
- Build: `npm install && node tools/build.mjs`. Commit the result and push to `main`; Pages publishes it in about a minute.

## Put a lesson online
The repository is public, so a lesson page must never be committed as plain HTML.

    node tools/lesson.mjs add <file.html> --id thema-6 --title "Thema 6: De kleren" --level A1 --sub "الهدوم والساعة"

Commit `lessons/` and push. Mahmoud then sees it under «الدروس» > «جاهز للنشر» and publishes it himself.
The same command with the same id makes a new version. He can also upload a file from the dashboard without us.

- `gn-a1-a2`: run `node tools/prepare-gn.mjs original.html out.plain.html` first. It adds the two lines that report results.
- New lessons can report too: `window.MM?.report({quiz:[17,20], miss:['النفي'], pct:.6, items:[{k:'t',label:'مواضيع',v:3,of:16}]})`.
- Each lesson gets its own private localStorage, saved per student in the cloud.

## Security
- `config.js` holds the Firebase web config. It is public by design. After changing it, build again.
- `firestore.rules` does the guarding. After changing `src/firestore.rules.tpl`, raise `rulesVersion` in `site.json`, build, run the tests, and ask Mahmoud to paste the new rules (step 4 in `/setup/`). The dashboard warns him until he does.
- The activation code is the private key that opens the lesson keys. It is not in this repository; only its hash is, in `site.json`. It was given to Mahmoud in chat and lives in Firestore at `config/admin`. Never commit it and never ask for his passwords.
- Anything a student types is shown through `h()` in `src/ui.js`, which makes text nodes only. Keep it that way.

## Tests
    node test/rules.test.mjs [activation code]
    node test/server.mjs 8123 &  python3 test/e2e.py <activation code> /tmp/shots

`test/rules.mjs` is our own small interpreter of the rules language, not Google's emulator.
