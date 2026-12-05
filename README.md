# Obligation Register for Jira

**Turn an environmental approval PDF into a Jira register: one work item per obligation, each with the quoted clause, its page, its deadline rule and who must receive it. A Rovo agent then answers what is due, starts deadline clocks when an event happens, and drafts the annual compliance table in Confluence.**

Built on Atlassian Forge for Codegeist 2026, category *Apps for Specialized Industries*.

![A work item created from condition 19 of the Narrabri approval: quoted clause, page, action, timing and deadline rule](docs/img/work-item.jpg)

---

## The problem

A mine, quarry or wind farm cannot operate without an environmental approval. The approval is a PDF of 10 to 50 pages with dozens of numbered conditions, for example:

- "notify the department in writing within 10 business days of becoming aware of the exceedance";
- "publish the approved plan on the website within 5 business days of its approval";
- "must not clear more than 3.6 ha of *Bertya opponens* habitat".

Every year the holder must publish a **compliance report**: one row per condition, compliant or not, with the evidence. Operators publish these tables (Whitehaven Coal does for Narrabri, Vickery and Tarrawonga), and someone has to rebuild them every year from the conditions and the evidence.

The conditions that are easiest to miss are the ones that **only start when something happens**: a plan is approved, an exceedance is detected, the department sends a request. They have no date until the event, so a spreadsheet cannot remind anyone.

These misses are real. In its 2024 compliance audit of EPBC 2017/8072 (a road project in the ACT), the Australian environment department found 5 of 28 conditions non-compliant. **All 5 were missed deadlines**: plans submitted 2 to 18 months late, a plan published 12 business days late, records sent 8 weeks late, compliance reports published after 30 August three years running. A national audit of offset conditions found 1 approval in 7 non-compliant or potentially non-compliant ([summary](https://www.hsfkramer.com/it/notes/environmentaustralia/2024-posts/env-offsets-audit-finds-non-comp-with-offset-cond-for-1-in-7-EPBC-approv)).

## What the app does

| Step | Where | What happens |
|---|---|---|
| 1. Read | Jira global page | Reads the approval PDF (a public sample, or any PDF attached to a work item) and finds the numbered conditions **without AI**: `1.`, `1)`, `1.1.1`, schedules that restart their numbering. Repeated or skipped numbers are reported, not hidden. |
| 2. Extract | Forge LLM | Splits each condition into atomic obligations: action (notify, submit, publish, limit, monitor...), timing, deadline or frequency, triggering event, recipient, whether it applies only if something happens, and the **exact quote** with its page. |
| 3. Review and create | Jira | You review the table, choose a project, and the app creates one work item per obligation under one parent per approval. Each item carries the quote, a field table, the full condition text and an indexed entity property, so JQL works: `obligationAction = notify`, `obligationCondition = "19"`. Running it again skips the obligations already in the register (same condition, sub-item and action). |
| 4. Report | Confluence | Drafts the annual compliance table for a reporting period, in the layout operators publish (Condition, Requirement, Compliance status, Evidence). Each row links its work items and proposes a status from Jira data. **It never declares compliance**: it flags rows for a human to review. |

### The Rovo agent: "Obligation Register"

| Action | Example request | What it does |
|---|---|---|
| `find-obligations` | "What must we notify the department about, and how fast?" | Filters the register by approval, condition, action, recipient, owner or text. |
| `due-soon` | "What is due in the next 30 days?" | Lists overdue and upcoming obligations, and reminds you that event-driven ones have no date yet. |
| `start-clock` | "The Impact Response Plan was approved today. Start the clocks." | Finds the obligations tied to that event, **asks you to confirm**, then sets each due date from its rule (for example 5 business days, skipping weekends and public holidays) and records the event in a comment. |
| `draft-compliance-table` | "Draft the 2026 compliance table for Narrabri in the ENVC space." | Builds the table and creates the Confluence page. |

![The Rovo agent answering "What is due in the next 30 days?" next to the app page](docs/img/rovo-due-soon.jpg)

![Draft compliance table created in Confluence: one row per condition, draft status, linked work items](docs/img/confluence-table.jpg)

## Measured, not claimed

Every number below comes from a script or a read-back of Jira and Confluence through their REST APIs. The scripts and outputs are in [`evidence/`](evidence).

| What was measured | Result |
|---|---|
| Coverage against the operator's own published compliance table (Narrabri, EPBC 2019/8427) | **82 of 83** condition rows found by the Forge run, none added that the table lacks ([output](evidence/results/forge_vs_operator_table.txt)) |
| Accuracy against hand labels (97 obligations in 52 conditions, labelled without AI) | Detection **F1 0.933** (precision 0.929, recall 0.938). Fields on matched pairs: recipient 0.978, only-if 0.989, timing 0.868, deadline 0.824 ([output](evidence/results/score_gold1_vs_forge.txt)). One annotator so far; a second annotator's labels are being compared. |
| Replay of the 2024 department audit of EPBC 2017/8072 | The app's due date equals the auditor's on **5 of 5** non-compliant conditions. One case needs ACT public holidays: weekends only would give 21 Jan 2022 instead of 27 Jan ([output](evidence/audit_replay_act_2017_8072.txt)) |
| Condition reader, no AI, on 6 permits from 2 countries | Narrabri 52/52, Vickery 37/37, Narrabri 2009 14/14, Tarrawonga 38/38, and two UK Environment Agency permits 48/48 and 52/52 (`1.1.1` numbering) |
| End to end in Forge, Narrabri sample | 25-page PDF read in about 6 s, **99 obligations** extracted in 31.6 s, 99 work items created under one parent |
| End to end in Forge, a UK permit attached to a work item | 48 conditions, 70 obligations in 25.5 s, 70 work items. `obligationCondition = "4.3.4"` returns "notify the Environment Agency ... within 14 days" |
| End to end on an unseen PDF in a team-managed project | Narrabri 2009 variation (scanned cover page): 14 conditions in 3.4 s, 41 obligations in 27.4 s, 41 work items under the project's own parent type |
| Compliance table, Narrabri 2026 | 69 rows from 99 obligations, every row linked to its work items |
| Second permit against the operator's published compliance table (Vickery, EPBC 2016/7649, report for 2025) | **37 of 37** conditions have work items (62 in all). With no event recorded yet, the draft proposes "Not triggered (N/A)" for **13 of the 15** conditions the operator marked Not applicable. It also proposes N/A for 10 conditions the operator reports Compliant: their event happened in 2025, and the app only learns that when someone starts the clock ([output](evidence/results/vickery_vs_operator_table.txt)) |

## Try it

**Install:** [installation link](https://developer.atlassian.com/console/install/f6d8f70b-5220-4d54-b7bb-d08dc5f99799?signature=AYABeCjxDCs%2B2ZgOOEg7Yx06QO4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucByIlqKbTVcqw1IkanAyNI4AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBKVJElPcjSo1UhxoAIBEIA7djtIojxdUq%2FWCfOmJ4hiPcMXP%2F3HpBqOxpJL%2BIngyxkBJm8ghy5k7sdV%2BOtvjcXphBktG1pPm7LwYPMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFmlOeufpfFaZ8hwmgHcHv2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKDvEW1aPo2Tw5VYJAgEQgDvk7vTDaMKP5uBAgW0i7v8EUFLllXE5EUThLz571fa0XfXgHdLsRVze2qKkN0S6ingpAAyMTyD%2F2lHySQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAd%2BDVRT4%2Ffo%2FZbMXeLFOMAMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwyka1B9EUG%2F5vizNICARCAO4ju51WdZ9s%2Blobfpt1aH7LZfYYv5Mve3hPot4Ef5CYWXz1Umqt4LuSe0WBsT4Mhr9aXhphhLdxOrwS7AgAAAAAMAAAQAAAAAAAAAAAAAAAAAH0vgcWXm4kw4JkpDmchML3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLPrRYgTgUEMIg5dxyprXyUW2FkbOlAENZ%2B5rnlDO9zqYqb0yUaUya6DPtTxDmGTGtPYnFE7qpH0KrsyJJjH0%2FueSY%3D&product=jira&product=confluence) (Jira and Confluence; Rovo must be enabled on the site, Standard plan or above). Then open **Apps → Obligation register** in Jira.

The site needs Confluence for step 4 (compliance table). If the install says "Installation failed" for Confluence, the site has no Confluence yet: add it at admin.atlassian.com → Apps → Add app → Confluence (the Free plan is enough), then open the installation link again and tick Confluence. Jira keeps working in the meantime.

Five minutes with the sample:

1. Keep **Sample: Narrabri Stage 3** and click **Read the conditions**. You should see 52 conditions on pages 2 to 9.
2. Click **Extract obligations**. About 30 seconds later you get about 99 obligations in a review table.
3. Choose a project and click **Create work items**. Open the register with the link shown.
4. Open **Ask Rovo**, switch to the **Obligation Register** agent and try the conversation starters.
5. In step 4 of the app page, choose the approval and click **Preview**, then **Create the Confluence page** if Confluence is on the site.

With your own approval: attach a text PDF to any work item, choose **A PDF attached to one of your work items**, type its key and click **Find PDFs**. Check the approval name the app proposes before extracting.

## How it works

```mermaid
flowchart LR
  PDF[Approval PDF<br/>sample or attachment] --> R[Condition reader<br/>unpdf + rules, no AI]
  R --> Q[Async queue<br/>9 conditions per batch]
  Q --> L[Forge LLM<br/>obligations + quotes]
  L --> V[Review table<br/>UI Kit]
  V --> J[Jira work items<br/>entity property, JQL aliases]
  J --> A[Rovo agent<br/>4 actions]
  J --> C[Confluence page<br/>compliance table draft]
  A -->|start-clock| J
```

- **Forge modules:** `jira:globalPage` (UI Kit), `rovo:agent` with 4 `action` modules, `llm`, `consumer` on an async `queue`, `jira:entityProperty` with 8 search aliases.
- **The reader runs before any AI.** Condition numbers come from the text, so a condition cannot be invented or merged by the model. The model only reads the conditions it is given and must return each one's reference; anything that does not map back is dropped.
- **Deadlines are computed, not generated.** `src/lib/deadline.js` and `src/lib/holidays.js` turn "5 business days", "6 months" or "30 August each year" into dates. Business days skip weekends and public holidays (Australia national, NSW, ACT, including Easter and substitute days). One-off dates with a year are kept exactly.
- **Permissions:** every Jira and Confluence call runs as the user (`asUser`), so the app and the agent only see and change what that user can.
- **Long documents:** conditions are stored in parts to stay within the Forge storage limit. A batch that never returns is reported as failed after 16 minutes instead of waiting forever.
- **Projects differ:** if a project's create screen has no Due date or Labels field, the work items are created without them and the app says so.

## Limits

- **Text PDFs only.** Scanned pages are not read (no OCR). A scanned cover page is fine; scanned conditions are not.
- **Accuracy is measured on one approval** (Narrabri) with one annotator so far. Coverage on the other permits is counted against condition numbers, not against hand labels.
- **Public holidays** are built in for Australia (national), New South Wales and the ACT. Elsewhere business days skip weekends only, and the comment on the work item says so.
- **Statuses in the compliance table are proposals** from Jira data (status, attachments, links, comments). A human decides compliance.
- **Check the quote.** Every work item quotes the source clause and links the full condition text so it can be checked against the approval.

## Data and privacy

The app reads only the PDF you choose and the work items of the register. Extracted conditions and job results are kept in the app's Forge storage. AI extraction uses the Forge LLM inside the Atlassian platform. The only outside address the app contacts is `whitehavencoal.com.au`, to download the public sample approval. Full policy: [PRIVACY.md](PRIVACY.md).

## Repository

```
manifest.yml          Forge modules, scopes, Rovo agent and actions
src/index.js          resolvers: read, extract (queue consumer), create the register
src/agent.js          Rovo actions: find-obligations, due-soon, start-clock, draft-compliance-table
src/compliance.js     compliance table: Jira search, Confluence page
src/lib/              pure functions: condition reader, extraction, register fields,
                      deadlines, public holidays, compliance statuses
src/frontend/         UI Kit page
resource/agent/       agent prompt
evidence/             scripts and outputs behind every number above
docs/img/             screenshots
```

## Develop

Requires Node.js 22 and the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/).

```sh
npm install
forge register        # once, to get your own app id
forge deploy -e development
forge install         # choose your site, Jira (and Confluence for step 4)
```

Rovo must be enabled on the site for the agent.

Re-run the checks from the repository root:

```sh
node evidence/deadline_check.mjs .
node evidence/audit_replay_act_2017_8072.mjs .
node evidence/segment_check.mjs . path/to/approval.pdf
python evidence/scoring/score.py evidence/scoring/gold/narrabri_gold.xlsx evidence/scoring/narrabri_pred_forge_sonnet55.json
```

The scoring script needs `openpyxl`. Approval PDFs are public; their sources are listed in [`evidence/SOURCES.md`](evidence/SOURCES.md).

## License

[MIT](LICENSE)
