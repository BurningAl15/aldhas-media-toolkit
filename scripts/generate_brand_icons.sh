#!/usr/bin/env bash

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

usage() {
  cat <<'EOF'
Generate Aldha's Media Toolkit icons from assets/brand/aldha-portrait-logo.png.

Usage:
  ./scripts/generate_brand_icons.sh
  ./scripts/generate_brand_icons.sh --help

This updates build/icon.png, build/icon.ico, build/icon.icns, and the portrait
logos used by the renderer and landing page. It does not change app versions.
Requires ImageMagick and Python 3.
EOF
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
  usage
  exit 0
fi
if (($#)); then
  usage >&2
  exit 2
fi

for tool in magick; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Required icon tool is missing: $tool" >&2
    exit 1
  fi
done
for tool in python3; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "macOS icon generation requires: $tool" >&2
    exit 1
  fi
done

SOURCE="$PROJECT_DIR/assets/brand/aldha-portrait-logo.png"
magick -background none "$SOURCE" -resize 1024x1024 "build/icon.png"
magick "build/icon.png" -define icon:auto-resize=256,128,64,48,32,16 "build/icon.ico"
magick "$SOURCE" -strip -resize 128x128 "src/renderer/public/aldha-portrait-logo.png"
cp "$SOURCE" "site/aldha-portrait-logo.png"

ICONSET="$PROJECT_DIR/build/brand.iconset"
rm -rf "$ICONSET"
mkdir -p "$ICONSET"
for size in 16 32 64 128 256 512 1024; do
  magick "build/icon.png" -strip -resize "${size}x${size}" "PNG32:$ICONSET/icon_${size}x${size}.png"
done
cp "$ICONSET/icon_32x32.png" "$ICONSET/icon_16x16@2x.png"
cp "$ICONSET/icon_64x64.png" "$ICONSET/icon_32x32@2x.png"
cp "$ICONSET/icon_256x256.png" "$ICONSET/icon_128x128@2x.png"
cp "$ICONSET/icon_512x512.png" "$ICONSET/icon_256x256@2x.png"
cp "$ICONSET/icon_1024x1024.png" "$ICONSET/icon_512x512@2x.png"
python3 scripts/package_icns.py "$ICONSET" "build/icon.icns"
rm -rf "$ICONSET"

echo "Generated platform icons and copied the shared portrait logo."
