"""Writes one data file as a script, because a page opened by double click cannot load JSON."""
import json

from load import TABLES

BYTES_PER_MB = 1_000_000


def write_script(name, content):
    path = TABLES / f"{name}.js"
    # allow_nan=False: browsers cannot read NaN, so stop here instead of there.
    text = json.dumps(content, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    path.write_text(f"App.{name} = {text};\n", encoding="utf-8")
    print(f"{path.name}: {path.stat().st_size / BYTES_PER_MB:.2f} MB")
