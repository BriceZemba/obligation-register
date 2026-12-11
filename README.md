# Obligation Register for Jira

**Turn an environmental approval PDF into a Jira register: one work item per obligation, each with the quoted clause, its page, its deadline rule and who must receive it. A Rovo agent then answers what is due, starts deadline clocks when an event happens, and drafts the annual compliance table in Confluence.**

[![Demo video, 3:38](https://img.youtube.com/vi/PzSsA3NWRqc/maxresdefault.jpg)](https://youtu.be/PzSsA3NWRqc)

**Demo video (3:38):** https://youtu.be/PzSsA3NWRqc

| | |
|---|---|
| Install | [Installation link](https://developer.atlassian.com/console/install/f6d8f70b-5220-4d54-b7bb-d08dc5f99799?signature=AYABeCjxDCs%2B2ZgOOEg7Yx06QO4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucByIlqKbTVcqw1IkanAyNI4AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBKVJElPcjSo1UhxoAIBEIA7djtIojxdUq%2FWCfOmJ4hiPcMXP%2F3HpBqOxpJL%2BIngyxkBJm8ghy5k7sdV%2BOtvjcXphBktG1pPm7LwYPMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFmlOeufpfFaZ8hwmgHcHv2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKDvEW1aPo2Tw5VYJAgEQgDvk7vTDaMKP5uBAgW0i7v8EUFLllXE5EUThLz571fa0XfXgHdLsRVze2qKkN0S6ingpAAyMTyD%2F2lHySQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAd%2BDVRT4%2Ffo%2FZbMXeLFOMAMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwyka1B9EUG%2F5vizNICARCAO4ju51WdZ9s%2Blobfpt1aH7LZfYYv5Mve3hPot4Ef5CYWXz1Umqt4LuSe0WBsT4Mhr9aXhphhLdxOrwS7AgAAAAAMAAAQAAAAAAAAAAAAAAAAAH0vgcWXm4kw4JkpDmchML3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLPrRYgTgUEMIg5dxyprXyUW2FkbOlAENZ%2B5rnlDO9zqYqb0yUaUya6DPtTxDmGTGtPYnFE7qpH0KrsyJJjH0%2FueSY%3D&product=jira&product=confluence) (Jira and Confluence) |
| Category | Codegeist 2026, Apps for Specialized Industries; bonus prize Best Agents |
| Built with | Forge (UI Kit global page, async queue and consumer, Forge LLM, entity properties with JQL aliases), Jira, Confluence REST v2, Rovo agent with 4 actions |
| Needs | Jira. Confluence for the compliance table. Rovo (Standard plan or above) for the agent; steps 1 to 4 of the app page work on the Free plan |
| Headline result | The operator's own published compliance table: **79 of 80** rows found (Narrabri). A government audit replayed: given each condition's rule as the audit states it, the app's date calculation gives the auditor's due date on **5 of 5** missed deadlines |

![A work item created from condition 19 of the Narrabri approval: quoted clause, page, action, timing and deadline rule](docs/img/work-item.jpg)

## For judges

Each criterion weighs 20%. The middle column is the judging question, shortened.

| Criterion | The question | Where to look |
|---|---|---|
| Technological implementation | A genuine, non-trivial app, not a wrapper or one hardcoded demo path? | It runs on your own PDF, not only the bundled sample: the condition reader passes on [11 permits from 2 countries](#measured-not-claimed), and a UK permit and an unseen PDF ran end to end. The install link was tested on a new Free site. Code: [`manifest.yml`](manifest.yml) (global page, queue and consumer, Forge LLM, entity property with 8 JQL aliases, Rovo agent with 4 actions) and [`src/lib/`](src/lib) (condition reader, deadlines, public holidays, quote and deadline-direction checks, compliance statuses: pure functions covered by 84 unit tests, `npm test`). See also [How Atlassian is used](#how-atlassian-is-used) |
| Design | A complete, coherent product, not a proof of concept? | One path from the approval PDF to the yearly report, in four numbered steps on one app page: read the conditions, review and correct before anything is written, create the work items, draft the Confluence table. The Rovo agent then works on the same register. [See it work](#see-it-work), [What the app does](#what-the-app-does), [what the agent will not do](#what-it-will-not-do) |
| Potential impact | A credible, specific case for a real problem and a real audience, addressed by what is shown? | Who it is for: the environmental officer of a mine, quarry or energy project, or the consultant who keeps several clients' approvals. [The problem](#the-problem): all 5 failures in a 2024 government audit were missed deadlines, and a compliance officer describes the Excel register the app replaces. Checked against the compliance table the operator itself publishes: [79 of 80 rows found](#measured-not-claimed) |
| Innovation | Creative, and different from existing concepts? | [Deadlines that start with an event](#how-it-works): they have no date until the event happens, so a spreadsheet cannot remind anyone; the agent starts the clock when told, and the draft table lists the conditions still waiting for their event. [How it differs](#how-it-differs) from EHS suites and Marketplace compliance apps |
| Presentation | Does the video show it working end to end, and say what problem, for whom and why? | [The demo video (3:38)](https://youtu.be/PzSsA3NWRqc), with chapters and English subtitles: the problem and who it is for, then the whole path from the PDF to the Confluence table, then how it was checked. In this README: [The problem](#the-problem), [What the app does](#what-the-app-does), [Measured, not claimed](#measured-not-claimed), [Limits](#limits) |

## See it work

About 10 minutes, with the public sample approval; no document of your own is needed.

1. Install with the [installation link](https://developer.atlassian.com/console/install/f6d8f70b-5220-4d54-b7bb-d08dc5f99799?signature=AYABeCjxDCs%2B2ZgOOEg7Yx06QO4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucByIlqKbTVcqw1IkanAyNI4AAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDBKVJElPcjSo1UhxoAIBEIA7djtIojxdUq%2FWCfOmJ4hiPcMXP%2F3HpBqOxpJL%2BIngyxkBJm8ghy5k7sdV%2BOtvjcXphBktG1pPm7LwYPMAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFmlOeufpfFaZ8hwmgHcHv2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKDvEW1aPo2Tw5VYJAgEQgDvk7vTDaMKP5uBAgW0i7v8EUFLllXE5EUThLz571fa0XfXgHdLsRVze2qKkN0S6ingpAAyMTyD%2F2lHySQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAd%2BDVRT4%2Ffo%2FZbMXeLFOMAMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwyka1B9EUG%2F5vizNICARCAO4ju51WdZ9s%2Blobfpt1aH7LZfYYv5Mve3hPot4Ef5CYWXz1Umqt4LuSe0WBsT4Mhr9aXhphhLdxOrwS7AgAAAAAMAAAQAAAAAAAAAAAAAAAAAH0vgcWXm4kw4JkpDmchML3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLPrRYgTgUEMIg5dxyprXyUW2FkbOlAENZ%2B5rnlDO9zqYqb0yUaUya6DPtTxDmGTGtPYnFE7qpH0KrsyJJjH0%2FueSY%3D&product=jira&product=confluence) and open **Apps → Obligation register** in Jira.
2. Keep **Sample: Narrabri Stage 3** and click **Read the conditions**. You should see 52 conditions on pages 2 to 9, read without AI.
3. Click **Extract obligations**. In 30 seconds to 2 minutes you get about 99 obligations in a review table, with a line saying how many quotes were found word for word in their condition.
4. Choose the Jira space for the register and click **Create 99 work items** (the button shows the count). Creating about 100 work items takes around 2 minutes; the button shows the progress, then stays disabled. Open the register with the link shown. Try JQL: `obligationAction = notify`.
5. Open **Ask Rovo** and switch to the **Obligation Register** agent (if it is not in the list shown, type `Obligation` in the agent search). Try "The Impact Response Plan was approved today. Start the clocks." It lists the obligations tied to that event and asks you to confirm before it sets any date.
6. In step 4 of the app page, choose the approval, a reporting period and a Confluence space, click **Preview**, then **Create the Confluence page**.

<table>
<tr><td colspan="2" align="center"><b>A deadline that contradicts its clause is flagged</b><br><img src="docs/img/review-check-deadline.jpg" width="100%" alt="Review table: condition 32 reads &quot;5 years before&quot; where the clause says after, marked check deadline"></td></tr>
<tr><td width="50%" align="center" valign="top"><b>The Edit window, where the deadline can be corrected before anything is created</b><br><img src="docs/img/edit-deadline.jpg" width="100%" alt="Edit window for condition 32 with the deadline fields"></td><td width="50%" align="center" valign="top"><b>One obligation, one work item</b><br><img src="docs/img/work-item.jpg" width="100%" alt="Work item with the quoted clause and its fields"></td></tr>
<tr><td width="50%" align="center" valign="top"><b>The agent answers what is due</b><br><img src="docs/img/rovo-due-soon.jpg" width="100%" alt="The Rovo agent answering &quot;What is due in the next 30 days?&quot;"></td><td width="50%" align="center" valign="top"><b>The agent asks before it starts a clock</b><br><img src="docs/img/rovo-start-clock.jpg" width="100%" alt="The Rovo agent listing the two obligations tied to the Impact Response Plan approval and asking for confirmation"></td></tr>
<tr><td colspan="2" align="center"><b>The compliance table, drafted in Confluence</b><br><img src="docs/img/confluence-table.jpg" width="100%" alt="Draft compliance table in Confluence, one row per condition"></td></tr>
</table>

With your own approval: attach a text PDF to any work item, choose **A PDF attached to one of your work items**, type its key and click **Find PDFs**. Check the approval name the app proposes before extracting.

On a new site, Jira first shows a few welcome pop-ups: close them. If the install says "Installation failed" for Confluence, the site has no Confluence yet: add it at admin.atlassian.com → Apps → Add app → Confluence (the Free plan is enough), then open the installation link again and tick Confluence. Jira keeps working in the meantime.

## The problem

A mine, quarry or wind farm cannot operate without an environmental approval. The approval is a PDF of 10 to 50 pages with dozens of numbered conditions, for example:

- "notify the department in writing within 10 business days of becoming aware of the exceedance";
- "publish the approved plan on the website within 5 business days of its approval";
- "must not clear more than 3.6 ha of *Bertya opponens* habitat".

Every year the holder must publish a **compliance report**: one row per condition, compliant or not, with the evidence. Operators publish these tables (Whitehaven Coal does for Narrabri, Vickery and Tarrawonga), and someone has to rebuild them every year from the conditions and the evidence.

The conditions that are easiest to miss are the ones that **only start when something happens**: a plan is approved, an exceedance is detected, the department sends a request. They have no date until the event, so a spreadsheet cannot remind anyone.

These misses are real. In its 2024 compliance audit of EPBC 2017/8072 (a road project in the ACT), the Australian environment department found 5 of 28 conditions non-compliant. **All 5 were missed deadlines**: plans submitted 2 to 18 months late, a plan published 12 business days late, records sent 8 weeks late, compliance reports published after 30 August three years running. A national audit of offset conditions found 1 approval in 7 non-compliant or potentially non-compliant ([summary](https://www.hsfkramer.com/it/notes/environmentaustralia/2024-posts/env-offsets-audit-finds-non-comp-with-offset-cond-for-1-in-7-EPBC-approv)).

An environmental compliance officer wrote about the app:

> "Currently we maintain a manual Obligations Register in Excel and chase action owners via email, which gets messy fast when an approval has 30+ conditions and sub-clauses. Automating the initial breakdown into Jira with the exact quote, page number, and deadline rule would save a ton of setup time, and generating the Annual Compliance Report table automatically is where the real value is. My only caution would be making sure users can review and tweak the AI-extracted deadline rules before publishing, because regulatory wording around "commencement" or "business days" often has nuances."
>
> Environmental Compliance Officer (quoted with permission, by role only)

An environmental approvals and compliance lead, who asked not to be named, estimates that building this register by hand from an EPBC-type approval (30 to 100+ conditions and sub-clauses, plus annexed management plans) takes **2 days to 2 weeks of actual work, about 15 to 60 hours**. On the bundled Narrabri sample, the app produces a first draft in under a minute (52 conditions read in about 6 s, 99 obligations extracted in about 30 s). A person still reviews that draft; the review time has not been measured.

## How it differs

Enterprise EHS suites (Enablon, Intelex, Cority) already keep obligation registers, outside Jira. The compliance apps on the Atlassian Marketplace track audits, controls and policies; a search on 3 December 2026 found none that reads a permit or an approval. This app is for the small team or consultant who already works in Jira: the register is ordinary work items, every obligation keeps its exact quote and page, deadlines that start with an event get a date when the agent is told the event happened, and the accuracy is published with the scripts to check it.

## What the app does

| Step | Where | What happens |
|---|---|---|
| 1. Read | Jira global page | Reads the approval PDF (a public sample, or any PDF attached to a work item) and finds the numbered conditions **without AI**: `1.`, `1)`, `1.1.1`, inserted conditions such as `34A`, schedules that restart their numbering. In variation tables, the left column ("Original dated 11/3/2013") is removed from the condition text. Repeated or skipped numbers are reported, not hidden. Pages with no text (scanned) are named, and damaged characters are marked as unreadable. |
| 2. Extract | Forge LLM | Splits each condition into atomic obligations: action (notify, submit, publish, limit, monitor...), timing, deadline or frequency, triggering event, recipient, whether it applies only if something happens, and the **exact quote** with its page. The app then checks each quote word for word against the condition text, flags quotes that look cut short, and flags deadlines read as "before" an event where the text says "after" (or the reverse). The review table shows each quoted clause under its obligation. |
| 3. Review and create | Jira | You review the table and can correct the action, the recipient and the deadline rule (kind of deadline, length of time, event) with **Edit** in its row; the work item then says what the model had read and gets the label `action-edited`, `recipient-edited` or `deadline-edited`. You choose the Jira space, and the app creates one work item per obligation under one parent per approval. Each item carries the quote, a field table, the full condition text and an indexed entity property, so JQL works: `obligationAction = notify`, `obligationCondition = "19"`. Running it again skips the obligations already in the register (same condition, sub-item and action), and says so before creating. After a page reload, the page reopens your last extraction with its corrections. |
| 4. Report | Confluence | Drafts the annual compliance table for a reporting period, in the layout operators publish (Condition, Requirement, Compliance status, Evidence). Each row links its work items and proposes a status from Jira data. **It never declares compliance**: it flags rows for a human to review, and names the conditions that are N/A only because no event is recorded. For those, it searches the work items and Confluence pages of the period for **signs of the event** and shows them to check. |

### The Rovo agent: "Obligation Register"

| Action | Example request | What it does |
|---|---|---|
| `find-obligations` | "What must we notify the department about, and how fast?" | Filters the register by approval, condition, action, recipient, text, or whether it has an owner. When several approvals match and the question names none, it asks which one. |
| `due-soon` | "What is due in the next 30 days?" | Lists overdue and upcoming obligations, and reminds you that event-driven ones have no date yet. |
| `start-clock` | "The Impact Response Plan was approved today. Start the clocks." | Finds the obligations tied to that event, **asks you to confirm**, then sets each due date from its rule (for example 5 business days, skipping weekends and public holidays) and records the event in a comment. |
| `draft-compliance-table` | "Draft the 2026 compliance table for Narrabri in the ENVC space." | Builds the table and creates the Confluence page, then asks whether the events of the N/A rows really did not happen, starting with those it found a sign of. |

## How it works

```mermaid
flowchart LR
  PDF[Approval PDF<br/>sample or attachment] --> R[Condition reader<br/>unpdf + rules, no AI]
  R --> Q[Async queue<br/>9 conditions per batch]
  Q --> L[Forge LLM<br/>obligations + quotes]
  L --> K[Quote check<br/>word for word, no AI]
  K --> V[Review table<br/>UI Kit]
  V --> J[Jira work items<br/>entity property, JQL aliases]
  J --> A[Rovo agent<br/>4 actions]
  J --> C[Confluence page<br/>compliance table draft]
  A -->|start-clock| J
```

- **The reader runs before any AI.** Condition numbers come from the text, so a condition cannot be invented or merged by the model. The model only reads the conditions it is given and must return each one's reference; anything that does not map back is dropped.
- **A person can correct each obligation before anything is written.** In the review table, Edit changes the action, the recipient, the kind of deadline, its length of time and its event; the direction check runs again on the correction. The work item keeps the model's reading in its description and gets the label `action-edited`, `recipient-edited` or `deadline-edited`, so a reviewer can see what was changed ([`src/lib/edit.js`](src/lib/edit.js)).
- **Quotes are checked after the AI.** [`src/lib/quote.js`](src/lib/quote.js) looks for each quote in its condition text, ignoring only typography (curly quotes, dashes, line breaks, case). A quote that is not found gets the label `quote-not-found` and a warning on the work item. A quote found but cut short ("must publish a report on their") gets `quote-cut`.
- **Deadline direction is checked against the text.** [`src/lib/timing.js`](src/lib/timing.js) finds the deadline's length of time in the condition text, or, when there is none, the words of the event ("the date of this approval"), and reads the words around it ("after", "from", "prior to"). If the model said "before" (an event or commencement) and every mention says "after" (or the reverse), the row is marked "check deadline" and the work item gets `check-deadline`. It never changes the model's answer.
- **Deadlines are computed, not generated.** [`src/lib/deadline.js`](src/lib/deadline.js) and [`src/lib/holidays.js`](src/lib/holidays.js) turn "5 business days", "6 months" or "30 August each year" into dates. Business days skip weekends and the public holidays of the region chosen in step 2: each Australian state and territory (EPBC approvals define a business day by the state or territory of the action), England and Wales, Scotland, Northern Ireland, Ireland or New Zealand, with Easter and substitute days. The region is guessed from the PDF and can be changed. One-off dates with a year are kept exactly.
- **Event-driven obligations wait for their event.** They have no due date until someone tells the agent the event happened; then each date comes from its rule, and a comment records the event and the rule. Before the yearly table proposes N/A for such a condition, the app searches the work items and Confluence pages of the period for the event's words ("approval" with "Water Management Plan", say) and shows what it finds as signs to check. A sign is never taken as the event: the user decides and starts the clock.
- **Long documents:** conditions are stored in parts to stay within the Forge storage limit. A batch that never returns is reported as failed after 16 minutes instead of waiting forever.
- **Projects differ:** if a project's create screen has no Due date or Labels field, the work items are created without them and the app says so.

## How Atlassian is used

| Product or module | What it does here |
|---|---|
| `jira:globalPage` (UI Kit) | The four steps: read, extract, review and create, draft the compliance table |
| `consumer` on the queue `extract-queue` | Extraction in batches of 9 conditions, so a 50-page approval does not hit the function time limit |
| `llm` (Forge LLM) | Turns each condition into obligations with their quote; the model is chosen from the list the platform returns |
| `jira:entityProperty` with 8 search aliases | `obligationAction`, `obligationCondition`, `obligationApproval` and others in JQL |
| Jira REST (bulk create, search, attachments) | Creates the register as the user, reads attached PDFs, reads the register back for the agent and the table, and searches the period's work items for signs of events |
| `rovo:agent` and 4 `action` modules | The Obligation Register agent: find, due soon, start the clock (an UPDATE action, confirmed by the user), draft the table |
| Confluence REST v2 and CQL search | Lists spaces and creates the compliance table page in the user's name; searches the period's pages for signs of events |
| Forge KVS | Condition text, extraction jobs and their results |

Every Jira and Confluence call runs as the signed-in user (`asUser`): the app and the agent see and change only what that user can.

## What it will not do

- It never declares compliance. Every status in the table is a proposal, and the page says so at the top.
- It never starts a deadline clock on its own. Only deadlines fixed to a calendar date get a due date when the work items are created; for deadlines that start with an event, the agent shows the obligations and waits for the user to confirm the list and the date.
- It never lets the model decide what a condition is. Numbering comes from the text; an obligation whose condition does not exist in the PDF is dropped.
- It never hides a doubtful quote or deadline. A quote not found word for word, a quote cut short, and a deadline whose direction contradicts the text are labelled and flagged on the work item.
- It never sends site data outside Atlassian. The only outside address is the public sample's download (`whitehavencoal.com.au`).

## Measured, not claimed

Every number below comes from a script or a read-back of Jira and Confluence through their REST APIs. The scripts and outputs are in [`evidence/`](evidence); the source PDFs are listed in [`evidence/SOURCES.md`](evidence/SOURCES.md).

| What was measured | Result | Reproduce |
|---|---|---|
| Coverage against the operator's own published compliance table (Narrabri, EPBC 2019/8427) | **79 of 80** condition rows found by the Forge run (missing 41c), none added that the table lacks ([output](evidence/results/forge_vs_operator_table.txt), [the 80 row keys](evidence/data/narrabri_acr2025_row_keys.txt)). This measures mostly the condition reader and the split into obligations, not the action or deadline read for each one | `python evidence/operator_table_check.py evidence/data/narrabri_acr2025_row_keys.txt evidence/scoring/narrabri_pred_forge_sonnet55.json` |
| Accuracy against hand labels (97 obligations in 52 conditions, labelled without AI) | Detection **F1 0.933** (precision 0.929, recall 0.938). Fields on matched pairs: recipient 0.978, only-if 0.989, timing 0.868, deadline 0.824 ([output](evidence/results/score_gold1_vs_forge.txt)). A second annotator labelled the same approval: the two humans agree at **F1 0.990**, fields 0.938 to 0.990 ([output](evidence/results/agreement_gold1_vs_gold2.txt)). Against the second sheet the app scores F1 0.944 ([output](evidence/results/score_gold2_vs_forge.txt)). The second annotator had seen the first sheet in an earlier round, so their agreement may be higher than two fully blind annotators would reach. Both sheets are in the repository. | `python evidence/scoring/score.py evidence/scoring/gold/narrabri_gold.xlsx evidence/scoring/narrabri_pred_forge_sonnet55.json`; agreement: `python evidence/scoring/score.py evidence/scoring/gold/narrabri_gold.xlsx evidence/scoring/gold/narrabri_gold_annotator2.xlsx` |
| Accuracy against hand labels, second approval: Environment Agency permit EPR/AP3441QF, England (48 conditions read; the first sheet's 67 labelled obligations fall in 46 of them; two annotators, each from a blank sheet) | Detection (same condition and same action type): **F1 0.701** and **0.791** against the two sheets, where the two annotators agree with each other at **0.824**. The number of obligations per condition (content not compared) matches at F1 0.964 and 0.955, the annotators at 0.962. The action type is the field where people disagree most (one annotator labelled "keep records" as *prepare*, the other as *retain*); the app chooses the general type *other* more often (10 times, against 1 and 2) ([output 1](evidence/results/uk_score_gold1_vs_forge.txt), [output 2](evidence/results/uk_score_gold2_vs_forge.txt), [agreement](evidence/results/uk_agreement_gold1_vs_gold2.txt)). Both sheets are in the repository. | `python evidence/scoring/score.py evidence/scoring/gold/uk_AP3441QF_gold.xlsx evidence/scoring/uk_AP3441QF_pred_forge.json`; agreement: `python evidence/scoring/score.py evidence/scoring/gold/uk_AP3441QF_gold.xlsx evidence/scoring/gold/uk_AP3441QF_gold_annotator2.xlsx` |
| Replay of the 2024 department audit of EPBC 2017/8072 | Given each condition's rule as the audit report states it (typed into the script, not extracted by the app), the app's date calculation gives the auditor's due date on **5 of 5** non-compliant conditions: 4 computed from the rule, and for condition 14 the date set by the department's request, which `start-clock` takes as given. This checks the date arithmetic, not the reading of the approval. One case needs ACT public holidays: weekends only would give 21 Jan 2022 instead of 27 Jan ([output](evidence/audit_replay_act_2017_8072.txt)) | `node evidence/audit_replay_act_2017_8072.mjs .` |
| Quotes checked against the condition text (Narrabri Forge extraction) | **98 of 98** found word for word. Control: with one word changed in each quote, 98 of 98 are flagged ([output](evidence/results/quote_check_narrabri.txt)) | `node evidence/quote_check.mjs .` |
| Bank holidays of England and Wales against the official GOV.UK list, 2021 to 2029 | **75 of 75** computed, none added on a weekday ([output](evidence/results/uk_holidays_check.txt)) | `node evidence/uk_holidays_check.mjs .` |
| Public holidays of the eight Australian states and territories against the Fair Work Ombudsman list for 2026 | **8 of 8** lists equal ([dates](evidence/data/fairwork-2026-public-holidays.json)). Holidays kept only in part of a state (Royal Queensland Show, Royal Hobart Regatta) and part-day holidays (Christmas Eve evening) are not counted. The comparison found that the app had missed the Monday NSW added after Anzac Day 2026; it now counts it | `npm test` |
| Condition reader, no AI, on 11 permits from 2 countries | Narrabri 52/52, Vickery 37/37, Narrabri 2009 17/17, Tarrawonga 41/41, two EPBC decision notices in the 2021 and 2022 layout (Boggabri 46/46, Liverpool Range 56/56), a 2025 approval in the new layout of the National Environmental Protection Agency, with conditions numbered `1)` (Hunter Valley Operations South, EPBC 2025/10176, 56/56), two UK Environment Agency permits 48/48 and 52/52, and two SEPA permits from Scotland 71/71 and 163/163 (`1.1.1` numbering). On the SEPA permits the first run also put page headers, tables and explanatory notes into the text of the condition above them; they are now left out. An outside tester found that the reader missed Tarrawonga's inserted conditions 34A to 34C, mixed its variation-table margin into the text and merged conditions 8 and 9 (printed with both numbers before their text). After the fix: 41 of 41, with the 8/9 split, a duplicated number and a damaged line reported in step 1; Narrabri 2009's 10A to 10C were missed the same way and are now read. Narrabri 2019/8427, the scored approval, reads exactly as before ([output](evidence/results/segment_check_permits.txt)) | `node evidence/segment_check.mjs . approval.pdf` |
| Deadline direction against the condition text (Narrabri Forge extraction) | **33** "before", "before commencement" and "after" deadlines confirmed by the text, **1** flagged "check deadline" (condition 32: read as 5 years *before* the approval date, the text says "within 5 years from"), 64 with nothing to check (no before/after timing, or the text names neither the length of time nor the event). Both human annotators also labelled condition 32 "before", but before a different event (the Minister's agreement): the flag asks for a review, it is not a proven error ([output](evidence/results/timing_check_narrabri.txt)) | `node evidence/timing_check.mjs .` |
| Second permit against the operator's published compliance table (Vickery, EPBC 2016/7649, report for 2025) | **37 of 37** conditions have work items (62 in all). With no event recorded yet, the draft proposes "Not triggered (N/A)" for **13 of the 15** conditions the operator marked Not applicable. It also proposes N/A for 10 conditions the operator reports Compliant: their event happened (in 2025 or in an earlier year), and nobody had recorded it in Jira ([output](evidence/results/vickery_vs_operator_table.txt)) | `node evidence/vickery_operator_check.mjs . report.pdf` |
| Signs of events on the same 23 N/A conditions, with the operator's own record (the comments of its report) standing in for the site's pages | First run, with search terms fixed before it: a sign for **7 of the 10** conditions whose event happened, and for **0 of the 13** where it did not ([output](evidence/results/event_signs_vickery_baseline.txt)). Its three misses (events of 2023 and 2024, and a consent written "SSD-7480") led to two changes: the search goes back three years before the period, and it also uses the terms the approval defines, with the codes of their definition. Now **10 of 10** and **0 of 13** on Vickery, where these changes were tuned ([output](evidence/results/event_signs_vickery.txt)). On Narrabri 2025: **6 of 7** (5 of 7 before), and 3 of 17 conditions whose event did not happen still get a sign to dismiss ([output](evidence/results/event_signs_narrabri.txt)). Narrabri is not a clean held-out test: its first run was seen while the changes were designed | `node evidence/event_signs_check.mjs . report.pdf approval.pdf` |
| Unit tests of the pure functions (condition reader, quote and deadline-direction checks, deadlines, public holidays, due dates, compliance statuses, event search terms, the review table's deadline phrase, deadline corrections) | **84 of 84** pass; two tests compare the holidays with the GOV.UK file and the Fair Work 2026 list | `npm test` |
| End to end in Forge, Narrabri sample | 25-page PDF read in about 6 s, **99 obligations** extracted in 31.6 s, 99 work items created under one parent | Live run |
| End to end in Forge, a UK permit attached to a work item | 48 conditions, 70 obligations in 25.5 s, 70 work items. `obligationCondition = "4.3.4"` returns "notify the Environment Agency ... within 14 days" | Live run |
| End to end on an unseen PDF in a team-managed project | Narrabri 2009 variation (scanned cover page), before the fix for inserted conditions: 14 conditions in 3.4 s, 41 obligations in 27.4 s, 41 work items under the project's own parent type | Live run |
| Compliance table, Narrabri 2026 | 69 rows from 99 obligations, every row linked to its work items. In the demo, the evidence on the compliant conditions 1 and 31 was added by me, to show what a filled row looks like. | Live run |
| Install from the public link on a new Free site | Read, extract, create and the Confluence table all worked; Forge LLM runs on the Free plan | Live run |

## Claims

| Claim | Code | Check |
|---|---|---|
| Condition numbers come from the PDF text, not from the model | [`src/lib/segment.js`](src/lib/segment.js) | `evidence/segment_check.mjs` |
| An obligation whose condition is not in the PDF is dropped | [`src/lib/extract.js`](src/lib/extract.js) `clean` | Every created work item maps to a condition read in step 1 |
| A reworded or invented quote is flagged | [`src/lib/quote.js`](src/lib/quote.js) | `evidence/quote_check.mjs` (control: one changed word is caught 98 times out of 98) |
| A deadline read in the wrong direction is flagged, never corrected silently | [`src/lib/timing.js`](src/lib/timing.js) | `evidence/timing_check.mjs` |
| Business days skip the right public holidays | [`src/lib/holidays.js`](src/lib/holidays.js), [`src/lib/deadline.js`](src/lib/deadline.js) | `evidence/uk_holidays_check.mjs`, `test/holidays.test.mjs` (Fair Work 2026 list), `evidence/deadline_check.mjs`, `evidence/audit_replay_act_2017_8072.mjs` |
| N/A rows show signs of their event found in the site's work items and pages, never taken as the event | [`src/lib/events.js`](src/lib/events.js), `searchSigns` in [`src/compliance.js`](src/compliance.js) | `evidence/event_signs_check.mjs` |
| The table never declares compliance and names the N/A rows that need an event checked | [`src/lib/compliance.js`](src/lib/compliance.js) `obligationStatus`, `toConfirm` | `evidence/vickery_operator_check.mjs` |
| No due date is set without the user's confirmation | [`resource/agent/prompt.txt`](resource/agent/prompt.txt), `start-clock` is an UPDATE action in [`manifest.yml`](manifest.yml) | Rovo asks before running an UPDATE action |

## Limits

- **The app proposes; a person decides.** Before anything is written, the review table shows each obligation under its quoted clause and flags any quote or deadline direction that contradicts the text. Action, recipient and deadline can be corrected with Edit; a missing or extra obligation is fixed on the work items afterwards. Two runs on the same PDF can differ slightly (75 and 76 obligations), and a second run marks its new rows as possible near-duplicates. In the compliance table, a sign of an event is only a hint (3 of 17 false signs on Narrabri 2025): a condition stays N/A until someone confirms it.
- **Text PDFs only.** The AI available in Forge reads text, not images. Scanned pages are named in step 1, never skipped silently, with the free fix (OCRmyPDF). In the eleven permits tested, one passage of one condition was unreadable.

## Data and privacy

The app reads the PDF you choose and the work items of the register. To draft the compliance table it also searches the work items and Confluence pages the user can see, for signs of events in the period; it shows the matches and stores nothing from them. Extracted conditions and job results are kept in the app's Forge storage. AI extraction uses the Forge LLM inside the Atlassian platform. The only outside address the app contacts is `whitehavencoal.com.au`, to download the public sample approval. Full policy: [PRIVACY.md](PRIVACY.md).

## Repository

```
manifest.yml          Forge modules, scopes, Rovo agent and actions
src/index.js          resolvers: read, extract (queue consumer), create the register
src/agent.js          Rovo actions: find-obligations, due-soon, start-clock, draft-compliance-table
src/compliance.js     compliance table: Jira search, Confluence page
src/lib/              pure functions: condition reader, extraction, quote check, register fields,
                      deadlines, public holidays, compliance statuses
src/frontend/         UI Kit page
resource/agent/       agent prompt
test/                 unit tests (node:test), run with npm test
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

Re-run the checks from the repository root (no Atlassian account needed):

```sh
npm test
node evidence/quote_check.mjs .
node evidence/timing_check.mjs .
node evidence/uk_holidays_check.mjs .
node evidence/deadline_check.mjs .
node evidence/audit_replay_act_2017_8072.mjs .
node evidence/segment_check.mjs . path/to/approval.pdf
node evidence/vickery_operator_check.mjs . path/to/VIC-EPBC-Compliance-Report-2026.pdf
node evidence/event_signs_check.mjs . path/to/VIC-EPBC-Compliance-Report-2026.pdf path/to/EPBC-2016-7649-approval.pdf
python evidence/pdf_text.py path/to/NAR-EPBC-2019-8427-ACR-2025.pdf > acr2025.txt
node evidence/event_signs_narrabri_check.mjs . acr2025.txt path/to/NAR-EPBC-Approval-2019-8427.pdf
python evidence/scoring/score.py evidence/scoring/gold/narrabri_gold.xlsx evidence/scoring/narrabri_pred_forge_sonnet55.json
```

The scoring script needs `openpyxl`. Approval PDFs are public; their sources are listed in [`evidence/SOURCES.md`](evidence/SOURCES.md).

## License

[MIT](LICENSE)

Public holiday dates come from the [date-holidays](https://github.com/commenthol/date-holidays) package (code under ISC, holiday data under CC BY-SA 4.0).
