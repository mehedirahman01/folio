#!/bin/sh
# Builds the Windows portable program and the Android app into OUT. Usage: tools/build_apps.sh OUT ANDROID_JAR KEYSTORE KEYSTORE_PASSWORD_FILE
# Needs Go with go-winres (GO_WINRES), a JDK and, from Ubuntu: aapt apksigner zipalign dalvik-exchange.
# ANDROID_JAR: the platform classes and resources, for example org.robolectric:android-all from Maven Central.
# Android only installs updates signed with the same key: keep the keystore, and never publish it.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd); mkdir -p "$1"; out=$(cd "$1" && pwd); jar=$(realpath "$2"); key=$(realpath "$3"); pass=$(realpath "$4"); work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cp -r "$root/apps/windows" "$work/windows"; cd "$work/windows"; go test ./...; "${GO_WINRES:-go-winres}" make --arch amd64
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui" -o "$out/Folio.exe" .
cd "$root/apps/android"; mkdir "$work/gen" "$work/classes"
aapt package -f -m -J "$work/gen" -S res -M AndroidManifest.xml -I "$jar" -F "$work/app.apk"
javac -nowarn -Xlint:-options --release 8 -cp "$jar" -d "$work/classes" $(find src "$work/gen" -name '*.java')
dalvik-exchange --dex --min-sdk-version=23 --output="$work/classes.dex" "$work/classes"
cd "$work"; aapt add app.apk classes.dex >/dev/null; zipalign -f 4 app.apk aligned.apk
apksigner sign --ks "$key" --ks-pass "file:$pass" --min-sdk-version 23 --out "$out/Folio.apk" aligned.apk
apksigner verify --print-certs --min-sdk-version 23 "$out/Folio.apk"; rm -f "$out/Folio.apk.idsig"; ls -l "$out"
