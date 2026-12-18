"""Lock the reviewed generated environment for Python-free static CI builds.

Run build_environment_assets.py and check_environment_assets.py first. Source
files and generation rules are fingerprinted so CI cannot publish stale cards.
"""

from __future__ import annotations

import gzip
import hashlib
import json
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BASE = "1103-201103-v7"
REVISION = "1103-201103-v8"
# One snapshot per immutable revision; older snapshots stay in Git as published records.
SNAPSHOT = "environment-" + REVISION.rsplit("-", 1)[1]
LOCALES = ("zh-CN", "en-US", "ja-JP", "ko-KR")
SOURCE = ROOT / "resources-staging" / "1103"
OUTPUT = ROOT / "public" / "environment"


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def input_sha(path: str) -> str:
    data = (ROOT / path).read_bytes()
    if path.startswith(("docs/", "scripts/")) or path.endswith(".json"):
        data = data.replace(b"\r\n", b"\n")
    return sha(data)


def build_snapshot() -> None:
    import shutil
    import tempfile

    base = OUTPUT / BASE
    manifest = json.loads((base / "manifest.json").read_text(encoding="utf8"))
    lock = json.loads((SOURCE / "environment-v7.json").read_text(encoding="utf8"))
    for item in lock["files"]:
        if sha((OUTPUT / item["path"]).read_bytes()) != item["sha256"]:
            raise ValueError(f"Unexpected v7 source: {item['path']}")
    manifest.update(revision=REVISION, baselineRevision=BASE, cardCount=5392,
                    addedArtCount=125, categoryChanges=69, setcodeChanges=18)
    with tempfile.TemporaryDirectory() as tmp:
        dest = Path(tmp) / REVISION
        subprocess.run([sys.executable, str(ROOT / "scripts/build_cdb_v8.py"), str(dest)], check=True)
        (dest / "cards.data").unlink()  # Replay tables belong to the dated replay profile.
        shutil.copyfile(base / "lflist.conf", dest / "lflist.conf")
        for locale, meta in manifest["locales"].items():
            cards = (dest / locale / "cards.cdb").read_bytes()
            added = {"zh-CN": 1, "en-US": 12, "ja-JP": 6, "ko-KR": 1}[locale]
            meta.update(cardsSha256=sha(cards), cardsBytes=len(cards),
                        stringsSha256=sha((dest / locale / "strings.conf").read_bytes()),
                        errataDualTextCardCount=281,
                        effectHintFieldCount=meta["effectHintFieldCount"] + added + (3 if locale == "en-US" else 0))
        (dest / "manifest.json").write_bytes((json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode())
        shutil.copytree(dest, OUTPUT / REVISION, dirs_exist_ok=True)
    current = {"revision": REVISION, "manifest": f"./{REVISION}/manifest.json"}
    (OUTPUT / "current.json").write_bytes((json.dumps(current, indent=2) + "\n").encode())


def main() -> None:
    for script in ("build_environment_assets.py", "check_environment_assets.py"):
        subprocess.run([sys.executable, str(ROOT / "scripts" / script)], check=True)
    inputs = ["docs/1103-resource-audit.json", "scripts/build_environment_assets.py",
              "scripts/check_environment_assets.py", "resources-staging/1103/errata-text-overrides.json"]
    inputs += [f"resources-staging/1103/{locale}/{name}" for locale in LOCALES
               for name in ("cards.cdb", "strings.conf")]
    inputs += ["resources-staging/1103/lflist.conf"]
    inputs += [
        "scripts/build_cdb_v8.py",
        "scripts/build_replay_resources.py",
        "scripts/package_environment_snapshot.py",
        "resources-staging/1103/v8-plan.json",
        "resources-staging/1103/environment-v7.json",
        "resources-staging/1103/environment-v7.data",
    ]
    build_snapshot()
    paths = ["current.json", f"{REVISION}/manifest.json", f"{REVISION}/lflist.conf"]
    paths += [f"{REVISION}/{locale}/{name}" for locale in LOCALES
              for name in ("cards.cdb", "strings.conf")]
    files, body = [], bytearray()
    for path in paths:
        data = (OUTPUT / path).read_bytes()
        files.append({"path": path, "bytes": len(data), "sha256": sha(data)})
        body.extend(data)
    manifest = json.loads((OUTPUT / REVISION / "manifest.json").read_text(encoding="utf-8"))
    if manifest["revision"] != REVISION or manifest["cardCount"] != 5392:
        raise ValueError("Build and verify the reviewed environment before packaging")
    for locale in LOCALES:
        for name, field in (("cards.cdb", "cardsSha256"), ("strings.conf", "stringsSha256")):
            if sha((OUTPUT / REVISION / locale / name).read_bytes()) != manifest["locales"][locale][field]:
                raise ValueError(f"Generated resource hash mismatch: {locale}/{name}")
    if sha((OUTPUT / REVISION / "lflist.conf").read_bytes()) != manifest["banlistSha256"]:
        raise ValueError("Generated banlist hash mismatch")
    compressed = gzip.compress(bytes(body), compresslevel=9, mtime=0)
    lock = {
        "version": 1,
        "revision": REVISION,
        "inputs": {path: input_sha(path) for path in inputs},
        "archive": {"file": f"{SNAPSHOT}.data", "bytes": len(compressed),
                    "sha256": sha(compressed), "decodedBytes": len(body)},
        "files": files,
    }
    previous = SOURCE / f"{SNAPSHOT}.json"
    if previous.exists() and json.loads(previous.read_text(encoding="utf-8")) != lock:
        raise ValueError("Immutable snapshot changed: use a new resource revision before repackaging")
    (SOURCE / f"{SNAPSHOT}.data").write_bytes(compressed)
    (SOURCE / f"{SNAPSHOT}.json").write_text(
        json.dumps(lock, ensure_ascii=False, indent=2) + "\n", encoding="utf-8",
    )
    print(f"Locked {REVISION}: {len(files)} files, {len(compressed):,} compressed bytes")


if __name__ == "__main__":
    main()
