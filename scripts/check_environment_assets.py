"""Check the generated environment and the bundled 1103 test deck."""

from __future__ import annotations

import gzip
import hashlib
import tempfile
from contextlib import closing
import json
import re
import sqlite3
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / "public" / "environment" / "1103-201103-v4"
OVERRIDES = json.loads((ROOT / "resources-staging" / "1103" / "errata-text-overrides.json").read_text(encoding="utf-8"))
MANIFEST = json.loads((BASE / "manifest.json").read_text(encoding="utf-8"))
LOCALES = ("zh-CN", "en-US", "ja-JP", "ko-KR")


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rows(db: sqlite3.Connection, table: str):
    return db.execute(f"SELECT * FROM {table} ORDER BY id").fetchall()


def verify_v3_diff(canonical):
    staged = ROOT / "resources-staging" / "1103"
    lock = json.loads((staged / "environment-v3.json").read_text(encoding="utf-8"))
    packed = (staged / "environment-v3.data").read_bytes()
    assert hashlib.sha256(packed).hexdigest() == lock["archive"]["sha256"]
    blob = gzip.decompress(packed)
    offset = 0
    files = {}
    for record in lock["files"]:
        value = blob[offset:offset + record["bytes"]]
        assert hashlib.sha256(value).hexdigest() == record["sha256"]
        files[record["path"]] = value
        offset += record["bytes"]
    assert offset == len(blob)
    from build_environment_assets import load_errata_overrides, load_display_edits
    data = {row[0]: row for row in canonical}
    dual, _ = load_errata_overrides(data)
    singles, hints = load_display_edits(data, dual)
    approved = set(json.loads((ROOT / "docs" / "1103-resource-audit.json").read_text(encoding="utf-8"))["displayRevisionV4"]["approvedCanonicalIds"])
    allowed = approved | {row[0] for row in canonical if row[2] in approved}
    changed = set()
    assert json.loads((BASE.parent / "current.json").read_text(encoding="utf-8"))["revision"] == BASE.name
    assert (BASE / "lflist.conf").read_bytes() == files["1103-201103-v3/lflist.conf"]
    with tempfile.TemporaryDirectory() as tmp:
        for locale in LOCALES:
            old_path = Path(tmp) / f"{locale}.cdb"
            old_path.write_bytes(files[f"1103-201103-v3/{locale}/cards.cdb"])
            assert (BASE / locale / "strings.conf").read_bytes() == files[f"1103-201103-v3/{locale}/strings.conf"]
            with closing(sqlite3.connect(old_path)) as previous, closing(sqlite3.connect(BASE / locale / "cards.cdb")) as current:
                assert rows(previous, "datas") == rows(current, "datas") == canonical
                old_rows = rows(previous, "texts")
                new_rows = rows(current, "texts")
                count = 0
                for old, new in zip(old_rows, new_rows, strict=True):
                    cid = old[0]
                    expected = list(old)
                    if cid in dual[locale]:
                        expected[2] = dual[locale][cid]
                    if cid in singles[locale]:
                        edit = singles[locale][cid]
                        assert (old[2] or "").replace("\r\n", "\n") == edit["before"]
                        expected[2] = edit["after"]
                    for field, edit in hints[locale].get(cid, {}).items():
                        index = 2 + int(field[3:])
                        assert (old[index] or "") == edit["before"]
                        expected[index] = edit["after"]
                    assert tuple(expected) == new, f"Unexpected v3/v4 difference: {locale} {cid}"
                    if old != new:
                        assert cid in allowed, f"Unapproved change: {locale} {cid}"
                        changed.add(cid)
                        count += 1
                record = MANIFEST["locales"][locale]
                assert record["singleTextCorrectionCount"] == len(singles[locale])
                assert record["effectHintFieldCount"] == sum(map(len, hints[locale].values())) == 12
                print(f"{locale}: {count} changed rows; every field checked against immutable v3")
    assert changed == allowed, (sorted(allowed - changed), sorted(changed - allowed))
    print(f"Approved changes only: {len(approved)} canonical cards, {len(changed)} raw IDs")


def main() -> None:
    assert MANIFEST["revision"] == BASE.name
    assert MANIFEST["banlistProtocolHash"] == "0x73ec4051"
    banlist = BASE / "lflist.conf"
    assert sha(banlist) == MANIFEST["banlistSha256"]
    contents = banlist.read_text(encoding="utf-8-sig")
    assert "!2011.3.1" in contents
    limits = {int(card): int(count) for card, count in re.findall(r"(?m)^(\d+)\s+([012])", contents)}
    assert len(limits) == 134

    canonical = None
    for locale in LOCALES:
        folder = BASE / locale
        record = MANIFEST["locales"][locale]
        db_path = folder / "cards.cdb"
        assert db_path.read_bytes().startswith(b"SQLite format 3\0")
        assert sha(db_path) == record["cardsSha256"]
        assert sha(folder / "strings.conf") == record["stringsSha256"]
        with sqlite3.connect(db_path) as db:
            assert db.execute("PRAGMA quick_check").fetchone()[0] == "ok"
            data = rows(db, "datas")
            texts = rows(db, "texts")
            assert len(data) == len(texts) == 5267
            assert [row[0] for row in data] == [row[0] for row in texts]
            assert sum(bool(row[4] & 0x4000) for row in data) == 78
            if canonical is None:
                canonical = data
            else:
                assert data == canonical
            if locale in ("zh-CN", "en-US"):
                assert all("706 nexus environment" not in (row[2] or "") for row in texts)
                assert all("706环境" not in (row[2] or "") for row in texts)

    # Reviewed v2 text correction: Gargoyle Comedian targets any face-up monster.
    with sqlite3.connect(BASE / "zh-CN" / "cards.cdb") as db:
        desc = db.execute("SELECT desc FROM texts WHERE id=42647539").fetchone()[0]
        assert "可以使对象1只表侧表示" in desc and "对方1只" not in desc
    assert MANIFEST["locales"]["zh-CN"]["correctedTextCount"] == 1
    assert all(MANIFEST["locales"][locale]["correctedTextCount"] == 0 for locale in LOCALES if locale != "zh-CN")

    # Reviewed v4 errata dual-text verification.
    headers = OVERRIDES["headers"]
    errata_base_cards = {int(c["id"]): c for c in OVERRIDES["cards"]}
    assert len(errata_base_cards) == 268
    alias_pairs: list[tuple[int, int]] = []
    for row in canonical:
        if row[2] in errata_base_cards:
            alias_pairs.append((row[0], row[2]))
    expected_ids = set(errata_base_cards) | {alt for alt, _ in alias_pairs}
    assert len(alias_pairs) == 8 and len(expected_ids) == 276
    for locale in LOCALES:
        assert MANIFEST["locales"][locale]["errataDualTextCardCount"] == len(expected_ids)
        h = headers[locale]
        with sqlite3.connect(BASE / locale / "cards.cdb") as db:
            all_texts = dict(db.execute("SELECT id, desc FROM texts").fetchall())
        for cid, desc in all_texts.items():
            desc = desc or ""
            assert "\ufffd" not in desc, f"Replacement char in {locale} {cid}"
            assert "原始文本" not in desc and "更改后" not in desc, f"Legacy dual text in {locale} {cid}"
            if cid in expected_ids:
                base_id = next((b for a, b in alias_pairs if a == cid), cid)
                date = errata_base_cards[base_id]["errataDate"]
                expected_inactive = h["inactive"].format(date=date)
                parts = desc.split(f"\n{h['separator']}\n")
                assert len(parts) == 2, f"Bad dual-text separator in {locale} {cid}"
                assert parts[0].startswith(f"{h['active']}\n"), f"Bad active header in {locale} {cid}"
                assert parts[1].startswith(f"{expected_inactive}\n"), f"Bad inactive header in {locale} {cid}"
                pre_body = parts[0].removeprefix(f"{h['active']}\n").strip()
                post_body = parts[1].removeprefix(f"{expected_inactive}\n").strip()
                assert pre_body and post_body and pre_body != post_body, f"Bad dual-text body in {locale} {cid}"
            else:
                assert h["active"] not in desc, f"Unexpected dual header in {locale} {cid}"
        for alt_id, base_id in alias_pairs:
            assert all_texts[alt_id] == all_texts[base_id], f"Alt-art mismatch in {locale}: {alt_id} vs {base_id}"

    verify_v3_diff(canonical)

    sample = ROOT / "neos-assets" / "structure-decks" / "1103-sample.ydk"
    ids = [int(line) for line in sample.read_text(encoding="utf-8").splitlines() if line.isdigit()]
    assert len(ids) == len(set(ids)) == 40
    with sqlite3.connect(BASE / "zh-CN" / "cards.cdb") as db:
        for card_id in ids:
            row = db.execute("SELECT alias,ot,type FROM datas WHERE id=?", (card_id,)).fetchone()
            assert row is not None and row[0] == 0 and row[1] & 1 and row[2] == 17
            assert limits.get(card_id, 3) > 0
    print("Environment verified: four identical 5267-card rulesets, 2011.3.1 banlist, valid 40-card test deck")


if __name__ == "__main__":
    main()
