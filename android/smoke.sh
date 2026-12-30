#!/bin/sh
# Install + 7ell l'app f emulator: katbda, katkhdem bla internet, w notification katban. Ila chi 7aja ma khdamtch, l'workflow kaytla3 7mer.
app=app.netlify.trackili
fail() { echo "FAIL: $1"; adb logcat -d | grep -E "Trackili|FATAL|chromium" | tail -60; exit 1; }
start() { adb logcat -c; adb shell am start -W -n $app/.MainActivity; }
logged() { for i in $(seq 1 40); do adb logcat -d -s Trackili | grep -q "$1" && return 0; sleep 1; done; return 1; }
shot() { adb exec-out screencap -p > "$1.png"; echo "SCREEN_BEGIN $1"; base64 -w 4000 "$1.png"; echo "SCREEN_END"; }

adb install trackili.apk || fail install
start; logged APP_READY || fail "l'app ma bdatch"
sleep 8; shot screen
adb shell dumpsys activity activities | grep -iE "topResumedActivity|mResumedActivity" | grep -q "$app/.MainActivity" || fail "machi hiya li 7loula"
adb shell dumpsys package com.android.webview com.google.android.webview | grep versionName | head -1

# Bla internet
adb shell svc wifi disable; adb shell svc data disable; adb shell am force-stop $app; sleep 2
start; logged APP_READY || fail "bla internet"
sleep 5
adb logcat -d -s Trackili | grep "JS .*SyntaxError\|JS Uncaught" && fail "erreur JS"
adb shell svc wifi enable; adb shell svc data enable

# Notification: message wa9to ja, w Reminder kaywerrih
adb root; sleep 3; adb wait-for-device
adb shell pm grant $app android.permission.POST_NOTIFICATIONS
adb shell am force-stop $app
dir=/data/data/$app/shared_prefs; now=$(adb shell date +%s | tr -d '\r')
printf '<?xml version="1.0" encoding="utf-8" standalone="yes" ?>\n<map><string name="plan">[{&quot;id&quot;:1,&quot;at&quot;:%s000,&quot;title&quot;:&quot;💪 Good morning&quot;,&quot;body&quot;:&quot;Goal test&quot;,&quot;place&quot;:&quot;#goals&quot;}]</string></map>\n' "$((now - 5))" > reminders.xml
adb push reminders.xml $dir/reminders.xml
owner=$(adb shell stat -c %u /data/data/$app | tr -d '\r'); adb shell "chown $owner:$owner $dir/reminders.xml; restorecon $dir/reminders.xml"
adb shell am broadcast --include-stopped-packages -n $app/.Reminder
sleep 4
adb shell dumpsys notification --noredact | grep -q "Goal test" || fail "notification ma banetch"
adb shell dumpsys notification --noredact | grep "goals2" | grep -q "android.resource://$app/" || fail "bla son dyalna"
adb shell cmd statusbar expand-notifications; sleep 2; shot notification
adb logcat -d > logcat.txt
grep -A15 "FATAL EXCEPTION" logcat.txt | grep -q "$app" && fail crash
echo "KOLCHI MZYAN"
