#!/bin/bash
# a pretend phone installs the signed app, opens it and leaves pictures and notes in seen/
mkdir -p seen; exec > >(tee seen/notes.txt) 2>&1
shot() { adb exec-out screencap -p > "seen/$1.png"; adb shell uiautomator dump /sdcard/w.xml > /dev/null 2>&1 && adb pull /sdcard/w.xml "seen/$1.xml" > /dev/null 2>&1; echo "$1: $(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | tr -s ' ')"; }
# Chrome's welcome pages are not what we came to see
adb shell 'echo "_ --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'; adb shell am set-debug-app --persistent com.android.chrome
adb shell dumpsys package com.android.chrome | grep -m1 versionName; adb shell getprop ro.build.version.release
adb install -r signed/gn-plus.apk; sleep 3
adb shell dumpsys package com.gnplus.academy | grep -m2 -E 'versionName|targetSdk'
adb shell pm verify-app-links --re-verify com.gnplus.academy; sleep 15; adb shell pm get-app-links com.gnplus.academy
adb shell am start -W -n com.gnplus.academy/com.google.androidbrowserhelper.trusted.LauncherActivity; sleep 1; adb exec-out screencap -p > seen/1-splash.png; sleep 25; shot 2-first
adb shell am force-stop com.gnplus.academy; adb shell am start -W -n com.gnplus.academy/com.google.androidbrowserhelper.trusted.LauncherActivity; sleep 15; shot 3-again
echo "address bar: $(grep -c 'url_bar' seen/3-again.xml)"
# a link from a chat should land in the app
adb shell am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'https://mahmoudsparrow1.github.io/#new'; sleep 12; shot 4-link
# without a connection
adb shell cmd connectivity airplane-mode enable; sleep 3; adb shell am force-stop com.gnplus.academy; adb shell am force-stop com.android.chrome; adb shell am start -W -n com.gnplus.academy/com.google.androidbrowserhelper.trusted.LauncherActivity; sleep 12; shot 5-offline
adb shell cmd connectivity airplane-mode disable; sleep 20; shot 6-back
# the icon among the others
adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell input swipe 540 2000 540 400 300; sleep 3; shot 7-drawer
# the other way in: installing from Chrome
adb shell am start -a android.intent.action.VIEW -d 'https://mahmoudsparrow1.github.io/?x=1#app' com.android.chrome; sleep 20; shot 8-page
tap() { local b=$(grep -o "text=\"$1\"[^>]*bounds=\"[^\"]*\"" "seen/$2.xml" | head -1 | grep -o '\[[0-9]*,[0-9]*\]\[[0-9]*,[0-9]*\]' | tr -c '0-9\n' ' '); [ -z "$b" ] && { echo "no '$1'"; return 1; }; set -- $b; adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); }
tap 'ثبّت التطبيق' 8-page && sleep 5 && shot 9-offer && { tap 'Install' 9-offer || tap 'Add' 9-offer; sleep 25; shot 10-after; adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell input swipe 540 2000 540 400 300; sleep 3; shot 11-drawer; adb shell pm list packages | grep -i webapk; }
adb logcat -d | grep -i -E 'OriginVerifier|TWALauncher|TWA|DigitalAsset' | tail -20
exit 0
