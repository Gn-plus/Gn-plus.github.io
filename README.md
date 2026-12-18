# GN+ for Android

A small Android app around the platform (a Trusted Web Activity): an icon that opens the web site full screen in Chrome's engine.
Everything inside comes from the site, so a new version of the platform needs no new version of this.

- `app/` the app, without a line of code of its own. `art.py` draws its pictures from the platform's icon.
- A push to this branch builds it (`.github/workflows/android.yml`) and puts the unsigned result on the branch `android-out`.
- `./sign.sh <folder with the key>` signs it. The key is not in this repository: the owner has it. The fingerprint of that key is in `.well-known/assetlinks.json` on the site: without it the address bar shows up.
- A signed copy in `signed/` is installed and opened by a pretend phone; its pictures end up on the branch `android-seen`.
- After a move to another address: `site` in `app/build.gradle`, a higher `versionCode`, build, sign with the same key.
