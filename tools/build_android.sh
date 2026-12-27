#!/usr/bin/env bash
# Florexia Android APK derleme betiği.
# Gerekli: JDK 17 (JAVA_HOME), Android SDK (ANDROID_HOME) içinde platforms;android-34 ve build-tools;34.0.0.
# Kullanım: tools/build_android.sh   → dist/Florexia.apk
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
JDK="${JAVA_HOME:?JAVA_HOME gerekli}"
SDK="${ANDROID_HOME:?ANDROID_HOME gerekli}"
BT="$SDK/build-tools/34.0.0"
AJAR="$SDK/platforms/android-34/android.jar"
SRC="$ROOT/android"
OUT="$ROOT/.apk-build"
DIST="$ROOT/dist"

rm -rf "$OUT"
mkdir -p "$OUT/compiled" "$OUT/gen" "$OUT/classes" "$OUT/dex" "$DIST"

export PATH="$JDK/bin:$PATH"

# 1) kaynaklar
"$BT/aapt2" compile --dir "$SRC/res" -o "$OUT/compiled/res.zip"
# 2) manifest + kaynakları bağla, R.java üret
"$BT/aapt2" link -o "$OUT/base.apk" \
  -I "$AJAR" \
  --manifest "$SRC/AndroidManifest.xml" \
  "$OUT/compiled/res.zip" \
  --java "$OUT/gen" \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code 2 --version-name 1.0.1 \
  --no-version-vectors
# 3) java derle
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$AJAR" \
  -d "$OUT/classes" $(find "$SRC/src" "$OUT/gen" -name '*.java')
# 4) dex
"$BT/d8" --release --min-api 24 --lib "$AJAR" --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')
# 5) dex'i apk'ya ekle
cp "$OUT/base.apk" "$OUT/unaligned.apk"
(cd "$OUT/dex" && zip -q "$OUT/unaligned.apk" classes.dex)
# 6) hizala + imzala
"$BT/zipalign" -f 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"

KS="$ROOT/android/florexia-release.jks"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -v -keystore "$KS" -alias florexia -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass florexia2026 -keypass florexia2026 \
    -dname "CN=Florexia, OU=Florexia, O=Florexia, L=, ST=, C=TR" >/dev/null 2>&1
  echo "Yeni imza anahtarı üretildi: $KS (güncellemeler için saklayın!)"
fi

APK="$DIST/Florexia.apk"
"$BT/apksigner" sign --ks "$KS" --ks-key-alias florexia \
  --ks-pass pass:florexia2026 --key-pass pass:florexia2026 \
  --out "$APK" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose "$APK" | head -4
"$BT/aapt2" dump badging "$APK" | grep -E "^package:|application-label:|launchable-activity:" | head -5
ls -lh "$APK"
