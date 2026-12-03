# Bookbinder

Desktop app (macOS and Windows) that bundles a folder of mp3 files into a single `.m4b` audiobook with chapters, cover art and metadata.

Status: under development.

## Run in development

```bash
npm install
npm run tauri dev
```

## Building from source

The app embeds FFmpeg/FFprobe (LGPL-only builds) as Tauri sidecars. They are not stored in git. **Fetch them before `cargo build`, `npm run tauri dev` or `npm run tauri build`; without them the build fails** (the sidecar files are missing).

macOS (builds a minimal FFmpeg 9.1 from source, needs Xcode Command Line Tools; minimum macOS 12):

```bash
./scripts/fetch-ffmpeg.sh                       # for this Mac's architecture
./scripts/fetch-ffmpeg.sh x86_64-apple-darwin   # cross-build for Intel
```

Windows (downloads the BtbN LGPL build and checks its SHA256):

```
powershell -ExecutionPolicy Bypass -File scripts\fetch-ffmpeg.ps1
```

Binaries land in `src-tauri/binaries/` as `ffmpeg-<target-triple>` and `ffprobe-<target-triple>`. Pass `--force` (`-Force` on Windows) to rebuild.

## FFmpeg license

FFmpeg is used under the LGPL v2.1 (no `--enable-gpl`, no `--enable-nonfree`).

- Source code: https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz
- macOS: built from that tarball; the exact `configure` parameters are in `scripts/fetch-ffmpeg.sh`.
- Windows: BtbN FFmpeg-Builds, LGPL variant (`ffmpeg-n9.1-latest-win64-lgpl-9.1`): https://github.com/BtbN/FFmpeg-Builds
