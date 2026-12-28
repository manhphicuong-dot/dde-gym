#!/bin/bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
MACOS_SRC="$ROOT_DIR/macos-app"
DIST_DIR="$ROOT_DIR/dist"
APP_NAME="Gym AI"
APP_BUNDLE="$DIST_DIR/$APP_NAME.app"
DMG_PATH="$DIST_DIR/GymAI-macOS.dmg"
ICONSET_DIR="$MACOS_SRC/AppIcon.iconset"

rm -rf "$APP_BUNDLE" "$ICONSET_DIR" "$DMG_PATH"
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources" "$ICONSET_DIR"

# 1. Generate 1024x1024 App Icon using Swift + CoreGraphics
cat > "$MACOS_SRC/make_icon.swift" <<'EOF'
import Cocoa

let size = CGSize(width: 1024, height: 1024)
let rep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: 1024,
    pixelsHigh: 1024,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
)!

NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)

let rect = CGRect(origin: .zero, size: size)
let path = NSBezierPath(roundedRect: rect.insetBy(dx: 48, dy: 48), xRadius: 210, yRadius: 210)

let grad = NSGradient(colors: [
    NSColor(red: 11/255, green: 15/255, blue: 23/255, alpha: 1),
    NSColor(red: 16/255, green: 42/255, blue: 52/255, alpha: 1),
    NSColor(red: 5/255, green: 150/255, blue: 105/255, alpha: 1)
])!
grad.draw(in: path, angle: -45)

// Border glow
NSColor(red: 16/255, green: 185/255, blue: 129/255, alpha: 0.65).setStroke()
path.lineWidth = 14
path.stroke()

// Dumbbell icon in center
NSColor.white.setFill()
let bar = NSBezierPath(roundedRect: CGRect(x: 270, y: 484, width: 484, height: 56), xRadius: 28, yRadius: 28)
bar.fill()

let plates: [CGRect] = [
    CGRect(x: 200, y: 360, width: 66, height: 304),
    CGRect(x: 280, y: 312, width: 76, height: 400),
    CGRect(x: 668, y: 312, width: 76, height: 400),
    CGRect(x: 758, y: 360, width: 66, height: 304)
]
for p in plates {
    NSBezierPath(roundedRect: p, xRadius: 24, yRadius: 24).fill()
}

// Emerald AI badge text
let attrs: [NSAttributedString.Key: Any] = [
    .font: NSFont.systemFont(ofSize: 120, weight: .black),
    .foregroundColor: NSColor(red: 52/255, green: 211/255, blue: 153/255, alpha: 1)
]
let title = NSAttributedString(string: "AI", attributes: attrs)
let tSize = title.size()
title.draw(at: NSPoint(x: (1024 - tSize.width) / 2, y: 140))

NSGraphicsContext.restoreGraphicsState()

if let png = rep.representation(using: .png, properties: [:]) {
    try png.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
}
EOF

swift "$MACOS_SRC/make_icon.swift" "$MACOS_SRC/icon_1024.png"
rm -f "$MACOS_SRC/make_icon.swift"

for s in 16 32 128 256 512; do
  sips -z $s $s "$MACOS_SRC/icon_1024.png" --out "$ICONSET_DIR/icon_${s}x${s}.png" >/dev/null
  s2=$((s * 2))
  sips -z $s2 $s2 "$MACOS_SRC/icon_1024.png" --out "$ICONSET_DIR/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET_DIR" -o "$APP_BUNDLE/Contents/Resources/AppIcon.icns"
rm -rf "$ICONSET_DIR" "$MACOS_SRC/icon_1024.png"

# 2. Bundle standalone Gym AI web app into Resources & Compile Swift App
python3 "$ROOT_DIR/build_web.py" >/dev/null
cp "$ROOT_DIR/index.html" "$APP_BUNDLE/Contents/Resources/index.html"
swiftc -O "$MACOS_SRC/main.swift" -o "$APP_BUNDLE/Contents/MacOS/GymAI" -framework Cocoa -framework WebKit

# 3. Create Info.plist
cat > "$APP_BUNDLE/Contents/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>vi</string>
  <key>CFBundleExecutable</key>
  <string>GymAI</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.kimtra.gymai</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Gym AI</string>
  <key>CFBundleDisplayName</key>
  <string>Gym AI</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsArbitraryLoads</key>
    <true/>
  </dict>
</dict>
</plist>
EOF

# 4. Ad-hoc sign the app bundle
codesign --force --deep --sign - "$APP_BUNDLE"

# 5. Build DMG installer with Applications symlink
DMG_STAGING="$DIST_DIR/.dmg_staging"
rm -rf "$DMG_STAGING"
mkdir -p "$DMG_STAGING"
cp -R "$APP_BUNDLE" "$DMG_STAGING/"
ln -s /Applications "$DMG_STAGING/Applications"

hdiutil create -volname "Gym AI" -srcfolder "$DMG_STAGING" -ov -format UDZO "$DMG_PATH" >/dev/null
rm -rf "$DMG_STAGING"

echo "Built successfully:"
ls -lh "$APP_BUNDLE" "$DMG_PATH"
