#!/bin/bash
# 把“一起听”做成可以双击打开的 App：./build.sh        做好放在 build/一起听.app
#                                     ./build.sh zip    再压一个能发给别人的包：build/Listen-Together.zip
# 要先装 Xcode 命令行工具：xcode-select --install
set -euo pipefail
cd "$(dirname "$0")"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
A="$T/一起听.app"; mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources" "$A/Contents/Helpers" "$T/icon.iconset"

compile() {                                       # 苹果芯片和英特尔芯片各编一份，合在一起：compile 出哪 源文件…
  local out="$1"; shift; local a
  for a in arm64 x86_64; do swiftc -O -swift-version 5 -target "$a-apple-macos14.4" -o "$T/$(basename "$out").$a" "$@" & done
  wait %1 && wait %2
  lipo -create "$T/$(basename "$out")".{arm64,x86_64} -output "$out"
}

for s in 16 32 128 256 512; do
  sips -z $s $s icon.png --out "$T/icon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) icon.png --out "$T/icon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$T/icon.iconset" -o "$A/Contents/Resources/icon.icns"

R="$A/Contents/Helpers/一起听：读 ChatGPT.app"
# 这个小程序的代码没变，就接着用上次做好的那一个：系统只认那一个，重做一次，“辅助功能”就要重新打开一次
old="build/一起听.app/Contents/Helpers/一起听：读 ChatGPT.app"; mark=$(cat Reader/* icon.png | shasum | cut -d' ' -f1)
if [ "$(cat build/.reader 2>/dev/null)" = "$mark" ] && codesign --verify --strict "$old" 2>/dev/null; then ditto "$old" "$R"
else
  mkdir -p "$R/Contents/MacOS" "$R/Contents/Resources"
  compile "$R/Contents/MacOS/reader" Reader/*.swift
  cp Reader/Info.plist "$R/Contents/"; cp "$A/Contents/Resources/icon.icns" "$R/Contents/Resources/"
  codesign --force --sign - "$R"
fi

compile "$A/Contents/MacOS/yiqiting" App/*.swift
cp App/Info.plist "$A/Contents/"; cp App/folk.mlmodel "$A/Contents/Resources/"; cp -R web "$A/Contents/Resources/web"
codesign --force --sign - "$A"                    # 没有花钱买开发者证书，所以第一次打开要在系统设置里点“仍要打开”
codesign --verify --deep --strict "$A"

mkdir -p build; rm -rf "build/一起听.app"; mv "$A" build/; echo "$mark" > build/.reader
echo "做好了：build/一起听.app（$(du -sh "build/一起听.app" | cut -f1 | tr -d ' ')）"
if [ "${1:-}" = zip ]; then rm -f build/Listen-Together.zip; ditto -c -k --keepParent "build/一起听.app" build/Listen-Together.zip; echo "也压好了：build/Listen-Together.zip（$(du -h build/Listen-Together.zip | cut -f1 | tr -d ' ')）"; fi
