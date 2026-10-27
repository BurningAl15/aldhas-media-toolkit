#!/usr/bin/env bash

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

usage() {
  cat <<'EOF'
Build a macOS arm64 Image Prep release with a bundled, redistributable FFmpeg runtime.

Usage:
  ./build_release.sh [--mac-arm64] [--format zip|dmg]
  ./build_release.sh --help

This script does not change the app version or delete existing release artifacts.
It requires macOS arm64, Homebrew FFmpeg, Node.js, npm, Python 3, otool, install_name_tool, and ditto.
ZIP is created from the unpacked .app with macOS ditto and does not need an electron-builder download.
DMG format is also available but needs electron-builder's dmgbuild helper, which may require network access once.
EOF
}

FORMAT="zip"
while (($#)); do
  case "$1" in
    --help|-h)
      usage
      exit 0
      ;;
    --mac-arm64)
      shift
      ;;
    --format)
      if (($# < 2)); then
        echo "--format requires zip or dmg." >&2
        exit 2
      fi
      FORMAT="$2"
      shift 2
      ;;
    --format=*)
      FORMAT="${1#*=}"
      shift
      ;;
    *)
      usage >&2
      exit 2
      ;;
  esac
done

case "$FORMAT" in
  zip|dmg) ;;
  *)
    echo "Unsupported format: $FORMAT. Use zip or dmg." >&2
    exit 2
    ;;
esac

if [[ "$(uname -s)" != "Darwin" || "$(uname -m)" != "arm64" ]]; then
  echo "This release script currently supports macOS arm64 only." >&2
  exit 1
fi

for tool in brew node npm python3 otool install_name_tool ditto shasum; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Required build tool is missing: $tool" >&2
    exit 1
  fi
done

if [[ ! -d "$PROJECT_DIR/node_modules" ]]; then
  echo "Project dependencies are missing. Install them before building." >&2
  exit 1
fi

STAGED_RUNTIME="$PROJECT_DIR/build/ffmpeg/darwin-arm64"
RELEASE_DIR="release/redistributable-mac-arm64-$FORMAT-$(date -u +%Y%m%dT%H%M%SZ)"

python3 scripts/build_ffmpeg_runtime_macos.py --output "$STAGED_RUNTIME"
echo "Building Image Prep without changing package version..."
if [[ "$FORMAT" == "zip" ]]; then
  CSC_IDENTITY_AUTO_DISCOVERY=false npm run build -- \
    --mac \
    --arm64 \
    --dir \
    --publish never \
    --config.electronDist=node_modules/electron/dist \
    "--config.directories.output=$RELEASE_DIR"

  APP_PATH="$PROJECT_DIR/$RELEASE_DIR/mac-arm64/Image Prep.app"
  APP_VERSION="$(node -p "require('./package.json').version")"
  ZIP_PATH="$PROJECT_DIR/$RELEASE_DIR/Image Prep-$APP_VERSION-arm64-mac.zip"
  CHECKSUM_PATH="$ZIP_PATH.sha256"
  if [[ ! -d "$APP_PATH" ]]; then
    echo "Packaged app not found at: $APP_PATH" >&2
    exit 1
  fi
  ditto -c -k --sequesterRsrc --keepParent "$APP_PATH" "$ZIP_PATH"
  shasum -a 256 "$ZIP_PATH" > "$CHECKSUM_PATH"
else
  CSC_IDENTITY_AUTO_DISCOVERY=false npm run build -- \
    --mac dmg \
    --arm64 \
    --publish never \
    --config.electronDist=node_modules/electron/dist \
    "--config.directories.output=$RELEASE_DIR"
fi

echo ""
if [[ "$FORMAT" == "zip" ]]; then
  echo "Redistributable app ZIP candidate: $ZIP_PATH"
  echo "SHA-256: $CHECKSUM_PATH"
else
  echo "DMG candidate: $PROJECT_DIR/$RELEASE_DIR"
fi
echo "Check THIRD_PARTY_NOTICES.md and LICENSING_REVIEW.md before public distribution."
