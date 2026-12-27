# Changelog

## Unreleased

### Added
- Base64 tool: decode text into images and videos, and encode media as text.
- Manual choice of the spoken language for transcription.
- Layout that adapts to narrow windows, with an automated check.
- Open-source licenses, available from the setup window.

### Changed
- New name and icon: Aldha's Media Toolkit.
- Exports use a new file name instead of replacing an existing file.

### Security
- Updated `unzipper`: a crafted encrypted archive could write files outside the chosen folder.
- The downloaded Whisper model is checked against its published SHA-256.
- The app only opens `https` links, blocks in-window navigation and uses a stricter content policy when packaged.
