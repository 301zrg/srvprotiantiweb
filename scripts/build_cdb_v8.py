"""Build an offline v8 candidate from the restored v7 snapshot. Never switch current.json."""
import argparse
import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

from build_replay_resources import card_table

ROOT = Path(__file__).resolve().parents[1]
PLAN = json.loads((ROOT / "resources-staging/1103/v8-plan.json").read_text("utf8"))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def rows(db, table, count):
    data = db.execute(f"SELECT * FROM {table}").fetchall()
    result = {r[0]: list(r) for r in data}
    assert len(result) == len(data) == count
    return result


def build_strings(locale, source, target, codes):
    plan = PLAN["setNames"][locale]
    original = source.read_bytes()
    assert sha(original) == plan["v7Sha256"]
    names = set()
    for line in original.decode("utf-8-sig").splitlines():
        if line.startswith("!setname "):
            _, code, label = line.split(maxsplit=2)
            if label.strip() != "???":
                names.add(int(code, 0))
    missing = codes - names
    additions = plan["add"]
    assert missing == {int(code, 0) for code in additions}, (locale, "setname mismatch", missing)
    assert all(label.strip() not in ("", "???") and len(label.splitlines()) == 1 for label in additions.values())
    lines = "".join(f"!setname {code} {label}\n" for code, label in additions.items())
    assert original.endswith(b"\n")
    target.write_bytes(original + lines.encode("utf8"))


def build(locale, dest):
    source = ROOT / "public/environment/1103-201103-v7" / locale / "cards.cdb"
    raw = source.read_bytes()
    assert sha(raw) == PLAN["v7"][locale]
    target = dest / locale / "cards.cdb"
    target.parent.mkdir()
    target.write_bytes(raw)
    with closing(sqlite3.connect(target)) as db:
        data = rows(db, "datas", 5267)
        texts = rows(db, "texts", 5267)
        assert data.keys() == texts.keys()
        dual = {i: texts[i][2] for i in PLAN["dual"]}
        assert len(dual) == 276
        for table, records in (("datas", data), ("texts", texts)):
            cols = [r[1] for r in db.execute(f"PRAGMA table_info({table})")]
            assert cols[0] == "id"
            if table == "datas":
                for col in ("category", "setcode"):
                    for code, (old, new) in PLAN[locale][col].items():
                        row = records[int(code)]
                        assert row[cols.index(col)] == old != new
                        row[cols.index(col)] = new
                        db.execute(f"UPDATE datas SET {col}=? WHERE id=?", (new, int(code)))
            elif locale == "en-US":
                for code, base in PLAN["str1"].items():
                    k = cols.index("str1")
                    assert records[int(code)][k] != records[base][k]
                    records[int(code)][k] = records[base][k]
                    db.execute("UPDATE texts SET str1=? WHERE id=?", (records[base][k], int(code)))
            for code, base in PLAN["art"].items():
                assert int(code) not in records and not data[base][2]
                clone = records[base][:]
                clone[0] = int(code)
                if table == "datas":
                    clone[cols.index("alias")] = base
                db.execute(f"INSERT INTO {table} VALUES ({','.join('?' * len(cols))})", clone)
                records[int(code)] = clone
        db.commit()
    with closing(sqlite3.connect(target.as_uri() + "?mode=ro", uri=True)) as db:
        assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
        assert rows(db, "datas", 5392) == data
        assert rows(db, "texts", 5392) == texts
        assert all(texts[i][2] == original for i, original in dual.items())
    # Each packed setcode needs its own client label, including subseries.
    codes = {row[3] >> shift & 0xffff for row in data.values() for shift in range(0, 64, 16)} - {0}
    build_strings(locale, source.with_name("strings.conf"), target.with_name("strings.conf"), codes)
    print(locale, sha(target.read_bytes()), "5392 pairs, 276 protected, 0 unexpected changes")
    return card_table(target), data


def main():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New empty directory outside public/")
    dest = parser.parse_args().output.resolve()
    if dest.is_relative_to(ROOT / "public"):
        parser.error("candidate must stay outside public/")
    assert len(PLAN["art"]) == 125 and len(set(PLAN["art"].values())) == 78
    assert set(PLAN["str1"]) == {"14878872", "36354008", "84080939"}
    assert len(PLAN["zh-CN"]["category"]) == 69
    assert all(PLAN[l]["category"] == PLAN["zh-CN"]["category"] for l in PLAN["v7"])
    assert all(PLAN[l]["setcode"] == PLAN["zh-CN"]["setcode"] for l in PLAN["v7"])
    assert len(PLAN["zh-CN"]["setcode"]) == 18
    dest.mkdir(parents=True)
    table, reference = build("zh-CN", dest)
    for locale in ("ja-JP", "en-US", "ko-KR"):
        other, data = build(locale, dest)
        # CardReader omits fields such as category that the search importer compares.
        for code, row in reference.items():
            assert data.get(code) == row, (locale, code, "datas mismatch")
        assert other == table, (locale, "CardReader mismatch")
    assert len(table) == 5392 * 80
    (dest / "cards.data").write_bytes(table)
    print("cards.data", sha(table))


if __name__ == "__main__":
    main()
