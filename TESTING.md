# Testing & CI/CD Guide

This document explains how the Continuous Integration (CI) pipeline works in MCMC and what each automated test suite verifies.

---

## 1. CI/CD Pipeline Overview

The GitHub Actions workflow is defined in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (`CI Pipeline`).

> **Note:** The current pipeline is **CI-only** (build, lint, test, and artifact packaging). No automated Continuous Deployment (CD) job is configured yet.

### Triggers
- **`push`**: Runs on pushes to `main`, `dev`, and any `ci/**` branch.
- **`pull_request`**: Runs on pull requests targeting `main` or `dev`.
- **`workflow_dispatch`**: Allows manual runs from the GitHub Actions tab.

### Workflow Steps (`build-and-test` on `ubuntu-latest`)
1. **Checkout repository** (`actions/checkout@v4`)
2. **Set up Node.js** (`actions/setup-node@v4`) — installs Node.js `22` with root npm caching enabled.
3. **Install dependencies** (`npm ci`) — installs both `client` and `server` workspace packages deterministically from `package-lock.json`.
4. **Lint client** (`npm run lint`) — runs `oxlint` across `client/src` (configured in `client/.oxlintrc.json`) to catch React hook violations and TypeScript/OXC issues.
5. **Build client** (`npm --prefix client run build`) — runs `tsc -b && vite build` to verify frontend TypeScript compilation and bundle `client/dist`.
6. **Build server** (`npm --prefix server run build`) — runs `tsc` using `server/tsconfig.json` to type-check all server source and test files and emit `server/dist`.
7. **Run server tests** (`npm --prefix server test`) — runs `vitest run` scoped by `server/vitest.config.ts` (`include: ['src/**/*.test.ts']`, `exclude: ['dist/**', 'node_modules/**']`).
8. **Upload client build artifact** (`actions/upload-artifact@v4`) — uploads `client/dist` as the `client-dist` workflow artifact.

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

# Run the backend Vitest suite
npm test
# or directly in the server workspace:
npm --prefix server test
```

If you only want to run a single test file during development:
```bash
npx --prefix server vitest run src/__tests__/apiRoutes.test.ts
```

---

## 3. What the Tests Cover

The backend test suite consists of **8 test files (54 tests total)** under `server/src/__tests__/`.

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

---

## 4. Test Isolation & Mocking Strategy

- **No External Network Calls:** Modrinth (`axios` / service mocks), CurseForge (`axios`), Supabase (`supabase: null`), and Hugging Face (`isConfigured: false`) are mocked so CI runs deterministically and offline.
- **Filesystem Isolation:** Suites that touch `dataStore.ts` redirect `process.env.MCMC_STORE_PATH` to a unique `os.tmpdir()` directory and delete it in `afterAll()`.
- **Ephemeral Ports:** `apiRoutes.test.ts` and `collabSocket.test.ts` bind to `127.0.0.1:0` so they never conflict with local development servers (`3000` / `5001`).

---

## 5. Known Gaps / Future Improvements

- **Frontend Unit & Component Tests:** `client/` currently relies on `oxlint` and `tsc -b` type-checking; adding Vitest + React Testing Library for hooks/components (`PasswordChecklist`, `ProtectedRoute`, `useCollabSocket`) is recommended next.
- **Live Integration & E2E Tests:** Supabase `pgvector` (`match_mods` RPC), Hugging Face embeddings, and browser E2E flows (e.g., Playwright) are not exercised in CI.
- **Continuous Deployment (CD):** Adding a deployment job triggered on `main` (and coverage reporting via `@vitest/coverage-v8`) would complete the CD half of the pipeline.
