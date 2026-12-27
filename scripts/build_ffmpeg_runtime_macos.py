#!/usr/bin/env python3
"""Stage a relocatable, redistributable Homebrew FFmpeg runtime for macOS."""

from __future__ import annotations

import argparse
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from collections import deque


SYSTEM_PREFIXES = ("/System/Library/", "/usr/lib/")
LICENSE_PREFIXES = ("license", "copying", "copyright", "notice", "patent")


def run(command: list[str], *, capture: bool = True) -> str:
    result = subprocess.run(
        command,
        check=True,
        text=True,
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.STDOUT if capture else None,
    )
    return result.stdout or ""


def dependencies(binary: Path) -> list[str]:
    output = run(["otool", "-L", str(binary)])
    return [
        line.strip().split(" (compatibility", 1)[0]
        for line in output.splitlines()[1:]
        if line.strip()
    ]


def runtime_paths(binary: Path) -> list[str]:
    output = run(["otool", "-l", str(binary)])
    lines = output.splitlines()
    paths: list[str] = []
    for index, line in enumerate(lines):
        if line.strip() != "cmd LC_RPATH":
            continue
        for candidate in lines[index + 1 : index + 5]:
            match = re.match(r"\s*path\s+(.+?)\s+\(offset", candidate)
            if match:
                paths.append(match.group(1))
                break
    return paths


def resolve_dependency(load_name: str, owner: Path, executable: Path) -> Path:
    if load_name.startswith(SYSTEM_PREFIXES):
        raise ValueError(f"System dependency should not be resolved: {load_name}")

    candidates: list[Path] = []
    if load_name.startswith("@loader_path/"):
        candidates.append(owner.parent / load_name.removeprefix("@loader_path/"))
    elif load_name.startswith("@executable_path/"):
        candidates.append(executable.parent / load_name.removeprefix("@executable_path/"))
    elif load_name.startswith("@rpath/"):
        suffix = load_name.removeprefix("@rpath/")
        for runtime_path in runtime_paths(owner):
            expanded = runtime_path.replace("@loader_path", str(owner.parent))
            expanded = expanded.replace("@executable_path", str(executable.parent))
            if not expanded.startswith("@"):
                candidates.append(Path(expanded) / suffix)
    elif load_name.startswith("/"):
        candidates.append(Path(load_name))

    for candidate in candidates:
        if candidate.exists():
            resolved = candidate.resolve()
            if resolved.is_file():
                return resolved
    searched = ", ".join(str(candidate) for candidate in candidates) or "no known search path"
    raise FileNotFoundError(f"Cannot resolve {load_name!r} from {owner}; searched {searched}")


def is_system(load_name: str) -> bool:
    return load_name.startswith(SYSTEM_PREFIXES)


def brew_value(*arguments: str) -> str:
    return run(["brew", *arguments]).strip()


def copy_license_files(formula_roots: set[Path], output: Path) -> list[str]:
    copied: list[str] = []
    licenses_dir = output / "licenses"
    licenses_dir.mkdir(parents=True, exist_ok=True)
    for formula_root in sorted(formula_roots):
        formula_name = formula_root.parent.name
        version = formula_root.name
        candidates: set[Path] = set()
        for search_root in (formula_root, formula_root / "share" / "doc", formula_root / "share" / "licenses"):
            if not search_root.is_dir():
                continue
            for item in search_root.rglob("*"):
                if not item.is_file() or len(item.relative_to(search_root).parts) > 3:
                    continue
                if item.name.lower().startswith(LICENSE_PREFIXES):
                    candidates.add(item)
        for item in sorted(candidates):
            destination = licenses_dir / f"{formula_name}-{version}-{item.name}"
            shutil.copy2(item, destination)
            copied.append(destination.name)
    return copied


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("build/ffmpeg/darwin-arm64"),
        help="output runtime folder (default: build/ffmpeg/darwin-arm64)",
    )
    parser.add_argument("--ffmpeg-prefix", help="Homebrew ffmpeg prefix; defaults to `brew --prefix ffmpeg`")
    args = parser.parse_args()

    if sys.platform != "darwin":
        raise SystemExit("This runtime bundler currently supports macOS hosts only.")
    if os.uname().machine not in ("arm64", "x86_64"):
        raise SystemExit(f"Unsupported macOS architecture: {os.uname().machine}")

    prefix = Path(args.ffmpeg_prefix or brew_value("--prefix", "ffmpeg")).resolve()
    source_bin = prefix / "bin"
    source_ffmpeg = source_bin / "ffmpeg"
    source_ffprobe = source_bin / "ffprobe"
    if not source_ffmpeg.is_file() or not source_ffprobe.is_file():
        raise SystemExit(f"Homebrew FFmpeg/FFprobe binaries are missing under {source_bin}.")

    version = run([str(source_ffmpeg), "-version"])
    build_conf = run([str(source_ffmpeg), "-buildconf"])
    license_text = run([str(source_ffmpeg), "-L"])
    encoders = run([str(source_ffmpeg), "-hide_banner", "-encoders"])
    if "--enable-nonfree" in build_conf or "nonfree parts compiled in" in license_text.lower():
        raise SystemExit("Refusing to bundle FFmpeg: its build contains --enable-nonfree.")
    if (
        "GNU General Public License" not in license_text
        or "either version 3" not in license_text
        or "--enable-gpl" not in build_conf
        or "--enable-version3" not in build_conf
    ):
        raise SystemExit("Expected a redistributable GPLv3 FFmpeg build; inspect ffmpeg -L before packaging.")
    for required in ("libx264", "libvpx-vp9", "libmp3lame", " vorbis ", " aac "):
        if required not in encoders:
            raise SystemExit(f"Required Aldha's Media Toolkit encoder is missing from this FFmpeg build: {required.strip()}")

    output = args.output.resolve()
    if output.exists():
        shutil.rmtree(output)
    bin_dir = output / "bin"
    lib_dir = output / "lib"
    bin_dir.mkdir(parents=True)
    lib_dir.mkdir(parents=True)
    staged_bins = {
        "ffmpeg": bin_dir / "ffmpeg",
        "ffprobe": bin_dir / "ffprobe",
    }
    shutil.copy2(source_ffmpeg, staged_bins["ffmpeg"])
    shutil.copy2(source_ffprobe, staged_bins["ffprobe"])
    for binary in staged_bins.values():
        binary.chmod(0o755)

    source_by_load_name: dict[str, Path] = {}
    queue: deque[tuple[Path, Path]] = deque(
        (source, target) for source, target in zip((source_ffmpeg, source_ffprobe), staged_bins.values())
    )
    visited: set[Path] = set()
    executable_for = {
        source_ffmpeg.resolve(): source_ffmpeg.resolve(),
        source_ffprobe.resolve(): source_ffprobe.resolve(),
    }
    while queue:
        owner, _staged_owner = queue.popleft()
        owner = owner.resolve()
        if owner in visited:
            continue
        visited.add(owner)
        executable = executable_for.get(owner, source_ffmpeg.resolve())
        for load_name in dependencies(owner):
            if is_system(load_name):
                continue
            source = resolve_dependency(load_name, owner, executable)
            basename = Path(load_name).name
            previous = source_by_load_name.get(basename)
            if previous is not None and previous != source:
                raise SystemExit(f"Conflicting dylib name {basename}: {previous} and {source}")
            source_by_load_name[basename] = source
            queue.append((source, lib_dir / basename))

    cellar = Path(brew_value("--cellar")).resolve()
    formula_roots: set[Path] = set()
    formula_versions: dict[str, str] = {}
    for basename, source in sorted(source_by_load_name.items()):
        target = lib_dir / basename
        if not target.exists():
            shutil.copy2(source, target)
            target.chmod(0o755)
        try:
            relative = source.relative_to(cellar)
            formula, formula_version = relative.parts[:2]
            formula_root = cellar / formula / formula_version
            formula_roots.add(formula_root)
            formula_versions[formula] = formula_version
        except (ValueError, IndexError):
            pass

    ffmpeg_root = prefix.resolve()
    formula_roots.add(ffmpeg_root)
    formula_versions["ffmpeg"] = ffmpeg_root.name

    # Keep the exact Homebrew build recipes next to the runtime. They record
    # upstream source URLs, revisions, hashes, and Homebrew build options.
    recipes_dir = output / "source-formulas"
    recipes_dir.mkdir(parents=True, exist_ok=True)
    recipe_status: list[str] = []
    for formula, formula_version in sorted(formula_versions.items()):
        # The installed keg keeps the recipe that built it; `brew cat` would show
        # today's recipe and fails when the Homebrew tap is not cloned locally.
        installed_recipe = cellar / formula / formula_version / ".brew" / f"{formula}.rb"
        if not installed_recipe.is_file():
            raise SystemExit(f"Missing build recipe for {formula} {formula_version}: {installed_recipe}")
        recipe = installed_recipe.read_text(encoding="utf-8").strip()
        (recipes_dir / f"{formula}.rb").write_text(recipe + "\n", encoding="utf-8")
        recipe_status.append(f"- {formula} {formula_version}: source URL/revision/checksum recorded in {formula}.rb.")

    (output / "SOURCE-CODE-AVAILABILITY.txt").write_text(
        "Source-code availability for the bundled FFmpeg runtime\n\n"
        "The bundled FFmpeg/FFprobe and dylibs are built from the Homebrew formula versions below. "
        "Their formula files are included in ./source-formulas and record the corresponding upstream "
        "source URLs, revisions, checksums, and build steps. FFmpeg's exact configure line and binary "
        "version are in BUILD-CONFIG.txt. These formula files are build recipes; they are not a copy "
        "of the upstream source archives. A public release must keep the corresponding source archives "
        "available under the applicable licenses.\n\n"
        + "\n".join(recipe_status)
        + "\n",
        encoding="utf-8",
    )

    # Rewrite Homebrew-only load paths so the app carries every non-system dylib.
    for executable in staged_bins.values():
        for load_name in dependencies(source_ffmpeg if executable.name == "ffmpeg" else source_ffprobe):
            if is_system(load_name):
                continue
            basename = Path(load_name).name
            replacement = f"@executable_path/../lib/{basename}"
            run(["install_name_tool", "-change", load_name, replacement, str(executable)])

    for library in sorted(lib_dir.glob("*.dylib")):
        # Dylib IDs and all non-system dependencies become relative to this directory.
        run(["install_name_tool", "-id", f"@rpath/{library.name}", str(library)])
        for load_name in dependencies(source_by_load_name[library.name]):
            if is_system(load_name):
                continue
            basename = Path(load_name).name
            if basename not in source_by_load_name:
                raise SystemExit(f"Unbundled dependency {load_name} required by {library.name}")
            run(["install_name_tool", "-change", load_name, f"@loader_path/{basename}", str(library)])

    # install_name_tool invalidates the Homebrew ad-hoc signatures. Re-sign the
    # relocated dylibs first, then the executables that load them.
    for macho in [*sorted(lib_dir.glob("*.dylib")), *staged_bins.values()]:
        run(["codesign", "--force", "--sign", "-", "--timestamp=none", str(macho)])
        run(["codesign", "--verify", "--strict", str(macho)])

    copied_licenses = copy_license_files(formula_roots, output)
    (output / "BUILD-CONFIG.txt").write_text(
        "Aldha's Media Toolkit macOS FFmpeg runtime\n"
        f"Architecture: {os.uname().machine}\n\n"
        "FFmpeg version:\n"
        f"{version.strip()}\n\n"
        "FFmpeg build configuration:\n"
        f"{build_conf.strip()}\n\n"
        "FFmpeg license declaration:\n"
        f"{license_text.strip()}\n\n"
        "Bundled Homebrew formula versions:\n"
        + "".join(f"- {name} {formula_version}\n" for name, formula_version in sorted(formula_versions.items()))
        + "\nBundled dylibs:\n"
        + "".join(f"- {library.name}\n" for library in sorted(lib_dir.glob("*.dylib")))
        + "\nLicense files copied into ./licenses:\n"
        + "".join(f"- {name}\n" for name in copied_licenses)
        + "\nSource code and exact build-source archives must accompany any public release. "
        "See THIRD_PARTY_NOTICES.md in the app bundle and LICENSING_REVIEW.md in the repository.\n",
        encoding="utf-8",
    )

    # Confirm the staged executables no longer depend on Homebrew paths.
    for staged in [*staged_bins.values(), *sorted(lib_dir.glob("*.dylib"))]:
        load_list = run(["otool", "-L", str(staged)])
        if "/opt/homebrew/" in load_list or "/usr/local/Cellar/" in load_list:
            raise SystemExit(f"Homebrew path remains in {staged}:\n{load_list}")
    for binary in staged_bins.values():
        run([str(binary), "-version"])
    print(f"Staged redistributable FFmpeg/FFprobe runtime: {output}")
    print(f"Bundled {len(source_by_load_name)} non-system dylibs and {len(copied_licenses)} license files.")
    print("Build flags contain no --enable-nonfree; binaries report GPLv3.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
