#!/bin/sh
# Install + 7ell l'app f emulator. Ila tcrashat, l'workflow kaytla3 7mer.
set -e
adb shell 'echo "_ --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome || true
adb install trackili.apk
adb logcat -c
adb shell am start -W -n app.netlify.trackili/com.google.androidbrowserhelper.trusted.LauncherActivity
sleep 25
adb exec-out screencap -p > screen.png
adb logcat -d > logcat.txt
if grep -A15 "FATAL EXCEPTION" logcat.txt | grep -q "app.netlify.trackili"; then grep -A25 "FATAL EXCEPTION" logcat.txt; exit 1; fi
adb shell dumpsys activity activities | grep -iE "topResumedActivity|mResumedActivity"
echo "SCREEN_BEGIN"; base64 -w 4000 screen.png; echo "SCREEN_END"
