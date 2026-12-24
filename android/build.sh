#!/usr/bin/env bash
# Builds and signs the Android app. No Gradle needed: compile, pack, align, sign.
# Usage: KEY=path/to/key.jks KEY_PASS=path/to/password.txt android/build.sh [version name] [version code]
# With an Android SDK (ANDROID_HOME) it uses the SDK's tools. Without one it uses Ubuntu's packages (aapt dalvik-exchange zipalign
# apksigner) and ANDROID_JAR, the framework: org.robolectric:android-all 13 from Maven Central (the packer in Ubuntu cannot read newer ones).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); root=$(dirname "$here"); work="$root/dist/android"; www="$root/dist/www"
name=${1:-1.0}; code=${2:-$(( $(date +%s) / 60 ))}; min=24; target=36
if [ -n "${ANDROID_HOME:-}" ]; then
  tools=$(ls -d "$ANDROID_HOME"/build-tools/*/ | sort -V | tail -1); jar=$(ls "$ANDROID_HOME"/platforms/android-*/android.jar | sort -V | tail -1)
  aapt2=${tools}aapt2; zipalign=${tools}zipalign; apksigner=${tools}apksigner; dex() { "${tools}d8" --release --min-api $min --lib "$jar" --output "$1" $(find "$2" -name '*.class'); }
else
  jar=${ANDROID_JAR:?set ANDROID_HOME, or ANDROID_JAR}; aapt2=aapt2; zipalign=zipalign; apksigner=apksigner; dex() { dalvik-exchange --dex --min-sdk-version=$min --output="$1/classes.dex" "$2"; }
fi
[ -f "$www/index.html" ] || { echo "run node tools/build.js first" >&2; exit 1; }
rm -rf "$work"; mkdir -p "$work/classes" "$work/assets"
cp -r "$www" "$work/assets/www"
"$aapt2" compile --dir "$here/res" -o "$work/res.zip"
"$aapt2" link -I "$jar" --manifest "$here/AndroidManifest.xml" --min-sdk-version $min --target-sdk-version $target --version-code "$code" --version-name "$name" -A "$work/assets" -o "$work/base.apk" "$work/res.zip"
javac -nowarn -Xlint:-options -source 8 -target 8 -encoding UTF-8 -classpath "$jar" -d "$work/classes" $(find "$here/java" -name '*.java')
dex "$work" "$work/classes"
(cd "$work" && zip -q -X base.apk classes.dex)
"$zipalign" -p -f 4 "$work/base.apk" "$work/aligned.apk"
"$apksigner" sign --ks "${KEY:?where is the signing key}" --ks-pass "file:${KEY_PASS:?where is its password}" --out "$root/dist/HexFront.apk" "$work/aligned.apk"
rm -f "$root/dist/HexFront.apk.idsig"
"$apksigner" verify --min-sdk-version $min --print-certs "$root/dist/HexFront.apk" | head -3
ls -l "$root/dist/HexFront.apk" | awk '{print $5, $9}'
