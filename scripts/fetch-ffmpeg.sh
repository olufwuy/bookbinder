#!/usr/bin/env bash
# Builds a minimal LGPL-only ffmpeg + ffprobe for macOS (DESIGN_DOC 6.4).
# Usage: scripts/fetch-ffmpeg.sh [aarch64-apple-darwin|x86_64-apple-darwin] [--force]
# Output: src-tauri/binaries/{ffmpeg,ffprobe}-<triple>
set -euo pipefail

FFMPEG_VERSION="9.1"
# sha256 of ffmpeg-9.1.tar.xz as downloaded from ffmpeg.org (pinned on first fetch).
FFMPEG_SHA256="1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433"
URL="https://ffmpeg.org/releases/ffmpeg-${FFMPEG_VERSION}.tar.xz"

[ "$(uname -s)" = "Darwin" ] || { echo "This script is for macOS; use fetch-ffmpeg.ps1 on Windows." >&2; exit 1; }

TRIPLE=""
FORCE=0
for arg in "$@"; do
  case "$arg" in
    --force) FORCE=1 ;;
    aarch64-apple-darwin|x86_64-apple-darwin) TRIPLE="$arg" ;;
    *) echo "Unknown argument: $arg" >&2; exit 1 ;;
  esac
done
if [ -z "$TRIPLE" ]; then
  case "$(uname -m)" in
    arm64) TRIPLE="aarch64-apple-darwin" ;;
    *) TRIPLE="x86_64-apple-darwin" ;;
  esac
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="$ROOT/src-tauri/binaries"
# Stamp includes the build config key, so changing flags/min macOS version triggers a rebuild.
MACOS_MIN="12.0"
STAMP_VALUE="$FFMPEG_VERSION-macos$MACOS_MIN-mux2"
STAMP="$OUT/.ffmpeg-$TRIPLE.version"
mkdir -p "$OUT"

if [ "$FORCE" = 0 ] && [ -x "$OUT/ffmpeg-$TRIPLE" ] && [ -x "$OUT/ffprobe-$TRIPLE" ] \
   && [ "$(cat "$STAMP" 2>/dev/null)" = "$STAMP_VALUE" ]; then
  echo "ffmpeg $FFMPEG_VERSION for $TRIPLE already present; use --force to rebuild."
  exit 0
fi

# Build outside the (iCloud) project folder.
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "Downloading $URL"
curl -fL --retry 3 -o "$WORK/ffmpeg.tar.xz" "$URL"
echo "$FFMPEG_SHA256  $WORK/ffmpeg.tar.xz" | shasum -a 256 -c -
tar -xJf "$WORK/ffmpeg.tar.xz" -C "$WORK"

export MACOSX_DEPLOYMENT_TARGET="$MACOS_MIN"
ARCH_FLAGS=(--extra-cflags="-mmacosx-version-min=$MACOS_MIN" --extra-ldflags="-mmacosx-version-min=$MACOS_MIN")
if [ "$TRIPLE" = "x86_64-apple-darwin" ] && [ "$(uname -m)" != "x86_64" ]; then
  ARCH_FLAGS+=(--arch=x86_64 --enable-cross-compile --cc="clang -arch x86_64")
elif [ "$TRIPLE" = "x86_64-apple-darwin" ]; then
  ARCH_FLAGS+=(--arch=x86_64)
else
  ARCH_FLAGS+=(--arch=arm64)
fi
# x86_64 asm is skipped: nasm is not required and the speech workload is light.
[ "$TRIPLE" = "x86_64-apple-darwin" ] && ARCH_FLAGS+=(--disable-x86asm)

BUILD="$WORK/build"
mkdir -p "$BUILD"
cd "$BUILD"
"$WORK/ffmpeg-$FFMPEG_VERSION/configure" \
  --prefix="$WORK/install" \
  "${ARCH_FLAGS[@]}" \
  --disable-everything --disable-doc --disable-ffplay --disable-network --disable-autodetect \
  --disable-debug --enable-static --disable-shared \
  --enable-audiotoolbox --enable-zlib \
  --enable-ffmpeg --enable-ffprobe \
  --enable-demuxer=mp3,concat,ffmetadata,image2,mov \
  --enable-decoder=mp3,mp3float,mjpeg,png,webp \
  --enable-encoder=aac,aac_at,mjpeg \
  --enable-muxer=mp4,ipod,mjpeg,image2 \
  --enable-parser=mpegaudio,mjpeg,png,webp \
  --enable-filter=aresample,aformat,anull,null,format,scale,abuffer,abuffersink,buffer,buffersink \
  --enable-protocol=file,pipe

make -j"$(sysctl -n hw.ncpu)"

strip -x ffmpeg ffprobe
cp ffmpeg "$OUT/ffmpeg-$TRIPLE"
cp ffprobe "$OUT/ffprobe-$TRIPLE"
chmod +x "$OUT/ffmpeg-$TRIPLE" "$OUT/ffprobe-$TRIPLE"

# Verification (x86_64 binaries on Apple Silicon need Rosetta to run).
FF="$OUT/ffmpeg-$TRIPLE"
FP="$OUT/ffprobe-$TRIPLE"
bad() { echo "ERROR: $1" >&2; rm -f "$FF" "$FP" "$STAMP"; exit 1; }
if "$FF" -version >/dev/null 2>&1; then
  LIC="$("$FF" -L 2>&1)"
  CONF="$("$FF" -version 2>&1)"
  # "GNU General Public" does not match "GNU Lesser General Public"; the phrase may wrap before "License".
  echo "$LIC" | grep -q "Lesser General Public" || bad "license output is not LGPL"
  ! echo "$LIC" | grep -q "GNU General Public" || bad "license output is GPL"
  ! echo "$CONF" | grep -Eq -- '--enable-(gpl|nonfree)' || bad "build is not LGPL-only"
  ENC="$("$FF" -hide_banner -encoders 2>&1)"
  for e in aac aac_at mjpeg; do
    echo "$ENC" | grep -Eq "^ [A-Z.]+ $e " || bad "encoder $e missing"
  done
  "$FP" -version >/dev/null || bad "ffprobe cannot run"
  echo "OK: $("$FF" -version | head -1)"
else
  # Cannot execute (e.g. x86_64 without Rosetta): check the embedded configuration string instead.
  for f in "$FF" "$FP"; do
    ! strings "$f" | grep -Eq -- '--enable-(gpl|nonfree)' || bad "build is not LGPL-only"
  done
  echo "Warning: $FF cannot be executed here; only checked configuration via strings." >&2
fi
echo "$STAMP_VALUE" > "$STAMP"
