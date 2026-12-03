# Testing & CI/CD Guide

This document explains how the Continuous Integration (CI) and Continuous Deployment (CD) pipelines work in MCMC, and what each automated test suite and smoke check verifies.

---

## 1. CI/CD Pipeline Overview

MCMC uses two GitHub Actions workflows:
1. **[`.github/workflows/ci.yml`](.github/workflows/ci.yml) (`CI Pipeline`)** — validates every push and pull request with linting, TypeScript/Vite builds, unit/integration tests, and production artifact smoke verification.
2. **[`.github/workflows/cd.yml`](.github/workflows/cd.yml) (`CD Pipeline`)** — packages verified production release artifacts, runs CD smoke verification, triggers configured deployment webhooks, verifies live deployed endpoints, and publishes GitHub Releases on version tags.

### CI Pipeline (`.github/workflows/ci.yml`)

#### Triggers
- **`push`**: Runs on pushes to `main`, `dev`, and any `ci/**` branch.
- **`pull_request`**: Runs on pull requests targeting `main` or `dev`.
- **`workflow_dispatch`**: Allows manual runs from the GitHub Actions tab.

#### Workflow Steps (`build-and-test` on `ubuntu-latest`)
1. **Checkout repository** (`actions/checkout@v4`)
2. **Set up Node.js** (`actions/setup-node@v4`) — installs Node.js `22` with root npm caching enabled.
3. **Install dependencies** (`npm ci`) — installs both `client` and `server` workspace packages deterministically from `package-lock.json`.
4. **Lint client** (`npm run lint`) — runs `oxlint` across `client/src` (configured in `client/.oxlintrc.json`) to catch React hook violations and TypeScript/OXC issues.
5. **Build client** (`npm --prefix client run build`) — runs `tsc -b && vite build` to verify frontend TypeScript compilation and bundle `client/dist`.
6. **Build server** (`npm --prefix server run build`) — runs `tsc` using `server/tsconfig.json` to type-check all server source and test files and emit `server/dist`.
7. **Run server tests** (`npm --prefix server test`) — runs `vitest run` scoped by `server/vitest.config.ts` (`include: ['src/**/*.test.ts']`, `exclude: ['dist/**', 'node_modules/**']`).
8. **Run CD production smoke test** (`npm run test:cd`) — executes [`scripts/cd-smoke-test.mjs`](scripts/cd-smoke-test.mjs) against the freshly built `client/dist` and `server/dist` artifacts.
9. **Upload build artifacts** (`actions/upload-artifact@v4`) — uploads `client-dist` (`client/dist`) and `server-dist` (`server/dist`).

### CD Pipeline (`.github/workflows/cd.yml`)

#### Triggers
- **`push`** to `main` or version tags matching `v*` (e.g., `v1.0.0`).
- **`workflow_dispatch`** with an `environment` selector (`staging` or `production`).

#### Jobs
1. **`package-and-smoke-test`**:
   - Installs dependencies (`npm ci`), builds both production bundles (`npm run build`), and runs `npm run test:cd` against the compiled output.
   - Packages `package.json`, `server/package.json`, `server/dist`, and `client/dist` into `release/mcmc-release.tar.gz` and uploads it as the `mcmc-release` artifact (`retention-days: 14`).
2. **`deploy-and-verify`** (`needs: package-and-smoke-test`):
   - Downloads the verified `mcmc-release` artifact.
   - Triggers optional deployment webhooks (`RENDER_DEPLOY_HOOK_URL` for backend, `VERCEL_DEPLOY_HOOK_URL` for frontend) when configured in GitHub Secrets; otherwise logs a notice and continues cleanly.
   - If `DEPLOYED_API_URL` is configured in GitHub Variables, runs `node scripts/cd-smoke-test.mjs --url "$DEPLOYED_API_URL"` against the live deployed API.
   - If `DEPLOYED_CLIENT_URL` is configured in GitHub Variables, verifies the deployed frontend returns HTTP `200`.
   - On `v*` tag pushes, creates a GitHub Release with `release/mcmc-release.tar.gz` attached (`softprops/action-gh-release@v2`).

#### Optional GitHub Secrets & Variables for Live Deployments
| Kind | Name | Purpose |
|---|---|---|
| Secret | `RENDER_DEPLOY_HOOK_URL` | Webhook URL triggered to deploy the backend service. |
| Secret | `VERCEL_DEPLOY_HOOK_URL` | Webhook URL triggered to deploy the frontend app. |
| Variable | `DEPLOYED_API_URL` | Base URL of the deployed API used for post-deploy CD smoke verification. |
| Variable | `DEPLOYED_CLIENT_URL` | Base URL of the deployed frontend verified via HTTP `200` check. |

---

## 2. Running Checks Locally

From the repository root (`COMP7082-Group1/`):

```bash
# Install all workspace dependencies
npm ci

# Run client linter (oxlint)
npm run lint

# Build client and server TypeScript/Vite targets
npm run build

# Run the backend Vitest suite (unit & integration tests)
npm test
# or directly in the server workspace:
npm --prefix server test

# Run the CD smoke verification against compiled production artifacts
npm run test:cd

# Run the same CD smoke verification against a live deployed API URL
node scripts/cd-smoke-test.mjs --url https://your-api.example.com
```

If you only want to run a single Vitest file during development:
```bash
npx --prefix server vitest run src/__tests__/apiRoutes.test.ts
```

---

## 3. What the Tests Cover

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

Executed in both CI (`ci.yml`) and CD (`cd.yml`) pipelines via `npm run test:cd`:
1. **Production Bundle Integrity (Artifact Mode):** Verifies `client/dist/index.html`, compiled `.js`/`.css` assets in `client/dist/assets/`, and `server/dist/index.js` exist and are non-empty.
2. **Compiled Server Startup (Artifact Mode):** Spawns `node server/dist/index.js` with `NODE_ENV=production` on an ephemeral `127.0.0.1` port and isolated temporary `MCMC_STORE_PATH`.
3. **Health Check:** Polls `GET /api/health` and validates `{ status: 'ok', services: { modrinth: true } }`.
4. **Socket.IO Transport Handshake:** Verifies `GET /socket.io/?EIO=4&transport=polling` returns HTTP `200` and a valid Engine.IO v4 session payload (`0{"sid":...}`).
5. **End-to-End Production API Flow:** Runs `POST /api/users/sync` → `POST /api/modpacks` → `POST /api/modpacks/:id/mods` (with pre-resolved hash metadata for deterministic offline export) → `GET /api/modpacks/:id` → `POST /api/analyze-dependencies` → `POST /api/modpacks/:id/export` (asserting valid `PK` ZIP/mrpack binary output) → `DELETE /api/modpacks/:id` cleanup.

---

## 4. Test Isolation & Mocking Strategy

- **No External Network Calls:** Modrinth (`axios` / service mocks), CurseForge (`axios`), Supabase (`supabase: null`), and Hugging Face (`isConfigured: false`) are mocked in Vitest, and `cd-smoke-test.mjs` uses offline fallback mode with pre-resolved mod hashes so pipelines run deterministically without external API keys.
- **Filesystem Isolation:** Suites and smoke scripts that touch `dataStore.ts` redirect `process.env.MCMC_STORE_PATH` to a unique `os.tmpdir()` directory and remove it afterward.
- **Ephemeral Ports:** `apiRoutes.test.ts`, `collabSocket.test.ts`, and `cd-smoke-test.mjs` bind to `127.0.0.1:0` (or a free dynamically chosen port) so they never conflict with local development servers (`3000` / `5001`).

---

## 5. Known Gaps / Future Improvements

- **Frontend Unit & Component Tests:** `client/` currently relies on `oxlint` and `tsc -b` type-checking; adding Vitest + React Testing Library for hooks/components (`PasswordChecklist`, `ProtectedRoute`, `useCollabSocket`) is recommended next.
- **Live Cloud & Browser E2E Tests:** Supabase `pgvector` (`match_mods` RPC), Hugging Face ONNX embeddings, and full browser E2E flows (e.g., Playwright against deployed preview URLs) are not yet exercised in CI/CD.
