#!/usr/bin/env python3
"""Build the COMP228 runner bank from the QuizSP text export and saved Learning results."""

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import unicodedata


SECTIONS = {
    "Tổng quát": ("31", "Tổng quan", None),
    "Xử lý dữ liệu": ("34", "Xử lý dữ liệu", "xldl"),
    "Xử lý dữ liệu (Bài tập)": ("45", "Xử lý dữ liệu (BT)", "xldl_bt"),
}
KINDS = {
    "Chọn 1": "choice", "Chọn nhiều": "choice", "Điền đáp án": "fill_blank",
    "Ghép nối": "matching", "Sắp xếp": "ordering",
}
CATALOG_KINDS = {"single_choice": "choice", "multiple_choice": "choice",
                 "fill_blank": "fill_blank", "matching": "matching"}
SECTION = re.compile(r"^([^\n]+?) — (\d+) câu([^\n]*)\n=+\n", re.M)
QUESTION = re.compile(r"^Câu \d+ \(([^\n]+?)\)([^\n]*)\n", re.M)
LABEL = re.compile(r"^(?:[A-Z]|\d+)[.)]\s+")


def clean(value):
    return " ".join(unicodedata.normalize("NFC", value).split())


def label(value):
    return LABEL.sub("", clean(value))


def answer(kind, values):
    values = [clean(value) for value in values if isinstance(value, str) and value.strip()]
    if not values:
        return None
    if kind == "fill_blank":
        return {"kind": kind, "value": " ".join(values)}
    if kind == "choice":
        return {"kind": kind, "selected": values}
    if kind == "ordering":
        return {"kind": kind, "order": values}
    return None


def answer_key(item):
    if item["kind"] == "choice":
        item = {**item, "selected": sorted(item["selected"])}
    if item["kind"] == "matching_pairs":
        item = {**item, "pairs": sorted(item["pairs"], key=lambda pair: pair["left"])}
    return json.dumps(item, ensure_ascii=False, sort_keys=True)


def unique(items):
    return list({answer_key(item): item for item in items if item}.values())


def parsed_question(kind, flags, body):
    prompt, response = body.split("\nĐáp án:", 1)
    prompt, _, options = prompt.partition("\n   Phương án:")
    options = {label(item) for item in options.split(" | ")} if options else set()
    lines = [line.strip() for line in response.splitlines()]
    draft = "CHƯA CÓ" in lines[0]
    unconfirmed = "[CHƯA XÁC NHẬN" in flags
    correct = []
    wrong = []
    if draft:
        for line in lines:
            _, marker, attempts = line.partition("chấm SAI:")
            if marker:
                for attempt in attempts.split("; "):
                    values = attempt.strip().split(" | ")
                    if options and any(clean(value) not in options for value in values):
                        continue
                    wrong.append(answer(kind, values))
    elif not unconfirmed:
        marked = [line.removeprefix("✔").strip() for line in lines if line.startswith("✔")]
        if kind == "fill_blank":
            correct = [answer(kind, [variant]) for item in marked for variant in item.split("  /  ")]
        elif kind == "ordering":
            correct = [answer(kind, [label(line) for line in lines if LABEL.match(line)])]
        elif kind == "matching":
            pairs = [tuple(map(clean, line.split("→", 1))) for line in marked if "→" in line]
            if pairs and len(pairs) == len(marked) and all(left and right for left, right in pairs):
                correct = [{"kind": "matching_pairs", "pairs": [{"left": l, "right": r} for l, r in pairs]}]
        else:
            correct = [answer(kind, [label(item) for item in marked])]
    return {"prompt": clean(prompt), "has_image": "[ẢNH]" in flags, "kind": kind,
            "correct": unique(correct), "wrong": unique(wrong), "unconfirmed": unconfirmed}


def attempts(record, kind, result):
    if not record:
        return []
    history = [entry.get("tra_loi_semantic") or answer(kind, entry.get("tra_loi", []))
               for entry in reversed(record["lich_su"]) if entry["ket_qua"] == result]
    return unique(history)


def match_record(candidates, question):
    if len(candidates) == 1:
        return candidates[0]
    kind = question["kind"]
    scoring = [
        (len({answer_key(a) for a in attempts(row, kind, "ĐÚNG")} &
             {answer_key(a) for a in question["correct"]}) * 100 +
         len({answer_key(a) for a in attempts(row, kind, "SAI")} &
             {answer_key(a) for a in question["wrong"]}), row)
        for row in candidates
    ]
    winners = [row for points, row in scoring if points > 0 and all(points >= other for other, _ in scoring)]
    return winners[0] if len(winners) == 1 else None


def build(export, banks, catalog_path):
    catalog = json.loads(catalog_path.read_text())
    sections = SECTION.split(export.read_text(encoding="utf-8-sig"))[1:]
    result = defaultdict(list)
    stats = Counter()
    for name, number, description, body in zip(*[iter(sections)] * 4):
        topic, folder, catalog_topic = SECTIONS[name]
        bank = json.loads((banks / folder / "ngan_hang_cau_hoi.json").read_text())["cau_hoi"]
        by_prompt = defaultdict(list)
        for row in bank.values():
            by_prompt[(clean(row["cau_hoi"]).lower(), bool(row["hinh"]))].append(row)
        questions = QUESTION.split(body)[1:]
        rows = [parsed_question(KINDS[kind], flags, block)
                for kind, flags, block in zip(*[iter(questions)] * 3)]
        if len(rows) != int(number):
            raise ValueError(f"{name}: tệp khai báo {number} câu, đọc được {len(rows)} câu")
        seeded = [entry for entry in catalog if entry["topic"] == catalog_topic
                  and (entry["status"] == "correct") != ("nháp" in description)]
        aligned = len(seeded) <= len(rows) and all(
            clean(entry["content"]).lower() == question["prompt"].lower()
            and CATALOG_KINDS[entry["type"]] == question["kind"]
            for entry, question in zip(seeded, rows)
        )
        for index, question in enumerate(rows):
            stats["questions"] += 1
            unconfirmed = question.pop("unconfirmed")
            if unconfirmed:
                stats["unconfirmed"] += 1
            candidates = by_prompt[(question["prompt"].lower(), question["has_image"])]
            chosen = None
            if aligned and index < len(seeded):
                source_id = seeded[index]["source_id"]
                chosen = next((row for row in candidates if row["id"] == source_id), None)
            chosen = chosen or match_record(candidates, question)
            declared = {answer_key(item) for item in question["correct"]}
            matched = [chosen] if chosen else [
                row for row in candidates
                if declared.intersection(answer_key(item) for item in attempts(row, question["kind"], "ĐÚNG"))
            ]
            if matched:
                stats["bound"] += 1
            elif question["has_image"] or candidates:
                # No verified binding is available for this image or repeated prompt.
                stats["ambiguous"] += 1
                continue
            imported = []
            for row in matched or [None]:
                entry = {**question}
                if row:
                    entry["id"] = str(row["id"])
                    entry["images"] = sorted(set(row["hinh"]))
                    confirmed = attempts(row, question["kind"], "ĐÚNG")
                    if not unconfirmed:
                        entry["correct"] = unique(confirmed + (question["correct"] if chosen else []))
                    rejected = attempts(row, question["kind"], "SAI")
                    entry["wrong"] = unique(rejected + (question["wrong"] if chosen else []))
                right = {answer_key(item) for item in entry["correct"]}
                entry["wrong"] = [item for item in entry["wrong"] if answer_key(item) not in right]
                if entry["correct"] or entry["wrong"]:
                    imported.append(entry)
            stats["with_correct"] += any(entry["correct"] for entry in imported)
            stats["with_wrong"] += any(entry["wrong"] for entry in imported)
            stats["wrong_answers"] += sum(len(entry["wrong"]) for entry in imported)
            result[topic].extend(imported)
    return result, stats


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("export", type=Path)
    parser.add_argument("--banks", type=Path, help="Directory containing the three saved question banks")
    parser.add_argument("--catalog", type=Path, default=Path(__file__).resolve().parents[3] / "app/data/xldl_questions.json")
    parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "assets/references/comp228.json")
    args = parser.parse_args()
    result, stats = build(args.export, args.banks or args.export.parent, args.catalog)
    args.output.write_text(json.dumps({"topics": result, "summary": stats}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(json.dumps(stats, ensure_ascii=False, sort_keys=True))


if __name__ == "__main__":
    main()
