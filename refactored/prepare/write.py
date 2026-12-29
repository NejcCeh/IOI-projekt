"""Writes one JSON file as small as possible."""
import json

from load import TABLES

BYTES_PER_MB = 1_000_000


def write_json(name, content):
    path = TABLES / name
    # allow_nan=False: browsers cannot read NaN, so stop here instead of there.
    text = json.dumps(content, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    path.write_text(text, encoding="utf-8")
    print(f"{name}: {path.stat().st_size / BYTES_PER_MB:.2f} MB")
