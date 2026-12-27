# Aldha's Media Toolkit

[English](README.md) · [Español](README.es.md)

Aldha's Media Toolkit is a desktop app for preparing images, GIFs, videos, and audio, plus creating password-protected archives. It is built with Electron, React, TypeScript, Sharp, and FFmpeg.

> **Project status:** active development. This README describes the current implementation; some workflows still need hands-on validation before release.

> **License:** the project is free/libre software under the GNU Affero General Public License v3.0 only (AGPL-3.0-only). Public binary distribution still depends on completing the third-party source and notice obligations below.

## What the app can do

### Images

- Process multiple images in one batch.
- Resize to built-in or user-defined dimensions, including App Store, social media, and web presets.
- Choose the output format: automatic, JPG, PNG, WebP, or AVIF.
- Set image quality, filename patterns, and metadata removal.
- Choose a crop focus point or use Sharp's attention/entropy strategies. Fit the whole image over a blurred background when cropping is undesirable.
- Remove backgrounds with the bundled local AI model.

### GIFs

- Optimize existing GIFs by adjusting colors, dithering, looping, and compression effort.
- Create an animated GIF from two or more images; choose frame rate, width, and repeat behavior.
- Extract GIF frames as PNG or JPG.

### Video conversion

- Convert a complete video to MP4, WebM, or GIF.
- Choose a target layout: original proportions, vertical 9:16 for TikTok/Reels/Shorts, Instagram portrait or square, or YouTube landscape.
- For a target layout, either fill the frame and crop the edges or fit the whole video with black bars.
- Adjust bitrate, frame rate, output scale, and whether to keep the source audio.

### Video frames and transcript

- Open a video, play it in the app, and save a frame at a chosen interval as JPG or PNG. Extraction is limited to 300 frames per run.
- Transcribe speech locally with `whisper-cli` from whisper.cpp. Select an existing model or download the optional `ggml-small.bin` model from the app (about 466 MiB / 488 MB).
- Automatically detect the spoken language or turn detection off and choose it manually. Multilingual transcription requires a multilingual Whisper model; models named `.en` support English only.
- Follow timestamped transcript lines while the video plays; click a line or extracted frame to seek to that point.
- Copy the transcript, save it as TXT, or export subtitles as SRT.

The video is processed on this computer and is not uploaded for transcription. The optional Whisper model download requires an internet connection. **Transcription covers spoken audio; the app does not currently read text appearing inside video frames (OCR).**

### Audio

- Convert between MP3, AAC, WAV, OGG, and M4A.
- Choose bitrate and mono/stereo output; optionally even out volume.

### Encrypted archives (SecurePack)

- Create a password-protected `.ipz` archive from a folder, or decrypt and extract an existing archive.
- Preserve folder structure and choose image/video compression settings.
- Uses AES-256-GCM encryption. Keep the password: files cannot be recovered without it.

### Base64 text and media

- Paste multiple Base64 values, one per line, or load text files with one value each. Raw Base64 and data URLs are supported.
- If a `.txt` file actually contains raw image/video bytes, the app detects its media signature and converts it to Base64 before previewing; it does not rely on the filename extension.
- Detects PNG, JPG/JPEG, WebP, AVIF, and GIF images, plus MP4, MOV, M4V, WebM, MKV, and AVI videos.
- Preview an item, save it individually, or export the decoded batch while preserving the detected format.
- In the reverse direction, select image or video files and export one `.txt` file per source, with raw Base64 or a `data:` URL header. This matches the plain-text Base64 workflow used by APIs and other tools.
- Encoding and decoding run locally. Each source is limited to 50 MiB; a batch can contain up to 50 items and 90 MiB total.

### Interface

- English and Spanish interface; the initial language follows the operating system and can be changed in the title bar.
- Drag and drop supported files into the current tool, or use the file picker.
- In image and video crop editors, drag the preview to reposition the crop; horizontal and vertical sliders offer keyboard-accessible fine control.
- The controls panel can be resized with the pointer or keyboard.

## Supported input files

| Tool | Input formats |
| --- | --- |
| Images | PNG, JPG/JPEG, WebP, AVIF |
| GIF tools | GIF; GIF creation also accepts PNG, JPG/JPEG, and WebP images |
| Video conversion | MP4, WebM, MOV, MKV |
| Frame extraction and transcription | MP4, WebM, MOV, MKV, M4V |
| Audio | MP3, AAC, WAV, OGG, M4A |
| Base64 text and media | Images: PNG/JPG/WebP/AVIF/GIF; videos: MP4/MOV/M4V/WebM/MKV/AVI; Base64 text, data URLs, or raw media files mislabeled as text |
| SecurePack | A folder to archive, or an `.ipz` archive to extract |

## Typical workflow

1. Choose a tool from the top navigation.
2. Add files by dropping them into the workspace or using **Choose files**. SecurePack takes a folder or an `.ipz` archive.
3. Choose the output folder and set the options. Video conversion's platform preset controls the output proportions and dimensions; its crop/fit choice controls how the source fills that shape.
4. Review the settings and select **Export**. For video frames and transcription, use the dedicated buttons in the controls panel.

Image, video and audio exports use a new numbered filename when the preferred name already exists, so they do not replace earlier files. Failed outputs are removed when the app can clean them up.

GIF frame extraction also uses new names when files already exist. SecurePack refuses to replace an existing archive, requires the archive to be saved outside the source folder, and requires an empty destination folder when extracting.
5. For Base64, either decode pasted/loaded text into its detected media format, or select images/videos to export Base64 `.txt` files.

## Development

Requirements: Node.js/npm and the dependencies in `package-lock.json`.

```bash
npm ci
npm run typecheck
npm run dev
```

`npm run typecheck` checks renderer/shared code and Electron main/preload code without emitting files. Run `npm test` for automated tests using generated temporary media. FFmpeg and FFprobe are required for the GIF, audio and video tests; if unavailable those tests are reported as skipped. The tests exercise image and media processing, Base64, transcript formatting and encrypted archive creation and extraction for a non-media file. They do not yet cover media optimization in archives. Use the manual checklist below when checking a development build.

On macOS, `ALDHA_TEST_REAL_MODELS=1 npm test` also runs slower integration checks with the installed background-removal model and local Whisper executable/model. The speech fixture uses the macOS `say` command and requires FFmpeg. These checks validate that the pipeline produces output; they do not establish the quality of every transcription or background removal.

With `npm run dev` already running, run `npm run test:ui` in another terminal for two isolated Electron checks: navigation, setup and language, and a responsive check that opens every tool at eight window sizes in both languages and fails when a control is cut off, covered or unreachable. They open separate windows with a temporary user profile; they do not test native file dialogs or complete exports.

### Architecture

- `src/main/` contains Electron's main process, IPC handlers, file access, and media processing.
- `src/preload/` exposes the limited renderer API through Electron's preload boundary.
- `src/renderer/` contains the React interface, feature state, and user interactions.
- `src/shared/` contains types and shared presets/utilities.
- `site/` contains the bilingual static product landing page.

Keep filesystem access and long-running media work in the main process. Renderer features should use the preload API rather than access Node.js or the filesystem directly.

## Manual QA checklist

- [ ] Switch between English and Spanish; verify the choice remains after restarting the app.
- [ ] Add, resize, and export an image; try a custom size, crop focus, and background removal.
- [ ] Create a GIF from mixed image formats, optimize a GIF, and extract its frames.
- [ ] Convert a video using original and social-media layouts; compare crop and fit behavior, drag the preview to reposition the crop, and try MP4, WebM, and GIF output.
- [ ] Extract video frames at an interval, play the source, and seek by selecting a frame.
- [ ] Set up whisper.cpp and a model; transcribe speech, seek from transcript lines, copy the transcript, and save TXT/SRT.
- [ ] Convert an audio file with different formats/channels and volume normalization.
- [ ] Create and extract a SecurePack archive; confirm a wrong password is rejected.
- [ ] In Base64, load Base64 text and `.txt` files containing raw image/video bytes; also try encoding media to text. Do not add private samples to the repository.
- [ ] Use keyboard navigation for module tabs, resize the controls panel, and check focus indicators and accessible names.

## Current limitations

- Reposition video crops by dragging the preview after choosing a target layout and **Fill frame**. The app does not yet let you mark an in/out range to export only a segment; it exports the full video.
- The transcription tool does not recognize text inside video images (OCR).
- Transcription needs a compatible `whisper-cli` executable and a local model; they are not included in the installer.
- Automated tests do not yet cover every feature or the Electron interface.

## Build and platform support

For release artifacts, use the project script rather than calling Electron Builder directly:

```bash
./build_release.sh --help
./build_release.sh --mac-arm64
```

The release script currently targets macOS arm64. It packages a locally built FFmpeg/FFprobe runtime and does not change the app version or remove earlier artifacts. ZIP is the default; `--format dmg` is optional and may require Electron Builder's DMG helper. A macOS arm64 ZIP was generated and its checksum verified during the 1.1.0 review.

The current release script supports macOS arm64 only. Windows x64 and Linux x64 targets are declared in `package.json`, but they are not ready to distribute: this checkout has no staged Windows or Linux FFmpeg/FFprobe runtimes or platform-specific staging scripts. Build those targets on native runners so Sharp and other native dependencies match the target OS. macOS Intel and universal builds are not configured.

To sign macOS with a Developer ID Application identity available in Keychain:

```bash
./build_release.sh --mac-arm64 --signed --identity "Name Surname (TEAM_ID)"
```

Signing is not notarization. A signed app still needs Apple's notarization workflow before distributing it without the usual Gatekeeper warning. Windows and Linux builds need their own packaging and bundled-media review.

### Release readiness

The repository does not yet have a public, validated installer release. Before publishing a downloadable build:

- Complete the manual QA checklist above on the target operating system.
- The project's source is licensed under AGPL-3.0-only. Bundled dependencies have their own terms; complete the source and notice obligations before distributing binaries.
- Review and satisfy source-code, attribution, and redistribution obligations for FFmpeg and other bundled components; see [LICENSING_REVIEW.md](LICENSING_REVIEW.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Sign and notarize macOS builds, then verify the final artifact and its SHA-256 checksum.
- For Windows and Linux, add and validate the matching media runtimes and packaging workflows before advertising support.

For GitHub distribution, publish source in the repository and attach tested platform packages plus SHA-256 checksums to a versioned GitHub Release. Do not commit generated installers or private test media to the source branch.

## Privacy and licensing notes

- Media conversion and background removal run locally. The background-removal model is bundled with the desktop app.
- Video transcription uses a local whisper.cpp executable and model. Downloading the model is optional; it is fetched from Hugging Face when requested.
- The release script builds a redistributable FFmpeg runtime without `--enable-nonfree`. Review the exact binary/source obligations before distribution.
- Copyright (C) 2026 Aldhair Vera. The project's source is licensed under [AGPL-3.0-only](LICENSE). Bundled components retain their own licenses. See [LICENSING_REVIEW.md](LICENSING_REVIEW.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Project references

- [Contributing](CONTRIBUTING.md), [security policy](SECURITY.md) and [changelog](CHANGELOG.md)
- [Landing page source and local preview](site/README.md)
- [License and distribution review](LICENSING_REVIEW.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
