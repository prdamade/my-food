# Pipeline: MenuFit + Cal AI merged (iPhone)

| # | stage | status | date | notes |
| --- | --- | --- | --- | --- |
| 1 | recon | done | 2026-12-24 | public sources only; both terms restrict competitive use |
| 2 | architect | done | 2026-12-24 | 24 tables, 14 functions; schema tested on in-memory Postgres |
| 3 | design | in progress | 2026-12-24 | tokens done, light and dark, 0 AA failures; components for M1 only |
| 4 | build | in progress | 2026-12-24 | M1 screens built; first .ipa built on GitHub (run 51715036916); not yet on an iPhone |
| 5 | backend | in progress | 2026-12-24 | database and analyze-meal live on Supabase; not yet run with a real Claude key |
| 6 | test | waiting | | |
| 7 | diff | waiting | | |
| 8 | entrepreneur | waiting | | |
| 8b | fixes | waiting | | |
| 9 | brand | waiting | | |
| 10 | launch | waiting | | |
| 11 | deploy | waiting | | |

## Open questions for the user

- Has the owner added the Claude key to Supabase, connected the app, and scanned one real meal?

## Decisions

- 2026-12-24: scope is all 45 buildable features. The 4 skip rows stay out.
- 2026-12-24: for the owner only, and they want everything. Deals moved from skip to could, so 46 features. Payments use a demo store.
- 2026-12-24: the owner wants an .ipa. It is built unsigned on GitHub's Mac runner and signed at install, so the $99 is optional.
- 2026-12-24: M1 (one full working slice) goes onto the iPhone before the other screens are built.
- 2026-12-24: the owner chose to keep the GitHub repository public, planning notes included.
