# Canonical-file checks

- Rating actions matched: 103/103.
- Returned due dates matched: 103/103.
- Due dates matched independent ts-fsrs replay: 103/103.
- Daily totals matched: 21/21.
- Session review and kept counts matched: 26/26.
- Verification mismatches: 0.

The audit reads canonical card Markdown and review JSONL only, and replays the selected history in memory. It does not open or write the disposable index. See `audit.cjs`, `ratings.tsv`, `receipts.tsv`, and `daily.md`. New-York page visits remain on the host’s same calendar date during the tested daytime hours; no native timezone propagation claim.
