"""Build four display databases from the reviewed 1103 source snapshots.

Only files below public/environment are generated. The staged CDBs are immutable inputs.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import sqlite3
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "resources-staging" / "1103"
ERRATA_OVERRIDES = SOURCE / "errata-text-overrides.json"
AUDIT = ROOT / "docs" / "1103-resource-audit.json"
REVISION = "1103-201103-v6"
OUTPUT = ROOT / "public" / "environment"
REVISION_DIR = OUTPUT / REVISION
LOCALES = ("zh-CN", "en-US", "ja-JP", "ko-KR")
TEXT_FIELDS = ("id", "name", "desc", *(f"str{i}" for i in range(1, 17)))
SUFFIXES = {
    "zh-CN": "★706环境",
    "en-US": "★706 nexus environment",
}
ENGLISH_BROKEN_BULLETS = {17032740, 33900648, 52675689, 63485233, 73853830}
# Reviewed display-text fixes (revision v2). Each source phrase must appear exactly once.
# 42647539 Gargoyle Comedian: the staged Chinese text says "对方1只" but the card targets
# any face-up monster; the production engine CDB and the Japanese text both say "对象".
# Confirmed by the project owner on 2026-11-09. datas, Lua and replay cards.data are unchanged.
TEXT_CORRECTIONS = {
    ("zh-CN", 42647539): ("可以使对方1只表侧表示", "可以使对象1只表侧表示"),
}
EXPECTED_INPUT_ROWS = {"zh-CN": 5267, "en-US": 5240, "ja-JP": 5267, "ko-KR": 5267}


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def lf_digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def load_errata_overrides(canonical_data: dict[int, tuple]) -> tuple[dict[str, dict[int, str]], int]:
    data = json.loads(ERRATA_OVERRIDES.read_text(encoding="utf-8"))
    if data.get("schemaVersion") != 2 or data.get("revision") != REVISION:
        raise ValueError("Errata overrides schema/revision mismatch")
    headers = data["headers"]
    alias_groups: dict[int, list[int]] = {}
    for card_id, row in canonical_data.items():
        alias = row[2]
        if alias:
            alias_groups.setdefault(alias, []).append(card_id)
    expanded: dict[str, dict[int, str]] = {locale: {} for locale in LOCALES}
    seen_base: set[int] = set()
    for card in data["cards"]:
        base_id = int(card["id"])
        if base_id in seen_base or base_id not in canonical_data:
            raise ValueError(f"Duplicate or unknown errata card id: {base_id}")
        seen_base.add(base_id)
        date = card["errataDate"]
        if not re.fullmatch(r"\d{4}\.\d{2}\.\d{2}", date):
            raise ValueError(f"Invalid errataDate for {base_id}: {date}")
        group_ids = [base_id, *sorted(alias_groups.get(base_id, []))]
        for locale in LOCALES:
            h = headers[locale]
            entry = card["locales"][locale]
            pre = entry["preErrata"].strip()
            post = entry["postErrata"].strip()
            if not pre or not post or pre == post:
                raise ValueError(f"Invalid errata texts for {locale} card {base_id}")
            if "\r" in pre or "\r" in post or "\ufffd" in pre or "\ufffd" in post:
                raise ValueError(f"Invalid control/replacement char for {locale} card {base_id}")
            dual = f"{h['active']}\n{pre}\n{h['separator']}\n{h['inactive'].format(date=date)}\n{post}"
            for cid in group_ids:
                if cid in expanded[locale]:
                    raise ValueError(f"Overlapping errata alias id: {cid}")
                expanded[locale][cid] = dual
    return expanded, len(expanded["zh-CN"])


def load_display_edits(canonical_data, dual):
    data = json.loads(ERRATA_OVERRIDES.read_text(encoding="utf-8"))
    desc = {locale: {} for locale in LOCALES}
    hints = {locale: {} for locale in LOCALES}
    def group(base):
        if base not in canonical_data:
            raise ValueError(f"Unknown display edit card: {base}")
        return [base, *(cid for cid, row in canonical_data.items() if cid != base and row[2] == base)]
    def validate(edit):
        before, after = edit["before"], edit["after"]
        if not isinstance(before, str) or not isinstance(after, str) or not after.strip() or before == after:
            raise ValueError("Invalid display edit")
        if "\r" in before + after or "\ufffd" in before + after:
            raise ValueError("Invalid display edit character")
    for card in data["singleTextCorrections"]:
        for locale, edit in card["locales"].items():
            validate(edit)
            if not edit.get("reason"):
                raise ValueError("Missing text correction reason")
            for cid in group(int(card["id"])):
                if cid in desc[locale] or cid in dual[locale]:
                    raise ValueError(f"Overlapping display edit: {locale} {cid}")
                desc[locale][cid] = edit
    approved_hints = json.loads(AUDIT.read_text(encoding="utf-8"))["displayRevisionV6"]["effectHintFields"]
    seen_hints = set()
    for card in data["effectHints"]:
        base = int(card["id"])
        expected = approved_hints.get(str(base))
        actual = {locale: sorted(edits) for locale, edits in card["locales"].items()}
        if base in seen_hints or not actual or actual != expected or not set(actual) <= set(LOCALES):
            raise ValueError("Unapproved or duplicate effect hint card or locale")
        seen_hints.add(base)
        for locale, edits in card["locales"].items():
            if not edits or not set(edits) <= {f"str{i}" for i in range(1, 17)}:
                raise ValueError("Unapproved effect hint fields")
            for field, edit in edits.items():
                validate(edit)
                if edit["before"] != "":
                    raise ValueError("Effect hints may only fill empty fields")
            for cid in group(base):
                if cid in hints[locale]:
                    raise ValueError("Duplicate effect hints")
                hints[locale][cid] = edits
    if seen_hints != {int(cid) for cid in approved_hints}:
        raise ValueError("Missing approved hint cards")
    return desc, hints


def read_only(path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def source_rows(path: Path, table: str) -> dict[int, tuple]:
    with read_only(path) as conn:
        if conn.execute("PRAGMA quick_check").fetchone()[0] != "ok":
            raise ValueError(f"SQLite check failed: {path}")
        return {row[0]: tuple(row) for row in conn.execute(f"SELECT * FROM {table} ORDER BY id")}


def strip_reviewed_suffix(description: str, locale: str) -> tuple[str, bool]:
    suffix = SUFFIXES.get(locale)
    if not suffix:
        return description, False
    cleaned, count = re.subn(r"(?:\r?\n){2}" + re.escape(suffix) + r"\Z", "", description)
    return cleaned, count == 1


def corrected_english_bullets(description: str, card_id: int) -> tuple[str, int]:
    if card_id not in ENGLISH_BROKEN_BULLETS:
        return description, 0
    # The five reviewed source descriptions contain U+FFFD pairs at list starts.
    corrected, count = re.subn(r"(?m)^(?:\ufffd){2}", "• ", description)
    return corrected, count


def corrected_text(description: str, locale: str, card_id: int) -> tuple[str, int]:
    fix = TEXT_CORRECTIONS.get((locale, card_id))
    if fix is None:
        return description, 0
    before, after = fix
    if description.count(before) != 1:
        raise ValueError(f"Reviewed text correction no longer matches {locale} card {card_id}")
    return description.replace(before, after), 1


def verify_banlist(path: Path) -> None:
    if digest(path) != "ea375c0874c8674aac515e6020aa7db85b372608eebeb15e6896fc108143a1cc":
        raise ValueError("Banlist source SHA does not match the reviewed 2011.3.1 file")
    lines = path.read_text(encoding="utf-8-sig").splitlines()
    if lines.count("!2011.3.1") != 1:
        raise ValueError("Expected exactly one !2011.3.1 banlist")
    counts = {0: 0, 1: 0, 2: 0}
    for line in lines:
        match = re.fullmatch(r"(\d+)\s+([012])(?:\s+.*)?", line)
        if match:
            counts[int(match.group(2))] += 1
    if counts != {0: 50, 1: 66, 2: 18}:
        raise ValueError(f"Unexpected banlist counts: {counts}")


def main() -> None:
    audit = json.loads(AUDIT.read_text(encoding="utf-8"))
    source_cdb = {locale: SOURCE / locale / "cards.cdb" for locale in LOCALES}
    for locale, path in source_cdb.items():
        if path.read_bytes()[:16] != b"SQLite format 3\0":
            raise ValueError(f"Not a SQLite database (possibly an LFS pointer): {path}")
        if digest(path) != audit["databases"][locale]["sha256"]:
            raise ValueError(f"Source CDB changed since audit: {path}")

    # A published revision is immutable. Verify it and stop before opening any
    # output database for writing; an altered generator requires a new revision.
    existing_manifest = REVISION_DIR / "manifest.json"
    if existing_manifest.exists():
        saved = json.loads(existing_manifest.read_text(encoding="utf-8"))
        if saved.get("revision") != REVISION or saved.get("source") != {
            locale: digest(path) for locale, path in source_cdb.items()
        } or saved.get("errataOverridesSha256") != lf_digest(ERRATA_OVERRIDES):
            raise ValueError("Existing resource revision does not match reviewed sources")
        for locale in LOCALES:
            record = saved["locales"][locale]
            if digest(SOURCE / locale / "strings.conf") != record["stringsSha256"]:
                raise ValueError(f"Staged strings changed for {locale}; bump REVISION")
            if digest(REVISION_DIR / locale / "cards.cdb") != record["cardsSha256"]:
                raise ValueError(f"Published CDB changed for {locale}")
            if digest(REVISION_DIR / locale / "strings.conf") != record["stringsSha256"]:
                raise ValueError(f"Published strings changed for {locale}")
        if digest(SOURCE / "lflist.conf") != saved["banlistSha256"] or digest(REVISION_DIR / "lflist.conf") != saved["banlistSha256"]:
            raise ValueError("Banlist changed; bump REVISION")
        (OUTPUT / "current.json").write_text(
            json.dumps({"revision": REVISION, "manifest": f"./{REVISION}/manifest.json"}, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"Verified immutable {REVISION}: four databases with {saved['cardCount']} matching cards")
        return

    canonical_data = source_rows(source_cdb["zh-CN"], "datas")
    if len(canonical_data) != 5267:
        raise ValueError("Chinese source no longer contains the reviewed 5267 cards")
    source_texts = {locale: source_rows(path, "texts") for locale, path in source_cdb.items()}
    for locale, texts in source_texts.items():
        if len(texts) != EXPECTED_INPUT_ROWS[locale]:
            raise ValueError(f"Unexpected {locale} source text count")

    missing_en = set(canonical_data) - set(source_texts["en-US"])
    reviewed_en = {item["id"]: item["alias"] for item in audit["englishMissingAliasRecovery"]}
    if missing_en != set(reviewed_en) or len(missing_en) != 27:
        raise ValueError("English alternative art set changed")
    for card_id, alias in reviewed_en.items():
        if canonical_data[card_id][2] != alias or alias not in source_texts["en-US"]:
            raise ValueError(f"English alternative art alias changed for {card_id}")
    for locale in ("ja-JP", "ko-KR"):
        if set(source_texts[locale]) != set(canonical_data):
            raise ValueError(f"Unexpected {locale} card ID set")

    banlist = SOURCE / "lflist.conf"
    verify_banlist(banlist)
    errata_overrides, expected_errata_count = load_errata_overrides(canonical_data)
    single_overrides, hint_overrides = load_display_edits(canonical_data, errata_overrides)
    prospective = {"environment": "1103-706", "revision": REVISION, "poolCutoff": "2011-08-31",
                   "banlist": "2011.3.1", "banlistProtocolHash": "0x73ec4051", "cardCount": len(canonical_data),
                   "source": {locale: digest(path) for locale, path in source_cdb.items()},
                   "errataOverridesSha256": lf_digest(ERRATA_OVERRIDES), "locales": {}}
    REVIEWED_SUFFIX_COUNT = {"zh-CN": 5267, "en-US": 5267}
    for locale in LOCALES:
        target_dir = REVISION_DIR / locale
        target_dir.mkdir(parents=True, exist_ok=True)
        target = target_dir / "cards.cdb"
        shutil.copyfile(source_cdb["zh-CN"], target)
        missing_texts = []
        suffix_count = bullet_count = text_fix_count = errata_count = single_count = hint_count = 0
        with sqlite3.connect(target) as conn:
            conn.execute("DELETE FROM texts")
            placeholders = ",".join("?" for _ in TEXT_FIELDS)
            query = f"INSERT INTO texts ({','.join(TEXT_FIELDS)}) VALUES ({placeholders})"
            for card_id in sorted(canonical_data):
                text_row = source_texts[locale].get(card_id)
                if text_row is None and locale == "en-US":
                    text_row = source_texts[locale][reviewed_en[card_id]]
                    missing_texts.append(card_id)
                if text_row is None:
                    raise ValueError(f"No reviewed {locale} text for {card_id}")
                text_row = (card_id, *text_row[1:])
                description, removed = strip_reviewed_suffix(text_row[2] or "", locale)
                if removed:
                    suffix_count += 1
                if locale == "en-US":
                    description, corrected = corrected_english_bullets(description, card_id)
                    bullet_count += corrected
                description, fixed = corrected_text(description, locale, card_id)
                text_fix_count += fixed
                override = errata_overrides[locale].get(card_id)
                if override is not None:
                    description = override
                    errata_count += 1
                if "\ufffd" in description:
                    raise ValueError(f"Unreviewed replacement character in {locale} card {card_id}")
                single = single_overrides[locale].get(card_id)
                if single is not None:
                    if description.replace("\r\n", "\n") != single["before"]:
                        raise ValueError(f"Single text source mismatch: {locale} {card_id}")
                    description = single["after"]
                    single_count += 1
                effect_texts = list(text_row[3:])
                for field, edit in hint_overrides[locale].get(card_id, {}).items():
                    index = int(field[3:]) - 1
                    if (effect_texts[index] or "") != edit["before"]:
                        raise ValueError(f"Effect hint source mismatch: {locale} {card_id} {field}")
                    effect_texts[index] = edit["after"]
                    hint_count += 1
                conn.execute(query, (text_row[0], text_row[1], description, *effect_texts))
            conn.commit()
            conn.execute("VACUUM")
        if locale in REVIEWED_SUFFIX_COUNT and suffix_count != REVIEWED_SUFFIX_COUNT[locale]:
            raise ValueError(f"Unexpected {locale} suffix count: {suffix_count}")
        if locale == "en-US" and bullet_count != 13:
            raise ValueError(f"Unexpected English bullet repair count: {bullet_count}")
        expected_fixes = sum(1 for fix_locale, _ in TEXT_CORRECTIONS if fix_locale == locale)
        if text_fix_count != expected_fixes:
            raise ValueError(f"Unexpected {locale} text correction count: {text_fix_count}")
        if errata_count != expected_errata_count:
            raise ValueError(f"Unexpected {locale} errata dual-text count: {errata_count}")
        if single_count != len(single_overrides[locale]) or hint_count != sum(map(len, hint_overrides[locale].values())):
            raise ValueError(f"Unexpected display edit counts: {locale}")
        output_data = source_rows(target, "datas")
        output_texts = source_rows(target, "texts")
        if output_data != canonical_data or set(output_texts) != set(canonical_data):
            raise ValueError(f"Generated {locale} CDB failed canonical checks")
        for card_id, row in output_texts.items():
            if strip_reviewed_suffix(row[2] or "", locale)[1]:
                raise ValueError(f"Remaining search suffix in {locale} card {card_id}")
        strings = SOURCE / locale / "strings.conf"
        shutil.copyfile(strings, target_dir / "strings.conf")
        prospective["locales"][locale] = {
            "cards": f"./{locale}/cards.cdb", "cardsSha256": digest(target), "cardsBytes": target.stat().st_size,
            "strings": f"./{locale}/strings.conf", "stringsSha256": digest(strings),
            "recoveredAlternativeArtTextCount": len(missing_texts),
            "removedSearchSuffixCount": suffix_count, "correctedBulletCount": bullet_count,
            "correctedTextCount": text_fix_count, "errataDualTextCardCount": errata_count,
            "singleTextCorrectionCount": single_count, "effectHintFieldCount": hint_count,
        }

    shutil.copyfile(banlist, REVISION_DIR / "lflist.conf")
    prospective["banlistSha256"] = digest(banlist)
    manifest_path = REVISION_DIR / "manifest.json"
    if manifest_path.exists():
        old = json.loads(manifest_path.read_text(encoding="utf-8"))
        if old != prospective:
            raise ValueError("Immutable resource revision has changed; bump REVISION")
    manifest_path.write_text(json.dumps(prospective, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUTPUT / "current.json").write_text(
        json.dumps({"revision": REVISION, "manifest": f"./{REVISION}/manifest.json"}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Built {REVISION}: four databases with {len(canonical_data)} matching cards")


if __name__ == "__main__":
    main()
