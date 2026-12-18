"""Recreate one exact archived original without downloading or executing anything."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import tempfile

ARCHIVE = Path(__file__).resolve().parent

def path_in_archive(name: str) -> Path:
    p = (ARCHIVE / name).resolve()
    try:
        p.relative_to(ARCHIVE)
    except ValueError as e:
        raise ValueError("Path escapes the archive.") from e
    return p

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("original", nargs="?", help="One original name shown by --list")
    parser.add_argument("--list", action="store_true", help="Show recoverable original paths")
    args = parser.parse_args()
    index = json.loads((ARCHIVE / "split-originals.json").read_text(encoding="utf-8"))
    if args.list:
        print(*sorted(index), sep="\n")
        return
    if args.original not in index:
        parser.error("Select an exact listed original (use --list).")
    item = index[args.original]
    output = path_in_archive(args.original)
    if output.exists():
        parser.error("Output already exists. Nothing was overwritten.")
    output.parent.mkdir(parents=True, exist_ok=True)
    joined = hashlib.sha256()
    n = 0
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(dir=output.parent, mode="wb", delete=False) as tmp:
            tmp_path = Path(tmp.name)
            for p in item["parts"]:
                a = hashlib.sha256()
                m = 0
                with path_in_archive(p["path"]).open("rb") as stream:
                    while data := stream.read(512 * 1024):
                        a.update(data)
                        joined.update(data)
                        tmp.write(data)
                        m += len(data)
                if m != p["bytes"] or a.hexdigest() != p["sha256"]:
                    raise ValueError(f"Part checksum mismatch: {p['path']}")
                n += m
        if n != item["bytes"] or joined.hexdigest() != item["sha256"]:
            raise ValueError("Complete archive checksum mismatch.")
        if output.exists():
            raise FileExistsError(output)
        os.rename(tmp_path, output)
        tmp_path = None
        print(f"{output.name}: {n} bytes, sha256 {joined.hexdigest()}")
    finally:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)

if __name__ == "__main__":
    main()
