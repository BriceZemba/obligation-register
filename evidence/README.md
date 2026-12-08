# Evidence

Each number in the main README comes from one of these files. Run the scripts from the repository root after `npm install`.

| Claim | File | How to reproduce |
|---|---|---|
| 5 of 5 due dates equal the auditor's (EPBC 2017/8072 audit) | [`audit_replay_act_2017_8072.txt`](audit_replay_act_2017_8072.txt) | `node evidence/audit_replay_act_2017_8072.mjs .` |
| 98 of 98 quotes found word for word in their condition; one changed word is caught 98 of 98 times | [`results/quote_check_narrabri.txt`](results/quote_check_narrabri.txt) | `node evidence/quote_check.mjs .` |
| England and Wales bank holidays: 75 of 75 against the GOV.UK list, 2021 to 2029 | [`results/uk_holidays_check.txt`](results/uk_holidays_check.txt) | `node evidence/uk_holidays_check.mjs .` (official list in [`data/govuk-bank-holidays.json`](data/govuk-bank-holidays.json), Open Government Licence v3.0) |
| Deadline arithmetic (business days, months, before/after) | [`deadline_check.mjs`](deadline_check.mjs) | `node evidence/deadline_check.mjs .` |
| Condition counts per permit, no AI: 10 permits (6 EPBC approvals, 2 Environment Agency, 2 SEPA) | [`results/segment_check_ten_permits.txt`](results/segment_check_ten_permits.txt) | `node evidence/segment_check.mjs . approval.pdf` (PDF links in [SOURCES.md](SOURCES.md)) |
| Public holidays of all eight Australian states and territories: 2026 equals the Fair Work Ombudsman list | [`data/fairwork-2026-public-holidays.json`](data/fairwork-2026-public-holidays.json) | `npm test` (test/holidays.test.mjs) |
| 82 of 83 rows of the operator's compliance table covered | [`results/forge_vs_operator_table.txt`](results/forge_vs_operator_table.txt) | Forge run output compared with the operator's Annual Compliance Report 2025 |
| Signs of events: 7 of 10 events that happened get a sign, 0 of 13 that did not (Vickery 2025, operator's comments as documents) | [`results/event_signs_vickery.txt`](results/event_signs_vickery.txt) | `node evidence/event_signs_check.mjs . report.pdf` (triggers read back from Jira in [`data/vickery_triggers_env.csv`](data/vickery_triggers_env.csv)) |
| Vickery: 37 of 37 conditions covered; N/A proposal against the operator's 2025 table | [`results/vickery_vs_operator_table.txt`](results/vickery_vs_operator_table.txt) | `node evidence/vickery_operator_check.mjs . report.pdf` (register read back from Jira in [`data/vickery_register_env.csv`](data/vickery_register_env.csv); report link in [SOURCES.md](SOURCES.md)) |
| F1 0.933 against hand labels | [`results/score_gold1_vs_forge.txt`](results/score_gold1_vs_forge.txt) | `python evidence/scoring/score.py evidence/scoring/gold/narrabri_gold.xlsx evidence/scoring/narrabri_pred_forge_sonnet55.json` |
| Two annotators agree at F1 0.990; the app scores F1 0.944 against the second sheet | [`results/agreement_gold1_vs_gold2.txt`](results/agreement_gold1_vs_gold2.txt), [`results/score_gold2_vs_forge.txt`](results/score_gold2_vs_forge.txt) | `python evidence/scoring/score.py evidence/scoring/gold/narrabri_gold.xlsx evidence/scoring/gold/narrabri_gold_annotator2.xlsx`, then `python evidence/scoring/score.py evidence/scoring/gold/narrabri_gold_annotator2.xlsx evidence/scoring/narrabri_pred_forge_sonnet55.json` |
| Run-to-run agreement of two extraction runs (F1 0.980) | [`results/agreement_v3_vs_forge.txt`](results/agreement_v3_vs_forge.txt) | Agreement between two model runs, not accuracy |

**Labels.** `scoring/gold/narrabri_gold.xlsx` holds 97 obligations in 52 conditions of EPBC 2019/8427, labelled by hand without AI. `scoring/narrabri_pred_forge_sonnet55.json` is the extraction made by the app inside Forge. Matching rules are described at the top of `scoring/score.py`.
