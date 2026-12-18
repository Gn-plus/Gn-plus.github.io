#!/bin/bash
# a pretend phone installs the signed app, opens it and leaves pictures and notes in seen/
mkdir -p seen; exec > >(tee seen/notes.txt) 2>&1
APP=com.gnplus.academy; START="adb shell am start -W -n $APP/com.google.androidbrowserhelper.trusted.LauncherActivity"
words() { adb shell uiautomator dump /sdcard/w.xml > /dev/null 2>&1; adb pull /sdcard/w.xml "seen/$1.xml" > /dev/null 2>&1; }
tap() { local b; b=$(grep -o "text=\"$1\"[^>]*bounds=\"[^\"]*\"" "seen/$2.xml" | head -1 | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]' | tr -c '0-9\n' ' '); [ -z "$b" ] && { echo "   no '$1' on $2"; return 1; }; set -- $b; adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); }
shot() { words "$1"; if grep -q "isn't responding" "seen/$1.xml"; then tap Wait "$1"; sleep 4; words "$1"; fi; adb exec-out screencap -p > "seen/$1.png"
  echo "$1 | $(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity' | grep -o 'u0 [^ ]*') | address bar: $(grep -c 'url_bar' "seen/$1.xml") | $(grep -o 'text="[^"]\{2,\}"' "seen/$1.xml" | head -6 | tr '\n' ' ' | cut -c1-260)"; }
adb shell settings put global hide_error_dialogs 1; adb shell settings put secure immersive_mode_confirmations confirmed
adb shell 'echo "_ --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'; adb shell am set-debug-app --persistent com.android.chrome; adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS
echo "Android $(adb shell getprop ro.build.version.release), Chrome $(adb shell dumpsys package com.android.chrome | grep -m1 versionName)"; sleep 45
# the file as the site hands it out
SITE=https://gn-plus.github.io; curl -fsS -o live.apk -w 'the site: %{http_code} %{content_type} %{size_download}\n' $SITE/gn-plus.apk; cmp live.apk signed/gn-plus.apk && echo "the same file as signed/" || cp signed/gn-plus.apk live.apk
adb install -r live.apk; adb shell pm verify-app-links --re-verify $APP; sleep 15; adb shell pm get-app-links $APP | tail -3
$START | grep -E 'Status|Activity'; sleep 2; adb exec-out screencap -p > seen/1-splash.png; sleep 30; shot 2-first
adb shell am force-stop $APP; $START | grep Status; sleep 12; shot 3-again
# a link from a chat should land in the app
adb shell am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'https://gn-plus.github.io/#new' > /dev/null; sleep 12; shot 4-link
# without a connection, and back
adb shell cmd connectivity airplane-mode enable; sleep 3; adb shell am force-stop $APP; adb shell am force-stop com.android.chrome; $START | grep Status; sleep 12; shot 5-offline
adb shell cmd connectivity airplane-mode disable; sleep 25; shot 6-back
adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell input swipe 540 1900 540 500 250; sleep 4; shot 7-drawer
# Chrome knows that the app is there. The link for browsers that cannot install leads to Chrome
adb shell "am start 'intent://gn-plus.github.io/#app#Intent;scheme=https;package=com.android.chrome;end'" > /dev/null; sleep 14; shot 7b-has-it; adb shell input tap 540 1000; sleep 33; adb shell input tap 540 1000; sleep 4; shot 7c-still
adb uninstall $APP
# the other way in: installing from Chrome itself. It offers that after half a minute and a tap
adb shell am start -a android.intent.action.VIEW -d 'https://gn-plus.github.io/?x=1#app' com.android.chrome > /dev/null; sleep 12; shot 8-page; adb shell input tap 540 1000; sleep 33; adb shell input tap 540 1000; sleep 5; shot 9-page
tap 'ثبّت التطبيق' 9-page && { sleep 6; shot 10-offer; tap 'Install' 10-offer || tap 'Add' 10-offer; sleep 30; shot 11-after; adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell input swipe 540 1900 540 500 250; sleep 4; shot 12-drawer; adb shell pm list packages | grep -i webapk; }
# a lesson, which is played at another address than the platform (made-up people, nothing is kept)
echo "encrypted only: $(curl -sI http://gn-plus.github.io/ | grep -i '^location' | tr -d '\r') | $(curl -sI $SITE/ | grep -i '^strict-transport' | tr -d '\r')"; echo "the stage here: $(curl -sI $SITE/src/stage.txt | grep -i '^content-type' | tr -d '\r') | there: $(curl -sI https://mahmoudsparrow1.github.io/stage/ | grep -i '^content-type' | tr -d '\r')"
adb shell am start -a android.intent.action.VIEW -d "$SITE/?demo=student" com.android.chrome > /dev/null; sleep 16; shot 12b-demo; tap 'Geen of niet[^"]*' 12b-demo && { sleep 14; shot 12c-lesson; adb shell input swipe 540 1500 540 900 250; sleep 2; shot 12d-lesson; }
# the old address sends people on
adb shell am start -a android.intent.action.VIEW -d 'https://mahmoudsparrow1.github.io/?y=1#new' com.android.chrome > /dev/null; sleep 14; shot 13-old-address
adb logcat -d | grep -E 'ActivityTaskManager: (START|Displayed)|OriginVerif|TWALauncher|TWAProvider|FATAL|Caused by|WebApk' | cut -c1-260 | tail -80 > seen/log.txt
exit 0
