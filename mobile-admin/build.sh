set -eu
: "${TOOLS:?}" "${ANDROID_JAR:?}" "${ECJ:?}" "${KEYSTORE:?}" "${PASSFILE:?}"
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
mkdir "$d/classes"
java -jar "$ECJ" -1.8 -proc:none -bootclasspath "$ANDROID_JAR" -d "$d/classes" Main.java Vault.java Watch.java
"$TOOLS/d8" --min-api 26 --lib "$ANDROID_JAR" --output "$d" "$d"/classes/com/apnabaithak/admin/*.class
"$TOOLS/aapt" package -f -M AndroidManifest.xml -S res -A assets -I "$ANDROID_JAR" -F "$d/base.apk"
(cd "$d"; "$TOOLS/aapt" add base.apk classes.dex)
"$TOOLS/zipalign" -f 4 "$d/base.apk" "$d/ready.apk"
"$TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$PASSFILE" --out "$d/admin.apk" "$d/ready.apk"
"$TOOLS/apksigner" verify --verbose "$d/admin.apk"
cp "$d/admin.apk" ../admin/public/Baithak-Admin.apk
