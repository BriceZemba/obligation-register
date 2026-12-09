"""Score extracted obligations against hand labels.

Usage: python score.py gold/narrabri_gold.xlsx out/narrabri_pred.json [report.md]
       python score.py gold/narrabri_gold.xlsx gold/narrabri_gold_annotator2.xlsx [report.md]
Either argument may be a label sheet (.xlsx) or an extraction (.json). Two sheets give
the agreement between two annotators, with every disagreement listed for adjudication.

Matching: within each condition ref, a predicted item matches a gold item with the
same action; ties broken by equal period, then equal sub. Each gold item matches at
most one prediction. Detection P/R/F1 count these matches. The "same number of obligations per condition"
line ignores the content: per condition it counts min(gold items, predicted items). Field accuracy (timing,
period, recipient, conditional) is measured on matched pairs only.
"""
import json
import re
import sys
from collections import defaultdict

from openpyxl import load_workbook

from schema import ACTIONS, RECIPIENTS, TIMINGS


def norm(s):
    s = str(s or "").strip().lower()
    s = re.sub(r"\byearly\b|\bannually\b|\beach year\b|\bevery year\b|\beach calendar year\b", "annual", s)
    s = re.sub(r"\s+", " ", s)
    return s


def load_gold(path):
    ws = load_workbook(path, data_only=True)["gold"]
    head = [c.value for c in ws[1]]
    rows = []
    for r in ws.iter_rows(min_row=2, values_only=True):
        d = dict(zip(head, r))
        if d.get("ref") in (None, "") or not d.get("action"):
            continue  # condition with no obligation for the holder, or unlabelled
        rows.append({k: norm(d.get(k)) for k in ["ref", "sub", "action", "timing", "period", "recipient", "conditional"]})
    for g in rows:
        # "12" or 12.0 from Excel -> "12"; tiered refs such as "1.1.1" (UK permits) stay as they are.
        if re.fullmatch(r"\d+(\.0)?", g["ref"]):
            g["ref"] = str(int(float(g["ref"])))
    return rows


def load_pred(path):
    items = json.load(open(path, encoding="utf-8"))
    return [{k: norm(p.get(k)) for k in ["ref", "sub", "action", "timing", "period", "recipient", "conditional"]} for p in items]


def check_values(rows, who):
    bad = [(r["ref"], k, r[k]) for r in rows for k, allowed in [("action", ACTIONS), ("timing", TIMINGS), ("recipient", RECIPIENTS)] if r[k] and r[k] not in allowed]
    if bad:
        print(f"WARNING {who}: {len(bad)} values outside the schema, e.g. {bad[:5]}")


def match(gold, pred):
    by_ref_g, by_ref_p = defaultdict(list), defaultdict(list)
    for g in gold:
        by_ref_g[g["ref"]].append(g)
    for p in pred:
        by_ref_p[p["ref"]].append(p)
    pairs = []
    for ref in set(by_ref_g) | set(by_ref_p):
        free = list(by_ref_p[ref])
        for g in by_ref_g[ref]:
            cands = [p for p in free if p["action"] == g["action"]]
            if not cands:
                continue
            cands.sort(key=lambda p: (p["period"] != g["period"], p["sub"] != g["sub"]))
            pairs.append((g, cands[0]))
            free.remove(cands[0])
    return pairs


def split_line(gold, pred):
    # Split only: per condition, the number of obligations both sides agree on, whatever their action.
    g = defaultdict(int)
    q = defaultdict(int)
    for x in gold:
        g[x["ref"]] += 1
    for x in pred:
        q[x["ref"]] += 1
    m = sum(min(n, q[ref]) for ref, n in g.items())
    p = m / len(pred) if pred else 0
    r = m / len(gold) if gold else 0
    f1 = 2 * p * r / (p + r) if p + r else 0
    return f"same number of obligations per condition (content not compared): precision {p:.3f}, recall {r:.3f}, F1 {f1:.3f} (matched {m})"


def main():
    # A .json first argument compares two extractions (agreement, not accuracy).
    load = lambda f: load_pred(f) if f.endswith(".json") else load_gold(f)
    gold = load(sys.argv[1])
    pred = load(sys.argv[2])
    check_values(gold, "gold")
    check_values(pred, "pred")
    pairs = match(gold, pred)
    tp = len(pairs)
    p = tp / len(pred) if pred else 0
    r = tp / len(gold) if gold else 0
    f1 = 2 * p * r / (p + r) if p + r else 0
    acc = {k: sum(g[k] == q[k] for g, q in pairs) / tp if tp else 0 for k in ["timing", "period", "recipient", "conditional"]}
    gold_refs = {g["ref"] for g in gold}
    covered = {g["ref"] for g, _ in pairs}
    lines = [
        f"gold obligations: {len(gold)} in {len(gold_refs)} conditions; predicted: {len(pred)}",
        f"detection: precision {p:.3f}, recall {r:.3f}, F1 {f1:.3f} (matched {tp})",
        "field accuracy on matched pairs: " + ", ".join(f"{k} {v:.3f}" for k, v in acc.items()),
        f"conditions with at least one matched obligation: {len(covered)}/{len(gold_refs)}",
        split_line(gold, pred),
    ]
    matched_p = {id(q) for _, q in pairs}
    matched_g = {id(g) for g, _ in pairs}
    missed = [g for g in gold if id(g) not in matched_g]
    extra = [q for q in pred if id(q) not in matched_p]
    lines.append(f"missed gold items ({len(missed)}): " + "; ".join(f"{g['ref']}{g['sub']}:{g['action']}" for g in missed))
    lines.append(f"unmatched predictions ({len(extra)}): " + "; ".join(f"{q['ref']}{q['sub']}:{q['action']}" for q in extra))
    out = "\n".join(lines)
    print(out)
    if len(sys.argv) > 3:
        open(sys.argv[3], "w", encoding="utf-8").write(out + "\n")


if __name__ == "__main__":
    main()
