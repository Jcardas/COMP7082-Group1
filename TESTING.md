# Testing & CI/CD Guide

This document explains how the Continuous Integration (CI) and Continuous Delivery/Deployment (CD) pipelines work in MCMC — specifically when the application is **hosted locally for demonstration** — and what each automated test suite and smoke check verifies.

---

## 1. Local Hosting + CI/CD Architecture

For this project, the live application runs on a **local host machine** (frontend on port `3000`, backend Express + Socket.IO server on port `5001`) so that real-time WebSockets, local ONNX vector embeddings (`Xenova/all-MiniLM-L6-v2`), and filesystem/Supabase persistence work identically to development without requiring paid cloud VMs.

Even with local hosting, the repository enforces a complete **CI/CD pipeline** across GitHub Actions and local deployment verification:

```text
Push / PR (GitHub)
  └─► CI Pipeline (.github/workflows/ci.yml)
        ├─ Install (npm ci) + Client Lint (oxlint)
        ├─ Build Client (tsc -b && vite build) + Build Server (tsc)
        ├─ Backend Unit & Integration Tests (54 Vitest tests)
        ├─ CD Production Smoke Verification (npm run test:cd)
        └─ Upload verified client-dist & server-dist artifacts

Merge to main / v* tag / Manual Dispatch
  └─► CD Pipeline (.github/workflows/cd.yml)
        ├─ Build & Smoke Test compiled bundles (npm run test:cd)
        ├─ Package release archive (mcmc-release.tar.gz)
        ├─ Publish GitHub Release (on v* tags) & skip cloud hooks when unconfigured
        └─ Local Host Deployment:
             └─ Pull verified commit or extract mcmc-release.tar.gz → start local server →
                run `node scripts/cd-smoke-test.mjs --url http://localhost:5001`
```

---

## 2. CI/CD Workflows Explained

### A. CI Pipeline ([`.github/workflows/ci.yml`](.github/workflows/ci.yml))

* **Triggers:** `push` to `main`, `dev`, `ci/**`; `pull_request` to `main`, `dev`; and manual `workflow_dispatch`.
* **Runner:** `ubuntu-latest` with Node.js `22` and npm cache.
* **Steps (`build-and-test`):**
  1. **Install dependencies:** `npm ci` installs both `client` and `server` workspaces deterministically from `package-lock.json`.
  2. **Lint client:** `npm run lint` runs `oxlint` across `client/src` (configured in `client/.oxlintrc.json`) to catch React hook rules and TypeScript issues.
  3. **Build client:** `npm --prefix client run build` runs `tsc -b && vite build` to type-check and bundle `client/dist`.
  4. **Build server:** `npm --prefix server run build` runs `tsc` using `server/tsconfig.json` to type-check server source and tests and emit `server/dist`.
  5. **Run server tests:** `npm --prefix server test` runs `vitest run` scoped by `server/vitest.config.ts` (`include: ['src/**/*.test.ts']`, `exclude: ['dist/**', 'node_modules/**']`).
  6. **Run CD production smoke test:** `npm run test:cd` executes [`scripts/cd-smoke-test.mjs`](scripts/cd-smoke-test.mjs) against the freshly built `client/dist` and `server/dist` artifacts.
  7. **Upload build artifacts:** Uploads `client-dist` (`client/dist`) and `server-dist` (`server/dist`).

### B. CD Pipeline ([`.github/workflows/cd.yml`](.github/workflows/cd.yml))

* **Triggers:** `push` to `main`, version tags matching `v*` (e.g., `v1.0.0`), and `workflow_dispatch` (`staging` or `production`).
* **Jobs:**
  1. **`package-and-smoke-test`:**
     - Runs `npm ci`, `npm run build`, and `npm run test:cd` against the compiled production artifacts.
     - Packages `package.json`, `server/package.json`, `server/dist`, and `client/dist` into `release/mcmc-release.tar.gz` and uploads it as the `mcmc-release` artifact (`retention-days: 14`).
  2. **`deploy-and-verify` (`needs: package-and-smoke-test`):**
     - Downloads the verified `mcmc-release` artifact.
     - **Local-hosting behavior:** External cloud deploy webhooks (`RENDER_DEPLOY_HOOK_URL`, `VERCEL_DEPLOY_HOOK_URL`) and remote verification URLs (`DEPLOYED_API_URL`, `DEPLOYED_CLIENT_URL`) are optional. When unset (as in local hosting), those remote steps log a skip message cleanly instead of failing, so the pipeline acts as a green **Continuous Delivery** release gate.
     - **Tag releases:** On `v*` tag pushes, publishes a GitHub Release with `release/mcmc-release.tar.gz` attached (`softprops/action-gh-release@v2`).
     - **Cloud-ready:** If you later host remotely, adding those secrets/variables in GitHub Settings activates automatic webhook deploys and remote post-deploy smoke checks with no workflow edits required.

| Optional GitHub Config | Name | Purpose (Only Needed for Remote Cloud Hosting) |
|---|---|---|
| Secret | `RENDER_DEPLOY_HOOK_URL` | Webhook URL to trigger backend deployment |
| Secret | `VERCEL_DEPLOY_HOOK_URL` | Webhook URL to trigger frontend deployment |
| Variable | `DEPLOYED_API_URL` | Remote API base URL for post-deploy `cd-smoke-test.mjs --url` |
| Variable | `DEPLOYED_CLIENT_URL` | Remote frontend URL for HTTP `200` verification |

---

## 3. Demonstrating CI/CD When Hosted Locally

Use the following steps to demonstrate the full CI/CD flow on a local host machine:

### Step 1: Run the Local CI + CD Artifact Gate
From the repository root (`COMP7082-Group1/`):
```bash
npm ci
npm run lint
npm run build
npm test
npm run test:cd
```
- `npm run test:cd` verifies `client/dist` and `server/dist`, boots the compiled production server (`node server/dist/index.js`) on an isolated port with a temporary `MCMC_STORE_PATH`, and validates health, Socket.IO, and modpack export before shutting down.

### Step 2: Host the Application Locally
Either run the development stack:
```bash
npm run dev
```
Or run the compiled production server directly (after `npm run build`):
```bash
npm --prefix server start
# and in another terminal for the built frontend:
npm --prefix client run preview -- --port 3000
```
- Frontend: `http://localhost:3000`
- Backend API & Socket.IO: `http://localhost:5001`

### Step 3: Run Live CD Smoke Verification Against the Running Local Server
With the local backend running on port `5001`, execute the remote-mode CD smoke check against it:
```bash
node scripts/cd-smoke-test.mjs --url http://localhost:5001
```
This confirms the live locally hosted server passes `/api/health`, Socket.IO Engine.IO handshake, modpack CRUD, dependency analysis, and `.mrpack` ZIP export (and cleans up its temporary test modpack afterward).

### Step 4: Verify GitHub Actions CI/CD History
On GitHub under the **Actions** tab:
- **`CI Pipeline`** shows automated lint, build, 54 backend tests, and CD smoke verification for each push/PR, with downloadable `client-dist` and `server-dist` artifacts.
- **`CD Pipeline`** produces the verified `mcmc-release` (`mcmc-release.tar.gz`) package on `main` pushes, tags, or manual dispatches.

If you only want to run a single Vitest file during development:
```bash
npx --prefix server vitest run src/__tests__/apiRoutes.test.ts
```

---

## 4. What the Tests Cover

### A. Backend Vitest Suites (8 Files, 54 Tests)

All unit and integration tests live under `server/src/__tests__/`:

| Test File | Tests | Scope & Purpose |
|---|---:|---|
| [`dependencyGraph.test.ts`](server/src/__tests__/dependencyGraph.test.ts) | 6 | Unit tests for `analyzeDependencies()` (`graphlib` DAG): bottom-up topological `installOrder`, circular dependency detection (`A -> B -> C -> A`), missing required vs. optional dependencies, explicit bidirectional incompatibility deduplication, ecosystem conflicts (e.g., Sodium vs. OptiFine), and target loader / Minecraft version mismatches. |
| [`modrinth.test.ts`](server/src/__tests__/modrinth.test.ts) | 4 | Unit tests for `modrinth.ts` with mocked `axios`: 2D search facet JSON serialization and `ModItem` normalization, graceful empty fallback on HTTP errors, `fetchModDependencies()` release-over-alpha version prioritization and in-memory TTL caching, and `getModrinthProject()` / `getModrinthProjectsBatch()` ID & slug cache reuse. |
| [`curseforge.test.ts`](server/src/__tests__/curseforge.test.ts) | 5 | Unit tests for `curseforge.ts` with mocked `axios` and `config`: loader-to-integer `modLoaderType` mapping (`forge: 1`, `fabric: 4`, `quilt: 5`, `neoforge: 6`), `ModItem` payload normalization and fallback URLs, `getCurseforgeMod()` lookup, API error handling, and unconfigured/placeholder API key gating. |
| [`searchRanking.test.ts`](server/src/__tests__/searchRanking.test.ts) | 13 | Unit tests for `search.ts`: `parseNLPQuery()` filler removal and word-boundary trigger matching, `computeNameMatchScore()` scoring tiers, `rankSearchCandidates()` weighting (name match + download popularity + similarity), `searchModsWithNLP()` browse deduplication/pagination and source filtering, `resolveRequiredDependenciesForMod()` (Modrinth + inline fallback), and `getModpackRecommendations()` companion matching & duplicate exclusion. |
| [`zipExporter.test.ts`](server/src/__tests__/zipExporter.test.ts) | 12 | Unit tests for `zipExporter.ts`: `mapLoaderToModrinthKey()`, `normalizeDownloadUrl()` (preserving `%2B` without double-encoding), `buildModrinthIndex()` v1 compliance, `resolveModrinthPackFile()` pre-resolved fast-path, strict-to-unfiltered version fallback, path traversal (`..`) sanitization and deterministic fallback SHA-1/SHA-512 hashes, `buildCurseForgeManifest()` integer ID formatting, and `exportModpackZip()` streaming valid `.mrpack` and CurseForge `.zip` archives with sanitized `overrides/config/` entries. |
| [`socialAndModpacks.test.ts`](server/src/__tests__/socialAndModpacks.test.ts) | 7 | Controller & persistence tests (`modpackController.ts` + `dataStore.ts` + `modpackSchemas.ts`) using an isolated temp `MCMC_STORE_PATH`: default schema values, friend request send/accept workflow, modpack visibility isolation and collaborator invite RBAC (403 enforcement), mod vote toggling & deduplicated comment persistence across updates, UUID-to-username display resolution (preventing raw UUID leaks), image upload MIME validation & storage cleanup, and account deletion cleanup. |
| [`apiRoutes.test.ts`](server/src/__tests__/apiRoutes.test.ts) | 4 | HTTP integration tests spinning up Express with `express.json()` and `apiRouter` on an ephemeral `127.0.0.1` port: `/api/health`, Zod `validateBody` and `validateQuery` 400 error formatting, full modpack HTTP lifecycle (`sync -> create -> add mod -> fetch -> export .mrpack -> delete`), and `/api/search`, `/api/mods/:id/dependencies`, `/api/analyze-dependencies`, `/api/recommendations`, and `/api/resolve-mod-dependencies`. |
| [`collabSocket.test.ts`](server/src/__tests__/collabSocket.test.ts) | 3 | Real-time Socket.IO integration tests binding `setupCollaborationSockets()` to an ephemeral HTTP server and connecting `socket.io-client` peers: `join_room` / `leave_room` presence tracking (`room_users`, `user_joined`, `user_left`), `mod_add` / `mod_remove` / `mod_vote` / `mod_comment` room broadcasts (including ignoring whitespace-only comments), and disconnect cleanup. |

### B. CD Smoke Verification ([`scripts/cd-smoke-test.mjs`](scripts/cd-smoke-test.mjs))

Runs in both **Artifact Mode** (`npm run test:cd`, used in GitHub Actions and local pre-flight) and **Live URL Mode** (`node scripts/cd-smoke-test.mjs --url http://localhost:5001`, used against the running local host):
1. **Production Bundle Integrity (Artifact Mode):** Verifies `client/dist/index.html`, compiled `.js`/`.css` assets in `client/dist/assets/`, and `server/dist/index.js` exist and are non-empty.
2. **Compiled Server Startup (Artifact Mode):** Spawns `node server/dist/index.js` with `NODE_ENV=production` on an ephemeral `127.0.0.1` port and isolated temporary `MCMC_STORE_PATH`.
3. **Health Check:** Polls `GET /api/health` and validates `{ status: 'ok', services: { modrinth: true } }`.
4. **Socket.IO Transport Handshake:** Verifies `GET /socket.io/?EIO=4&transport=polling` returns HTTP `200` and a valid Engine.IO v4 session payload (`0{"sid":...}`).
5. **End-to-End Production API Flow:** Runs `POST /api/users/sync` → `POST /api/modpacks` → `POST /api/modpacks/:id/mods` (with pre-resolved hash metadata for deterministic offline export) → `GET /api/modpacks/:id` → `POST /api/analyze-dependencies` → `POST /api/modpacks/:id/export` (asserting valid `PK` ZIP/mrpack binary output) → `DELETE /api/modpacks/:id` cleanup.

---

## 5. Test Isolation & Mocking Strategy

- **No External Network Calls:** Modrinth (`axios` / service mocks), CurseForge (`axios`), Supabase (`supabase: null`), and Hugging Face (`isConfigured: false`) are mocked in Vitest, and `cd-smoke-test.mjs` uses offline fallback mode with pre-resolved mod hashes so pipelines run deterministically without external API keys.
- **Filesystem Isolation:** Suites and artifact smoke runs that touch `dataStore.ts` redirect `process.env.MCMC_STORE_PATH` to a unique `os.tmpdir()` directory and remove it afterward. When running `--url http://localhost:5001` against your live local server, the smoke test creates one temporary pack (`CD Smoke Pack`) and deletes it in a `finally` block.
- **Ephemeral Ports:** `apiRoutes.test.ts`, `collabSocket.test.ts`, and `cd-smoke-test.mjs` (artifact mode) bind to `127.0.0.1:0` (or a free dynamically chosen port) so they never conflict with the locally hosted app on ports `3000` / `5001`.

---

## 6. Known Gaps / Future Improvements

- **Frontend Unit & Component Tests:** `client/` currently relies on `oxlint` and `tsc -b` type-checking; adding Vitest + React Testing Library for hooks/components (`PasswordChecklist`, `ProtectedRoute`, `useCollabSocket`) is recommended next.
- **Live Cloud & Browser E2E Tests:** Supabase `pgvector` (`match_mods` RPC), Hugging Face ONNX embeddings, and full browser E2E flows (e.g., Playwright against `http://localhost:3000`) are not yet exercised in CI/CD.
