# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-05

### Added

- Create an audiobook (`.m4b`) from a folder of mp3 files, with chapters, cover and metadata.
- Drag and drop a folder onto the window, or choose it with a button.
- Natural file sorting (`1, 2, 10`) and sort options: by name, by name (strict), by track number, by modified date, by duration, plus manual order and reverse order.
- Chapter list: drag to reorder (mouse and keyboard), double-click to rename, remove a file with an "Undo" option.
- Automatic book details (title, author, narrator, year, genre) from mp3 tags.
- Automatic cover search in the folder, or from the cover inside the mp3; replace the cover with your own image.
- Warnings for files that will not be added, and red marking for mp3 files that cannot be read.
- Question about including subfolders.
- Audio quality presets: Compact, Standard, High, and As in the source.
- Configurable file name template and chapter title source.
- Progress with time left while the book is created, with a cancel button.
- Prevent the computer from sleeping while a book is being created.
- Option to choose the folder for finished books.
- Light, dark and system themes.
- Interface languages: English, Русский, Slovenščina.
- Keyboard shortcuts for opening a folder, settings, creating a book and removing a chapter.
- Log files, with an "Open logs folder" button in Settings.
- Installers for macOS (`.dmg`, Apple Silicon and Intel) and Windows (`.exe` with language choice).

[Unreleased]: https://github.com/olufwuy/bookbinder/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/olufwuy/bookbinder/releases/tag/v0.1.0
