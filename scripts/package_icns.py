#!/usr/bin/env python3
"""Package standard PNG icon sizes into a macOS ICNS container."""

from __future__ import annotations

import struct
import sys
from pathlib import Path


CHUNKS = (
    (b"icp4", "icon_16x16.png", 16),
    (b"icp5", "icon_32x32.png", 32),
    (b"icp6", "icon_64x64.png", 64),
    (b"ic07", "icon_128x128.png", 128),
    (b"ic08", "icon_256x256.png", 256),
    (b"ic09", "icon_512x512.png", 512),
    (b"ic10", "icon_1024x1024.png", 1024),
)


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("Usage: package_icns.py ICONSET_DIRECTORY OUTPUT.icns")

    iconset = Path(sys.argv[1])
    output = Path(sys.argv[2])
    chunks: list[bytes] = []
    for chunk_type, filename, expected_size in CHUNKS:
        image = (iconset / filename).read_bytes()
        if not image.startswith(b"\x89PNG\r\n\x1a\n"):
            raise SystemExit(f"Not a PNG file: {iconset / filename}")
        width, height = struct.unpack(">II", image[16:24])
        if (width, height) != (expected_size, expected_size):
            raise SystemExit(
                f"Expected {expected_size}x{expected_size} for {filename}; got {width}x{height}"
            )
        chunks.append(chunk_type + struct.pack(">I", len(image) + 8) + image)

    body = b"".join(chunks)
    output.write_bytes(b"icns" + struct.pack(">I", len(body) + 8) + body)


if __name__ == "__main__":
    main()
