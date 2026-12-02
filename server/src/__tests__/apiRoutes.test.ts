// server/src/__tests__/apiRoutes.test.ts
// HTTP integration tests for the Express REST API router, Zod request validation
// middleware, and controller wiring (search, dependency analysis, modpack CRUD, and export).

import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcmc-api-test-'));
process.env.MCMC_STORE_PATH = path.join(tempDir, 'store.json');

vi.mock('../lib/supabase.js', () => ({
  supabase: null,
}));

vi.mock('../lib/huggingface.js', () => ({
  isConfigured: false,
  generateEmbedding: vi.fn(async () => null),
}));

const {
  mockSearchModrinthMods,
  mockFetchModDependencies,
  mockGetModrinthProjectVersions,
  mockGetModrinthProject,
} = vi.hoisted(() => ({
  mockSearchModrinthMods: vi.fn(),
  mockFetchModDependencies: vi.fn(),
  mockGetModrinthProjectVersions: vi.fn(),
  mockGetModrinthProject: vi.fn(),
}));

vi.mock('../services/modrinth.js', () => ({
  searchModrinthMods: mockSearchModrinthMods,
  fetchModDependencies: mockFetchModDependencies,
  getModrinthProjectVersions: mockGetModrinthProjectVersions,
  getModrinthProject: mockGetModrinthProject,
}));

import { apiRouter } from '../routes/api.js';
import { inMemoryModpacks } from '../controllers/modpackController.js';
import { resetStoreForTests } from '../services/dataStore.js';

const TEST_USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('Express API Routes & Zod Validation Middleware - api.ts', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json({ limit: '10mb' }));
    app.use('/api', apiRouter);

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}/api`;
        }
        resolve();
      });
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    resetStoreForTests();
    inMemoryModpacks.clear();
    mockSearchModrinthMods.mockResolvedValue([]);
    mockGetModrinthProjectVersions.mockResolvedValue([]);
    mockGetModrinthProject.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('GET /api/health returns service status flags', async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      timestamp: string;
      services: { supabase: boolean; modrinth: boolean };
    };
    expect(body.status).toBe('ok');
    expect(typeof body.timestamp).toBe('string');
    expect(body.services.supabase).toBe(false);
    expect(body.services.modrinth).toBe(true);
  });

  it('rejects invalid request bodies and query parameters via Zod middleware with 400 details', async () => {
    const badCreateRes = await fetch(`${baseUrl}/modpacks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ', modLoader: 'invalid-loader' }),
    });
    expect(badCreateRes.status).toBe(400);
    const badCreateBody = (await badCreateRes.json()) as {
      error: string;
      details: Array<{ field: string; message: string }>;
    };
    expect(badCreateBody.error).toBe('Validation failed for request body');
    expect(badCreateBody.details.some((d) => d.field === 'title')).toBe(true);
    expect(badCreateBody.details.some((d) => d.field === 'modLoader')).toBe(true);

    const badSearchRes = await fetch(`${baseUrl}/search?limit=500&page=0`);
    expect(badSearchRes.status).toBe(400);
    const badSearchBody = (await badSearchRes.json()) as {
      error: string;
      details: Array<{ field: string }>;
    };
    expect(badSearchBody.error).toBe('Validation failed for query parameters');
    expect(badSearchBody.details.map((d) => d.field)).toEqual(
      expect.arrayContaining(['limit', 'page'])
    );

    const badVoteRes = await fetch(`${baseUrl}/modpacks/pack-1/mods/mod-1/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vote: 'maybe', userId: TEST_USER_ID }),
    });
    expect(badVoteRes.status).toBe(400);

    const badCommentRes = await fetch(`${baseUrl}/modpacks/pack-1/mods/mod-1/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' }),
    });
    expect(badCommentRes.status).toBe(400);

    const badExportRes = await fetch(`${baseUrl}/modpacks/pack-1/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        modpack: { title: '', minecraftVersion: '1.21.1', modLoader: 'fabric', mods: [] },
        format: 'unknown',
      }),
    });
    expect(badExportRes.status).toBe(400);
  });

  it('executes full HTTP modpack lifecycle: sync user -> create -> add mod -> fetch -> export .mrpack -> delete', async () => {
    const syncRes = await fetch(`${baseUrl}/users/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: TEST_USER_ID, username: 'HttpTester' }),
    });
    expect(syncRes.status).toBe(200);

    const createRes = await fetch(`${baseUrl}/modpacks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'HTTP Integration Pack',
        modLoader: 'fabric',
        minecraftVersion: '1.21.1',
        createdBy: TEST_USER_ID,
        creatorName: 'HttpTester',
      }),
    });
    expect(createRes.status).toBe(201);
    const createdPack = (await createRes.json()) as { id: string; title: string };

    const listRes = await fetch(`${baseUrl}/modpacks?userId=${TEST_USER_ID}`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { modpacks: Array<{ id: string }> };
    expect(listBody.modpacks.map((p) => p.id)).toContain(createdPack.id);

    const addModRes = await fetch(`${baseUrl}/modpacks/${createdPack.id}/mods`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-user-id': TEST_USER_ID,
      },
      body: JSON.stringify({
        externalModId: 'AANobbMI',
        source: 'modrinth',
        slug: 'sodium',
        name: 'Sodium',
        summary: 'Rendering optimization',
      }),
    });
    expect(addModRes.status).toBe(201);

    const getRes = await fetch(`${baseUrl}/modpacks/${createdPack.id}?userId=${TEST_USER_ID}`);
    expect(getRes.status).toBe(200);
    const fetchedPack = (await getRes.json()) as { id: string; mods: Array<{ slug?: string }> };
    expect(fetchedPack.mods).toHaveLength(1);
    expect(fetchedPack.mods[0].slug).toBe('sodium');

    const exportRes = await fetch(`${baseUrl}/modpacks/${createdPack.id}/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modpack: fetchedPack, format: 'modrinth' }),
    });
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get('content-type')).toContain('application/x-modrinth-modpack+zip');
    const zipBytes = new Uint8Array(await exportRes.arrayBuffer());
    expect(zipBytes[0]).toBe(0x50); // 'P'
    expect(zipBytes[1]).toBe(0x4b); // 'K'

    const delRes = await fetch(`${baseUrl}/modpacks/${createdPack.id}?userId=${TEST_USER_ID}`, {
      method: 'DELETE',
    });
    expect(delRes.status).toBe(204);
  });

  it('handles search, recommendations, dependency resolution, and dependency analysis endpoints', async () => {
    mockSearchModrinthMods.mockResolvedValue([
      {
        id: 'modrinth-AANobbMI',
        source: 'modrinth',
        externalModId: 'AANobbMI',
        slug: 'sodium',
        name: 'Sodium',
        summary: 'Fast rendering',
        downloads: 5000000,
        categories: ['optimization'],
        loaders: ['fabric'],
        gameVersions: ['1.21.1'],
        dependencies: [],
      },
    ]);

    const searchRes = await fetch(`${baseUrl}/search?q=sodium&source=modrinth&loader=fabric`);
    expect(searchRes.status).toBe(200);
    const searchBody = (await searchRes.json()) as { results: Array<{ slug: string }>; total: number };
    expect(searchBody.total).toBeGreaterThanOrEqual(1);
    expect(searchBody.results[0].slug).toBe('sodium');

    mockFetchModDependencies.mockResolvedValueOnce({
      projectId: 'iris',
      loader: 'fabric',
      gameVersion: '1.21.1',
      resolvedVersion: { id: 'v1', versionNumber: '1.7.0', datePublished: '2026-01-01T00:00:00Z' },
      dependencies: [{ projectId: 'AANobbMI', name: 'Sodium', slug: 'sodium', type: 'required' }],
    });

    const depsRes = await fetch(`${baseUrl}/mods/iris/dependencies?loader=fabric&version=1.21.1`);
    expect(depsRes.status).toBe(200);
    const depsBody = (await depsRes.json()) as { dependencies: Array<{ name: string }> };
    expect(depsBody.dependencies[0].name).toBe('Sodium');

    const badDepsParamRes = await fetch(`${baseUrl}/mods/%20%20/dependencies`);
    expect(badDepsParamRes.status).toBe(400);

    const analyzeRes = await fetch(`${baseUrl}/analyze-dependencies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetLoader: 'fabric',
        targetGameVersion: '1.21.1',
        mods: [
          {
            id: 'mod-a',
            externalModId: 'mod-a',
            name: 'Mod A',
            loaders: ['fabric'],
            gameVersions: ['1.21.1'],
            dependencies: [{ projectId: 'mod-b', name: 'Mod B', type: 'required' }],
          },
          {
            id: 'mod-b',
            externalModId: 'mod-b',
            name: 'Mod B',
            loaders: ['fabric'],
            gameVersions: ['1.21.1'],
            dependencies: [],
          },
        ],
      }),
    });
    expect(analyzeRes.status).toBe(200);
    const analyzeBody = (await analyzeRes.json()) as { isValid: boolean; installOrder: string[] };
    expect(analyzeBody.isValid).toBe(true);
    expect(analyzeBody.installOrder).toEqual(['mod-b', 'mod-a']);

    const recsRes = await fetch(`${baseUrl}/recommendations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mods: [], loader: 'fabric', gameVersion: '1.21.1' }),
    });
    expect(recsRes.status).toBe(200);
    const recsBody = (await recsRes.json()) as { recommendations: unknown[] };
    expect(Array.isArray(recsBody.recommendations)).toBe(true);

    const resolveDepsRes = await fetch(`${baseUrl}/resolve-mod-dependencies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        loader: 'forge',
        gameVersion: '1.20.1',
        mod: {
          externalModId: '1234',
          source: 'curseforge',
          name: 'Test Addon',
          dependencies: [
            { id: '238222', name: 'JEI', source: 'curseforge', dependencyType: 'required' },
          ],
        },
      }),
    });
    expect(resolveDepsRes.status).toBe(200);
    const resolveBody = (await resolveDepsRes.json()) as { dependencies: Array<{ name: string }> };
    expect(resolveBody.dependencies).toHaveLength(1);
    expect(resolveBody.dependencies[0].name).toBe('JEI');
  });
});
