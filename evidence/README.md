# Evidence

`m1`, `m2` and `setup` are browser screenshots of the running app and GitHub. Files with a `.txt` twin are made by
`node scripts/evidence.mjs`: it runs the command and renders its captured output with commit, time and exit code.

| File | Shows |
|---|---|
| `setup/01-github-commits.png` | Atomic commits on `main` |
| `m1/01-seed-season-api.png` | Seeded season served by the api |
| `m1/02-home-shell.png` | Application shell |
| `m1/03-streak-live.png` | Man Dan FC tracker |
| `m2/01-dossier-create.png` | Creating a dossier |
| `m2/02-dossier-live-sync-2-tabs.png` | An edit reaches a second tab live |
| `m2/03-dossier-stale-warning.png` | Warning while editing an old version |
| `m2/04-dossier-409-conflict.png` | Stale save refused with 409 |
| `m2/05-petition-live-counter-2-tabs.png` | Petition counter updates in both tabs |
| `m2/06-petition-sign-twice-still-1.png` | Signing twice still counts once |
| `m2/07-feed-evidence.png` | Evidence feed with an uploaded post |
| `m3/01-webmcp-consent-dialog.png` | An agent asks to sign; Deny has the focus (E2E run: mocked api, stand-in WebMCP) |
| `m3/02-mcp-tools-over-stdio.png` | 5 MCP tools, planted defects found with `isError: true`, real code clean, path traversal refused |
| `m3/03-agent-approval-gate-and-http-origin.png` | Step cap, approval gate, 403 for foreign Origins |
| `m4/01-verify-all-gates.png` | All local gates passed |
| `m4/02-playwright-axe.png` | 46 E2E and accessibility tests |
| `m4/03-lighthouse-dossier-page.png` | Lighthouse report, accessibility 100 (local production build, mocked api) |

Still to capture, because they need the owner's accounts: a reel playing with the HUD (`m2/08`), a Gemini agent run (`m3/04`),
green GitHub Actions (`m4/04`), the live site (`m4/05`), Sentry error and Web Vitals (`m4/06`).
