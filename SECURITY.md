# Security policy

Please do not publish the details of a vulnerability in an issue. Open an issue that only says you found a security problem, and the maintainer will arrange a private way to receive the details.

Have ready the version, your operating system, the steps to reproduce it and, if possible, a small sample file without private data.

This is a project maintained by one person. Fixes go into the latest version of the `stable-build` branch.

## What matters most here

- Files written outside the folder the user chose, or existing files overwritten.
- Encrypted archives (`.ipz`) opened without the right password, or accepted after being altered.
- Any user content leaving the computer. The only download the app makes is the optional Whisper model, when the user asks for it.

## Known limits

- `zod`, used by the background removal library, has published denial-of-service advisories with no compatible fix. The app only passes it fixed settings, never file contents.
- `glob` and `minimatch`, used while creating archives, have similar advisories. The app does not accept search patterns from archives.
