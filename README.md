# MCMC - Minecraft Collaborative Modpack Creator

MCMC is a full-stack web application for discovering Minecraft mods, building modpacks collaboratively in real time, validating dependencies, and exporting ready-to-install archives for Modrinth and CurseForge.

---

## Key Features

- **Natural Language & Semantic Search:** Combines conversational concept parsing, local 384-dimension ONNX embeddings (`Xenova/all-MiniLM-L6-v2`), Supabase `pgvector` similarity search, and live queries across Modrinth and CurseForge with loader, Minecraft version, category, and source filtering.
- **Smart Recommendations:** Analyzes installed mods, categories, and companion ecosystems to suggest compatible additions and common staples.
- **Real-Time Collaborative Workspace:** Synchronizes mod additions, removals, Yes/No votes, per-mod peer comments, and active user presence across collaborators in a modpack room via Socket.IO.
- **Accounts, Friends & Access Control:** Supports Supabase Authentication (email/password, password reset, and Discord/GitHub/Google OAuth with offline fallback), user profiles with avatar uploads, unique friend codes (`MCMC-XXXX`), friend requests, and role-based collaborator invitations.
- **Dependency Resolution & Graph Validation:** Automatically previews and installs required dependencies when adding mods, and uses a directed graph (`graphlib`) to detect circular dependencies, missing requirements, incompatibilities, and topological install order.
- **One-Click Archive Export:** Streams CurseForge (`manifest.json` `.zip`) and Modrinth (`.mrpack`) archives directly from the backend using `archiver`.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, React Router | Client application, routing, and reactive state |
| Styling | Tailwind CSS v4 | Responsive dark-mode UI |
| Backend | Node.js, Express, TypeScript, Zod | REST API endpoints, validation, and services |
| Real-Time | Socket.IO | Room presence, live mod sync, voting, and comments |
| Mod APIs | Modrinth API v2, CurseForge API v1 | Mod search, metadata, versions, and dependency lookup |
| Database & Auth | Supabase (PostgreSQL, `pgvector`, Auth) | Persistence, authentication, and vector similarity RPC (with local JSON fallback) |
| Local AI / Embeddings | `@huggingface/transformers` (ONNX Runtime) | Local `Xenova/all-MiniLM-L6-v2` embeddings for semantic search |
| Dependency Graph | `graphlib` | Cycle detection, missing-dependency checks, and install order |
| Archive Export | `archiver` | CurseForge `.zip` and Modrinth `.mrpack` generation |
| Quality & Testing | Vitest, React Testing Library, `oxlint` | Unit/integration tests, smoke tests, and linting |

---

## Supported Loaders and Minecraft Versions

**Mod Loaders:** `forge`, `fabric`, `neoforge`, `quilt`

**Minecraft Versions:** `1.7.10`, `1.8.9`, `1.9.4`, `1.10.2`, `1.11.2`, `1.12.2`, `1.13.2`, `1.14.4`, `1.15.2`, `1.16.5`, `1.17.1`, `1.18.2`, `1.19.2`, `1.19.4`, `1.20.1`, `1.20.4`, `1.20.6`, `1.21.1`, `1.21.4`, `1.21.11`, `26.1`, `26.2`, `26.3`

---

## Repository Structure

```text
COMP7082-Group1/
├── .github/workflows/          # CI and CD GitHub Actions pipelines
├── client/                     # React + TypeScript + Vite frontend
│   ├── src/
│   │   ├── components/         # UI views, modals, cards, and auth components
│   │   ├── context/            # AuthContext provider
│   │   ├── hooks/              # useAuth, useModpack, useCollabSocket, useDependencyAnalysis
│   │   ├── lib/                # Client Supabase initializer
│   │   ├── routes/             # ProtectedRoute, ModpackWorkspaceRoute, NotFoundView
│   │   ├── services/           # REST API client and Socket.IO setup
│   │   ├── types/              # Shared client TypeScript interfaces and constants
│   │   ├── utils/              # Formatting and URL helpers
│   │   └── __tests__/          # Vitest + React Testing Library component/hook suites
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
├── scripts/
│   └── cd-smoke-test.mjs       # Production bundle & API/Socket.IO smoke verification
├── server/                     # Node.js + Express + TypeScript backend
│   ├── src/
│   │   ├── config/             # Typed environment configuration loader
│   │   ├── controllers/        # Mod, modpack, social, and export controllers
│   │   ├── lib/                # Local ONNX embedding pipeline and Supabase client
│   │   ├── middleware/         # Zod request validation middleware
│   │   ├── routes/             # REST API route definitions (/api/*)
│   │   ├── schemas/            # Zod schemas for request validation
│   │   ├── services/           # Modrinth, CurseForge, search, dependency graph, exporter, local data store
│   │   ├── sockets/            # Socket.IO collaboration room handlers
│   │   ├── types/              # Server TypeScript interfaces and constants
│   │   └── __tests__/          # Backend Vitest unit and integration suites
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── supabase/
│   └── migrations/
│       └── 20261001000000_init_schema.sql  # PostgreSQL tables, RLS policies, and pgvector RPC
├── .env.example                # Root environment variable template
├── package.json                # Monorepo workspace scripts
├── README.md
└── TESTING.md                  # Testing and CI/CD architecture guide
```

---

## Getting Started

### Prerequisites

- **Node.js:** v20 or higher (CI uses Node.js 22)
- **npm:** v10 or higher

### 1. Install Dependencies

From the repository root:

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` at the repository root and fill in any optional service credentials:

```bash
cp .env.example .env
```

- **Minimal / Local Mode:** Works out of the box without external keys using Modrinth search, local ONNX embeddings, and local JSON persistence (`server/.data/store.json`).
- **Optional Integrations:**
  - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` for cloud database, authentication, and `pgvector` search.
  - `CURSEFORGE_API_KEY` to enable CurseForge search and dependency metadata.
  - `MODRINTH_USER_AGENT` and optional `MODRINTH_API_TOKEN` for Modrinth API requests.

### 3. Run Development Servers

```bash
npm run dev
```

- **Frontend Client:** `http://localhost:3000`
- **Backend API & WebSockets:** `http://localhost:5001`
- **Health Check:** `http://localhost:5001/api/health`

### 4. Build for Production

```bash
npm run build
```

---

## Testing and CI/CD

Run linting, builds, unit/integration suites, and production smoke checks from the repository root:

```bash
npm run lint                  # Lint client code with oxlint
npm test                      # Run backend Vitest suites
npm --prefix client test      # Run frontend Vitest suites
npm run test:cd               # Run production artifact smoke test
```

For full details on GitHub Actions CI/CD workflows, local deployment verification, and test isolation, see [TESTING.md](TESTING.md).
