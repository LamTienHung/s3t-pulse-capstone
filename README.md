# S3T Pulse — Verified Civic & Media Hub

UIT S3T Lab 6 capstone. One platform with two storylines:

- **Track A, #JusticeForHimassTanVuu:** evidence posts, stories, handcam reels with a frame-rate HUD, evidence dossiers and a live petition counter.
- **Track B, Man Dan FC crisis tracker:** losing streak, second-from-bottom table, matchday replay and fan reactions.

Clubs, fans and incidents are fictional.

## Architecture

```
Browser ── apps/web (React 19, Router v7, Zod) ── WebMCP tools + consent dialog
   │  1. ask for a signature (Firebase Bearer token)        ▲
   │  2. upload the file straight to Cloudinary             │ live events
   │  3. save the metadata                                  │
   ▼                                                        │
apps/api (Express 5) ──▶ MongoDB Atlas ── Change Streams ──▶ Pusher

packages/mcp-audit: MCP server v2 ◀── ToolLoopAgent (15 steps, human approval for patches)
```

- The api signs uploads and never receives media bytes.
- Routes only write to Mongo. Change streams broadcast, so any writer (api, seed script, Atlas) reaches open tabs.
- The unique `(dossierId, uid)` index allows one signature per person; `$inc` counts them.
- Stale dossier edits get a 409 through a `revision` number, never a silent overwrite.

| Folder | Contents | Tests |
|---|---|---|
| `apps/web` | React app | 83 unit |
| `apps/api` | Express api | 62 |
| `packages/mcp-audit` | MCP server, QA agent, CI guard | 39 |
| `tests/e2e` | Playwright + axe | 46 |

## Lab 1–6 traceability
| Lab | Where |
|---|---|
| 1 Semantic HTML, a11y | `apps/web/src/app/Shell.tsx`, `NavDrawer.tsx`, `styles/shell.css` (landmarks, 44 px targets, `@container` drawer) |
| 2 Keyboard, validation | `hooks/useRovingFocus.ts`, Zod form schemas |
| 3 Hooks, theme tokens | `styles/tokens.css`, `context/ThemeContext.tsx`, `AbortController` in the data hooks |
| 4 Routing, forms, REST | `/dossier/:id`, `dossierFormMachine.ts`, `apps/api/src/routes/` |
| 5 Split context, reels, WebMCP | `context/AuthContext.tsx`, `features/reels/`, `src/agent/`, `lib/changeStreams.ts` |
| 6 Media, MCP v2, CI | `lib/storage.ts`, `packages/mcp-audit`, `features/streak/`, `.github/workflows/` |

## Run locally
Node 24. Copy `.env.example` to `.env` in `apps/api` and `apps/web` and fill it in.

```powershell
cd apps/api; npm ci; npm run seed:season; npm run dev   # http://localhost:8080
cd apps/web; npm ci; npm run dev                        # http://localhost:5173 (second terminal)
```

Agents:

```powershell
cd packages/mcp-audit; npm ci; npx playwright install chromium
npm run demo:tools   # calls every read-only tool over MCP, no key needed
npm run fixture      # broken demo page, keep it running
npm run agent:demo   # second terminal: Gemini agent, asks y/N before each patch (needs a key in .env)
```

## Quality gates
`node scripts/verify.mjs` runs all of them locally after `npm ci` in the four folders. CI (`.github/workflows/ci.yml`) runs the same commands on every push to `main` and every pull request:
strict typecheck, ESLint, Vitest, secret and forbidden-pattern guard, Playwright + axe, Lighthouse accessibility ≥ 95 on 6 routes.

## Deploy
**Api on Render.** New → Blueprint → this repository (`render.yaml`), then fill in the secrets Render asks for. In Atlas, allow Render's outbound addresses. Later deploys wait for green checks.

**Web on GitHub Pages.**
1. Settings → Pages → Source: GitHub Actions.
2. Settings → Secrets and variables → Actions → **Variables**: `VITE_API_URL` (the Render URL), `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `VITE_PUSHER_KEY`, `VITE_PUSHER_CLUSTER`.
3. Same page → **Secrets**: `SENTRY_DSN` (optional).
4. Firebase console → Authentication → Settings → Authorized domains: add `lamtienhung.github.io`.
5. Push to `main`. `deploy-web.yml` publishes the commit that passed CI; it is skipped while `VITE_API_URL` is not set.

Sentry check: open the site with `?debug=sentry` and press the test button.

## Known limits
- **Petition counter:** the signature and the `$inc` are two writes. A crash between them leaves the counter one too low; a Mongo transaction would close the gap.
- **`npm audit` (2026-12-24):** the api reports 10 issues (2 critical, in the MongoDB driver that Mongoose 8 pins) and the web app 11 (5 high, in Node-only parts of Firebase 10). The fixes need Mongoose 9, firebase-admin 14 and Firebase 13. The course contract asks for Mongoose 8, so the upgrade is left as a deliberate next step.
- **WebMCP** is an experimental browser API. Without it the app registers no tools and works normally; E2E tests use a stand-in for `document.modelContext`.
- **Render's free plan** sleeps when idle, so the first request can be slow and live updates pause until the api wakes up.

See `AGENTS.md` for the agent contract, `AI_FAILURE_AUDIT.md` for logged AI mistakes and `evidence/README.md` for screenshots.
