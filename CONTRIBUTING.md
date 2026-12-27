# Contributing

Bug reports, fixes, translations and test files you created yourself are welcome.

## Run it

You need Node.js 22 or later and npm. FFmpeg and FFprobe are needed for video, audio and GIF work; `whisper-cli` is only needed for transcription.

```bash
npm ci
npm run dev
```

## Before opening a pull request

```bash
npm run typecheck
npm test
npm run test:ui   # with "npm run dev" running in another terminal
```

- Open an issue first for large changes.
- Keep file access and heavy media work in `src/main`. The interface talks to it through `src/preload`.
- Processing stays on the user's computer. Do not add uploads, analytics or accounts.
- Add interface text in both English and Spanish (`src/renderer/src/i18n.ts`).
- Every option must stay reachable in a narrow window; `npm run test:ui` checks it.
- Do not commit private media, models or generated installers.
- If you add a dependency, say which license it uses. It must be compatible with AGPL-3.0.

Contributions are accepted under the project's license, AGPL-3.0-only.
