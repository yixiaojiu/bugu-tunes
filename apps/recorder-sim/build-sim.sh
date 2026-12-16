#!/bin/sh
set -eu
src=$(cd "$(dirname "$0")" && pwd)
cd "$src/../.."
mkdir -p output/recorder-lab
cd output/recorder-lab
tools="$ANDROID_HOME/build-tools/36.0.0"
android="$ANDROID_HOME/platforms/android-36/android.jar"
mkdir -p sim-build/classes sim-build/dex sim-build/assets
cp "$src/assets/recorder.jpg" "$src/assets/guitar.png" \
    "$src/../web/public/audio/recorder.wav" "$src/../web/public/audio/guitar.wav" sim-build/assets/
javac --release 17 -classpath "$android" -d sim-build/classes "$src/RecorderActivity.java" "$src/RecorderAudio.java"
"$tools/d8" --min-api 30 --lib "$android" --output sim-build/dex sim-build/classes/top/yixiaojiu/recorder_sim/*.class
"$tools/aapt2" link -o sim-build/sim.apk -I "$android" --manifest "$src/AndroidManifest.xml" -A sim-build/assets
(cd sim-build/dex && zip -q ../sim.apk classes.dex)
"$tools/zipalign" -p -f 4 sim-build/sim.apk sim-build/aligned.apk
"$tools/apksigner" sign --ks "$HOME/.android/debug.keystore" --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android --v4-signing-enabled false --out recorder-sim.apk sim-build/aligned.apk
"$tools/apksigner" verify recorder-sim.apk
"$tools/aapt" dump badging recorder-sim.apk | grep -E '^package:|application-label:|launchable-activity:'
"$tools/aapt" dump permissions recorder-sim.apk
ls -lh recorder-sim.apk
