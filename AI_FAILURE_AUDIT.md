# AI_FAILURE_AUDIT.md — S3T Pulse capstone

AI mistakes made while building this repository. Each entry has the four required parts: prompt, faulty output,
root cause, verified fix. The capstone reuses code from Lab 6; the 49 failures logged there (F-01 to F-49) stay in
the [Lab6 repository](https://github.com/LamTienHung/Lab6) and are cited here only when their lesson was reused.

**About the prompts.** Entries C-01 to C-04 were reconstructed from git history and code comments, and their exact
prompts were not saved. That is stated instead of inventing one. C-05 to C-09 happened in one session, whose
prompt was: *"toi đg làm mini project, bây giờ bạn hãy làm hết phần còn lại cho tôi đi"* (finish the rest of the mini project).

## Summary
| ID | Date | Type | Failure | Caught by | Fix |
|---|---|---|---|---|---|
| C-01 | 2026-12-24 | Process | `StatusBadge.tsx` committed with the whole content of `DossierForm.tsx` | not recorded, fixed 76 s later | `7a79d3f` |
| C-02 | 2026-12-24 | Shell | `$inc` disappeared from a commit message | reading `git log` | rule only (history is public) |
| C-03 | 2026-12-24 | Dependency | Deprecated `esModuleInterop` carried into the new tsconfig | not recorded | `09684bb` |
| C-04 | 2026-12-24 | Spec drift | `requestUserInteraction` assumed to be provided by the browser | checking the WebMCP draft | `4c5328d` |
| C-05 | 2026-12-24 | Logic | Secret scanner flagged a correct `.env` and a type name | first run of `npm run guard` | `d1ace2a` |
| C-06 | 2026-12-24 | Logic | Vite 404 plugin ignored the configured output folder | review before adding a second build | `eb8256e` |
| C-07 | 2026-12-24 | Hallucination | Imported `serveFixture`, a function that does not exist | reading the module before the first run | before `1556cdb` |
| C-08 | 2026-12-24 | Tooling | New Node scripts broke the web lint gate | `scripts/verify.mjs` | `eb8256e` |
| C-09 | 2026-12-24 | Performance | Lighthouse audited 6 routes one by one: 56 s | timing in `scripts/verify.mjs` | `eb8256e` |

## Details

### C-01 — One file with another file's content
1. **Prompt:** not saved (dossier pages, milestone M2).
2. **Faulty output:** in `e9b6d7e`, `StatusBadge.tsx` is byte-for-byte `DossierForm.tsx` (196 lines). `DossierPage` and `DossiersPage` import a `StatusBadge` that the file does not export.
3. **Root cause:** several files were produced in one step and one body went to the wrong path. The commit was made before the gates ran.
4. **Verified fix:** `7a79d3f` replaces it with the 6-line badge. `tests/e2e/dossiers.spec.ts` renders both pages. CI now typechecks every push, which rejects a missing export.

### C-02 — The shell ate `$inc`
1. **Prompt:** not saved (petition api).
2. **Faulty output:** `eaa325e` reads "with atomic \ counter". The intended text was "atomic $inc counter".
3. **Root cause:** the message was in double quotes with a bash escape (`\$inc`). PowerShell does not use `\` to escape, so it expanded the empty variable `$inc` and kept the backslash.
4. **Verified fix:** the commit is already on a public `main`, so history was not rewritten. The code is correct (`apps/api/src/routes/petitions.ts`, tested in `petitions.test.ts`). Rule in AGENTS.md: single quotes.

### C-03 — Deprecated compiler option copied forward
1. **Prompt:** not saved (api scaffold from Lab 6 HW1).
2. **Faulty output:** `"esModuleInterop": true` in `apps/api/tsconfig.json`.
3. **Root cause:** older tsconfig templates always include it, but `moduleResolution: bundler` already implies it.
4. **Verified fix:** removed in `09684bb`; `npm run typecheck` still passes.

### C-04 — A browser API that moved
1. **Prompt:** not saved (WebMCP tools). The lab slides 42 and 44 name `requestUserInteraction` as the consent gate.
2. **Faulty assumption:** the browser passes `requestUserInteraction()` to a tool's `execute`, and the API lives on `navigator.modelContext`.
3. **Root cause:** the slides and the model's training data describe an earlier draft. The current one passes only `{ signal }` and uses `document.modelContext`.
4. **Verified fix:** `4c5328d` implements the gate in the page (`consent.ts` + native `<dialog>`) and detects both locations. `tests/e2e/webmcp.spec.ts` proves that Deny and Esc send no request.

### C-05 — A scanner that cried wolf
1. **Prompt:** see above; the scanner was being reused as a CI gate.
2. **Faulty output:** `scan_env_secrets` reported the Firebase private key inside the gitignored `apps/api/.env`, and `type SecretReport = z.infer<…>` as a hard-coded secret.
3. **Root cause:** the rule "server secrets belong in `.env`" (Lab 6, F-37) was applied to `NAME=value` matches but not to token formats. The name rule did not distinguish a type from a value. The earlier tests never put a key-shaped value in an ignored `.env`.
4. **Verified fix:** `d1ace2a`. Two tests were written first and failed (2 failed, 6 passed), then passed. The same test checks that a key in source code or in a `VITE_*` variable is still reported.

### C-06 — Hard-coded output folder
1. **Prompt:** see above.
2. **Faulty output:** `resolve(import.meta.dirname, 'dist')` in the `spa-fallback-404` plugin.
3. **Root cause:** written for one build. With another `outDir` it copies the page inside the wrong folder, and on a clean CI machine, where `dist/` does not exist, the build would crash.
4. **Verified fix:** `eb8256e` reads the folder in `configResolved`. The Lighthouse job builds into `dist-lighthouse/` on every CI run.

### C-07 — A function that does not exist
1. **Prompt:** see above.
2. **Faulty output:** `import { serveFixture } from '../fixture/serve'` with an invented `{ url, close }` result.
3. **Root cause:** the call was written from the file name, before reading the file. The real export is `startFixtureServer(rootDir, port): Promise<Server>`.
4. **Verified fix:** corrected before the first run and commit; `npm run typecheck` and `npm run demo:tools` pass (`evidence/m3/02-…`). Same lesson as Lab 6 F-15: read before you write.

### C-08 — Lint rules for the wrong environment
1. **Prompt:** see above.
2. **Faulty output:** 6 `no-undef` errors (`process`, `console`, `URL`) in `apps/web/scripts/*.mjs`.
3. **Root cause:** the ESLint config covered only TypeScript, where `no-undef` is off. The first plain Node files in the package had no globals declared.
4. **Verified fix:** a `scripts/**/*.mjs` block declares exactly those three globals; the rule stays on.

### C-09 — A slow gate
1. **Prompt:** see above.
2. **Faulty output:** one Chrome auditing 6 routes in sequence (55.9 s).
3. **Root cause:** the simplest loop was written without measuring it. Slow gates get skipped.
4. **Verified fix:** 3 worker processes, 22 s, the same 6 routes and the same threshold. Processes rather than `Promise.all`, because Lighthouse keeps global state. Performance is not scored there, since parallel runs would distort it.

## Patterns
- **Gates only help if they run before the commit.** C-01 and C-08 are exactly what `scripts/verify.mjs` catches.
- **Reused code carries its assumptions.** C-03, C-05 and C-06 all worked in Lab 6 and broke in a new context.
- **Slides and training data age.** C-04 repeats Lab 6 F-30, F-39 and F-40: check the current spec or the installed types.
