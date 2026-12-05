# Bookbinder

Turn a folder of mp3 files into one audiobook file (`.m4b`) with chapters, a cover and a title, ready for your audiobook player.

[![Latest release](https://img.shields.io/github/v/release/olufwuy/bookbinder)](https://github.com/olufwuy/bookbinder/releases)

<p align="center">
  <img src="docs/screenshots/light.png" alt="Bookbinder in light theme" width="48%">
  <img src="docs/screenshots/dark.png" alt="Bookbinder in dark theme" width="48%">
</p>

## Features

- **Drag and drop a folder.** Drop the folder on the window, or click "Choose folder".
- **Files are sorted for you.** `1, 2, 10` comes out in the right order, not `1, 10, 2`.
- **Chapter list you can edit.** Drag chapters to reorder them, double-click a title to rename it, or remove a file from the book. Nothing is deleted from your disk.
- **Five sort options**: by name, natural by name, by track number, by modified date, by duration.
- **Book details.** Title, author, narrator, year, genre and description are filled in from the mp3 tags when they exist.
- **Cover.** Bookbinder finds a cover image in the folder (for example `cover.jpg`) or uses the cover inside the mp3. You can replace it with your own image.
- **Quality presets.** Compact, Standard (default, best for voice), High, or As in the source.
- **File name template.** For example `{author} - {title}`.
- **Warnings, not surprises.** Files that will not be added are listed in a yellow banner. Broken mp3 files are marked red, so you know what to fix before creating the book.
- **Cancel at any time** while the book is being created.
- **Light, dark or system theme.**
- **Languages**: English, Русский, Slovenščina.
- **Keyboard shortcuts**: `Cmd/Ctrl+O` open folder, `Cmd/Ctrl+,` settings, `Cmd/Ctrl+Enter` create book, `Delete` remove the selected chapter.

## Download and install

Go to the [Releases page](https://github.com/olufwuy/bookbinder/releases) and download the file for your computer.

### macOS (version 12 or newer)

Choose the file that matches your Mac's chip:

- **Apple Silicon (M1, M2, M3, M4 and later):** `Bookbinder_x.y.z_aarch64.dmg`
- **Intel:** `Bookbinder_x.y.z_x64.dmg`

Not sure which one you have? Click the Apple menu → **About This Mac**. If it says **Chip: Apple M…**, choose the Apple Silicon file. If it says **Processor: Intel…**, choose the Intel file.

1. Open the downloaded `.dmg` file.
2. Drag **Bookbinder** into the **Applications** folder.
3. Open Bookbinder from Applications. **The first time, macOS will block it**, see [First launch on macOS](#first-launch-on-macos) below.

### Windows (Windows 10 or 11, 64-bit)

1. Download `Bookbinder_x.y.z_x64-setup.exe`.
2. Double-click the file. The installer asks you to choose a language.
3. Follow the steps and open Bookbinder from the Start menu.

**The first time, Windows may show a blue "Windows protected your PC" window.** This is normal for apps that are not signed with a paid certificate. See [First launch on Windows](#first-launch-on-windows) below.

## First launch on macOS

Bookbinder is free and not signed by Apple's developer program, so macOS stops it the first time. **You only need to do this once.**

**macOS 15 (Sequoia) and newer:**

1. Open Bookbinder. macOS says it cannot verify the developer. Click **Done**.
2. Open **System Settings** → **Privacy & Security**.
3. Scroll down to the message about Bookbinder and click **Open Anyway**.
4. Enter your Mac password and confirm.

**macOS 12 to 14:**

1. In the **Applications** folder, **right-click** (or Control-click) Bookbinder.
2. Choose **Open**.
3. In the window that appears, click **Open** again.

## First launch on Windows

1. When Windows shows "Windows protected your PC", click **More info**.
2. Click **Run anyway**.

You only need to do this once.

## How to use

1. **Open the folder.** Drag the folder with your mp3 files onto Bookbinder, or click **Choose folder**.
2. **Check the list.** Files are sorted automatically. Drag the `≡` handle to change the order, double-click a chapter title to rename it, or click `✕` to leave a file out.
3. **Check the details.** Fill in the title and author, and change the cover if you want. If the folder has subfolders (for example `CD1` and `CD2`), Bookbinder asks whether to include them.
4. **Click "Create book".** Wait for the progress bar. Large books can take a few minutes.
5. **Click "Show in Finder" (macOS) or "Show in Explorer" (Windows)** to find your `.m4b` file. Open it in an audiobook player such as Apple Books, BookPlayer, VLC or Smart AudioBook Player.

By default, the new book is saved next to the source folder. You can change this in **Settings** (the gear icon).

## Troubleshooting

**"Bookbinder is damaged and can't be opened" (macOS)**
The download may be incomplete. Download the file again from the [Releases page](https://github.com/olufwuy/bookbinder/releases).

**A file is marked red and "Create book" is greyed out**
That mp3 file could not be read. Remove it from the book with `✕`, then create the book again.

**"The book cannot be saved to this folder" or "Not enough free space"**
Choose another folder in **Settings** → **Folder for finished books**, or free up some disk space.

**Something went wrong and you want to find out why**
Bookbinder keeps a log file with details of what happened.

1. Open **Settings** (gear icon) → **About** → click **Open logs folder**.
2. Open the newest log file in that folder with any text editor.
3. If you report a problem, attach that file to the issue. On the error screen you can also click **Copy details**.

Before you share a log, check that it does not contain anything private you do not want to share.

**Found a bug or want a feature?** [Open an issue](https://github.com/olufwuy/bookbinder/issues/new/choose).

## Building from source

This section is for developers.

### Prerequisites

- Node.js (LTS version) and npm
- Rust (install with [rustup](https://rustup.rs))
- macOS: Xcode Command Line Tools (`xcode-select --install`)
- Windows: Microsoft C++ Build Tools (Desktop development with C++) and WebView2

### Run in development

```bash
npm install
npm run tauri dev
```

### Build an installer

```bash
npm run tauri build
```

### FFmpeg binaries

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

### Tests

```bash
npm test
cd src-tauri && cargo test
```

## License

### Bookbinder

Bookbinder is released under the [MIT License](LICENSE). You can use, copy, change and share it freely, including for commercial purposes, as long as the license notice is kept.

### FFmpeg

Bookbinder bundles FFmpeg and FFprobe, used under the **LGPL v2.1** license. The builds are configured without `--enable-gpl` and without `--enable-nonfree`.

- Source code: https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz
- macOS: built from that tarball; the exact `configure` parameters are in `scripts/fetch-ffmpeg.sh`.
- Windows: BtbN FFmpeg-Builds, LGPL variant (`ffmpeg-n9.1-latest-win64-lgpl-9.1`): https://github.com/BtbN/FFmpeg-Builds

FFmpeg is a separate project with its own license. Its license text is available at https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html.
