"""Coverage of the operator's own compliance table by the app's extraction (Narrabri, EPBC 2019/8427).

Usage, from the repository root:
  python evidence/operator_table_check.py evidence/data/narrabri_acr2025_row_keys.txt evidence/scoring/narrabri_pred_forge_sonnet55.json
To rebuild the row keys from the operator's report (link in evidence/SOURCES.md):
  python evidence/pdf_text.py acr2025.pdf > acr2025.txt
  python evidence/operator_table_check.py --keys acr2025.txt > evidence/data/narrabri_acr2025_row_keys.txt

A row key is the "Condition Number / Reference" cell of Table 3 of the 2025 Annual Compliance Report:
a condition number, with a letter when the operator reports a sub-item on its own row ("2a").
A key is covered when the extraction has an obligation of that condition and, for a lettered key,
of that sub-item. This measures how much of the operator's table the register covers, which depends
mostly on the condition reader and the split into obligations; it says nothing about the action,
deadline or recipient of each obligation (see evidence/scoring/score.py for those).
"""
import json
import re
import sys

LAST_CONDITION = 52  # the approval has 52 conditions; Table 3 ends with condition 52


def keys_from_report(path):
    text = open(path, encoding="utf-8").read()
    start = text.index("TABLE 3: COMPLIANCE WITH CONDITIONS")
    lines = text[start:].splitlines()
    keys = []
    for i, line in enumerate(lines):
        m = re.fullmatch(r"\s*(\d{1,2})([a-z]?)\s*", line)
        if not m:
            continue
        # A row key is followed by the condition's text; a number inside a sentence or a data
        # table ("23" then "July", "0" then "7.5") is followed by a short fragment instead.
        nxt = next((l.strip() for l in lines[i + 1:] if l.strip()), "")
        if len(nxt) < 15:
            continue
        k = (int(m.group(1)), m.group(2))
        if k not in keys:
            keys.append(k)
        if k[0] == LAST_CONDITION:
            break
    return keys


def load_keys(path):
    keys = []
    for line in open(path, encoding="utf-8"):
        m = re.fullmatch(r"(\d{1,2})([a-z]?)", line.strip())
        if m:
            keys.append((int(m.group(1)), m.group(2)))
    return keys


def main():
    if sys.argv[1] == "--keys":
        for n, s in keys_from_report(sys.argv[2]):
            print(f"{n}{s}")
        return
    keys = load_keys(sys.argv[1])
    pred = json.load(open(sys.argv[2], encoding="utf-8"))
    have = {(int(float(p["ref"])), str(p.get("sub") or "").strip().lower().strip("()")) for p in pred if re.fullmatch(r"\d+(\.0)?", str(p["ref"]))}
    refs = {n for n, _ in have}
    covered = [k for k in keys if (k[0] in refs if not k[1] else k in have)]
    missing = [f"{n}{s}" for n, s in keys if (n, s) not in covered]
    extra = sorted({n for n in refs if n not in {k[0] for k in keys}})
    print(f"operator row keys: {len(keys)}; covered by the extraction: {len(covered)}")
    print(f"keys not covered: {missing}")
    print(f"conditions in the extraction that the operator's table lacks: {extra}")


if __name__ == "__main__":
    main()
