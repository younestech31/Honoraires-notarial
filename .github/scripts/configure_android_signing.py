#!/usr/bin/env python3
"""Configure generated Expo Gradle files to use a persistent Android release key."""
from __future__ import annotations

import argparse
import os
import re
from pathlib import Path


def find_block(source: str, name: str, start_at: int = 0) -> tuple[int, int, int]:
    """Return (opening-brace index, closing-brace index, line-start index)."""
    pattern = r"\b" + re.escape(name) + r"\s*\{"
    match = re.search(pattern, source[start_at:])
    if not match:
        raise ValueError(f"Could not find Gradle block: {name}")
    block_start = start_at + match.start()
    open_brace = start_at + match.end() - 1

    depth = 0
    quote: str | None = None
    escaped = False
    line_comment = False
    block_comment = False
    i = open_brace
    while i < len(source):
        char = source[i]
        nxt = source[i + 1] if i + 1 < len(source) else ""

        if line_comment:
            if char == "\n":
                line_comment = False
        elif block_comment:
            if char == "*" and nxt == "/":
                block_comment = False
                i += 1
        elif quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
        elif char == "/" and nxt == "/":
            line_comment = True
            i += 1
        elif char == "/" and nxt == "*":
            block_comment = True
            i += 1
        elif char in ("'", '"'):
            quote = char
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                line_start = source.rfind("\n", 0, block_start) + 1
                return open_brace, i, line_start
        i += 1

    raise ValueError(f"Unclosed Gradle block: {name}")


def configure_gradle(source: str, version_code: int) -> str:
    if version_code < 2 or version_code > 2_100_000_000:
        raise ValueError("Android versionCode must be between 2 and 2,100,000,000")

    default_open, default_close, _ = find_block(source, "defaultConfig")
    default_block = source[default_open + 1 : default_close]
    updated_default, count = re.subn(
        r"(\bversionCode\s+)\d+\b",
        rf"\g<1>{version_code}",
        default_block,
        count=1,
    )
    if count != 1:
        raise ValueError("Expected exactly one numeric versionCode in defaultConfig")
    source = source[: default_open + 1] + updated_default + source[default_close:]

    signing_open, signing_close, signing_line = find_block(source, "signingConfigs")
    signing_block = source[signing_open + 1 : signing_close]
    if not re.search(r"\brelease\s*\{", signing_block):
        indent_match = re.match(r"[ \t]*", source[signing_line:])
        base_indent = indent_match.group(0) if indent_match else ""
        inner = base_indent + "    "
        release_config = (
            "\n"
            f"{inner}release {{\n"
            f'{inner}    storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))\n'
            f'{inner}    storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")\n'
            f'{inner}    keyAlias System.getenv("ANDROID_KEY_ALIAS")\n'
            f'{inner}    keyPassword System.getenv("ANDROID_KEY_PASSWORD")\n'
            f"{inner}}}\n"
        )
        source = source[: signing_open + 1] + release_config + source[signing_open + 1 :]

    build_open, build_close, _ = find_block(source, "buildTypes")
    build_block = source[build_open + 1 : build_close]
    release_open, release_close, _ = find_block(build_block, "release")
    release_block = build_block[release_open:release_close + 1]
    release_block_new, replacements = re.subn(
        r"signingConfig\s+signingConfigs\.[A-Za-z_][A-Za-z0-9_]*",
        "signingConfig signingConfigs.release",
        release_block,
        count=1,
    )
    if replacements == 0:
        release_block_new = release_block[:-1] + "\n            signingConfig signingConfigs.release\n        }"
    build_block_new = build_block[:release_open] + release_block_new + build_block[release_close + 1 :]
    source = source[: build_open + 1] + build_block_new + source[build_close:]

    if "ANDROID_KEYSTORE_PATH" not in source or "signingConfig signingConfigs.release" not in source:
        raise ValueError("Failed to configure persistent Android release signing")
    return source


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("gradle_file", type=Path)
    parser.add_argument("--version-code", type=int, default=int(os.environ.get("ANDROID_VERSION_CODE", "0")))
    args = parser.parse_args()
    if not args.gradle_file.is_file():
        raise SystemExit(f"Gradle file not found: {args.gradle_file}")
    original = args.gradle_file.read_text(encoding="utf-8")
    updated = configure_gradle(original, args.version_code)
    args.gradle_file.write_text(updated, encoding="utf-8")
    print(f"Configured persistent release signing and versionCode={args.version_code}")


if __name__ == "__main__":
    main()
