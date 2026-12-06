# Privacy policy: Obligation Register for Jira

Last updated: 6 December 2026

Obligation Register for Jira is a Forge app. It runs on Atlassian's platform, inside the Jira and Confluence site where it is installed. This page explains what it reads, what it keeps and where data goes.

## What the app reads

- **The approval PDF you choose:** either the bundled public sample, downloaded from `whitehavencoal.com.au`, or a PDF attached to a Jira work item that you select.
- **The work items of the register:** their summary, status, due date, assignee, attachments, links, comments and the app's `obligation` entity property. These are read to answer the Rovo agent and to draft the compliance table.
- **Work items and Confluence pages of the reporting period that mention an event:** when you draft the compliance table, the app searches them for signs that an event of an N/A condition happened. It shows the key or title, the date and a link, and stores nothing from them.

Every Jira and Confluence call runs as the signed-in user (`asUser`). The app and the agent see only what that user can already see.

## What the app keeps

- **In Forge storage**, hosted by Atlassian for this installation:
  - the text of the conditions read from the PDF;
  - the approval name and reference;
  - the state and results of extraction jobs.
- **In your Jira site:** the work items the app creates, each with the quoted clause, its page, the obligation fields and the `obligation` entity property, plus the due dates and comments that the Rovo agent writes after you confirm.
- **In your Confluence site:** the compliance table pages that you ask the app to create.

The app does not store names, email addresses or account IDs. Assignee names are read to show who owns an obligation, but they are not saved. The compliance table may quote the last comment of a work item; that text stays in your own Confluence site.

## Where data goes

- **AI extraction** uses the Forge LLM, inside the Atlassian platform. The condition text is sent to it to extract obligations.
- **The only outside address** the app contacts is `whitehavencoal.com.au`, to download the public sample approval. No data from your site is sent there.
- **No data is sent to the developer.** There are no analytics, no tracking and no outside servers.
- **Error messages** from the app may appear in Forge logs, which Atlassian provides to the developer to fix bugs.

## Retention and deletion

- Work items and Confluence pages created by the app belong to your site. You can edit or delete them like any other item.
- Forge storage is managed by Atlassian and is removed under Atlassian's rules for Forge apps when the app is uninstalled.

## Atlassian

Hosting, storage, the Forge LLM and the Rovo agent run on Atlassian's platform under Atlassian's own terms and privacy policy: https://www.atlassian.com/legal/privacy-policy

## Contact

Questions or requests: open an issue at https://github.com/BriceZemba/obligation-register/issues
