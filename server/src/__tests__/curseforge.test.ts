// server/src/__tests__/curseforge.test.ts
// Unit tests for the CurseForge v1 API wrapper service.
// Tests API key configuration gating, loader enum mapping, ModItem normalization,
// single-mod lookup, and graceful error fallbacks.

import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGet, mockCreate } = vi.hoisted(() => {
  const get = vi.fn();
  const create = vi.fn(() => ({ get }));
  return { mockGet: get, mockCreate: create };
});

vi.mock('axios', () => ({
  default: {
    create: mockCreate,
  },
}));

vi.mock('../config/index.js', () => ({
  config: {
    curseforge: {
      apiKey: 'test-cf-api-key',
      baseUrl: 'https://api.curseforge.com/v1',
    },
  },
}));

import { searchCurseforgeMods, getCurseforgeMod } from '../services/curseforge.js';

describe('CurseForge Service Wrapper - curseforge.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('searchCurseforgeMods()', () => {
    it('maps loader names to CurseForge modLoaderType integers and normalizes ModItem payloads', async () => {
      mockGet.mockResolvedValueOnce({
        data: {
          data: [
            {
              id: 238222,
              slug: 'jei',
              name: 'Just Enough Items (JEI)',
              summary: 'View Items and Recipes',
              downloadCount: 250000000,
              logo: {
                thumbnailUrl: 'https://media.forgecdn.net/jei-thumb.png',
                url: 'https://media.forgecdn.net/jei.png',
              },
              links: {
                websiteUrl: 'https://www.curseforge.com/minecraft/mc-mods/jei',
              },
              categories: [{ name: 'Map and Information' }, { name: 'Utility' }],
              latestFilesIndexes: [
                { gameVersion: '1.21.1', modLoader: 1 },
                { gameVersion: '1.20.1', modLoader: 4 },
              ],
            },
            {
              id: 999111,
              slug: 'fallback-mod',
              name: 'Fallback Mod',
              summary: '',
              downloadCount: 0,
              logo: { url: 'https://media.forgecdn.net/fallback.png' },
              categories: [],
              latestFilesIndexes: [{ gameVersion: '1.21.1', modLoader: 6 }],
            },
          ],
        },
      });

      const results = await searchCurseforgeMods({
        query: 'jei',
        loader: 'neoforge',
        gameVersion: '1.21.1',
        index: 2,
        limit: 15,
      });

      expect(mockGet).toHaveBeenCalledWith('/mods/search', {
        params: {
          gameId: 432,
          classId: 6,
          pageSize: 15,
          searchFilter: 'jei',
          gameVersion: '1.21.1',
          modLoaderType: 6,
          pageIndex: 2,
        },
      });

      expect(results).toHaveLength(2);
      expect(results[0]).toEqual(
        expect.objectContaining({
          id: 'curseforge-238222',
          source: 'curseforge',
          externalModId: '238222',
          slug: 'jei',
          name: 'Just Enough Items (JEI)',
          summary: 'View Items and Recipes',
          iconUrl: 'https://media.forgecdn.net/jei-thumb.png',
          projectUrl: 'https://www.curseforge.com/minecraft/mc-mods/jei',
          downloads: 250000000,
          categories: ['Map and Information', 'Utility'],
          loaders: ['forge', 'fabric'],
          gameVersions: ['1.21.1', '1.20.1'],
        })
      );

      // Fallback URL and primary logo url when links.websiteUrl & thumbnailUrl are omitted
      expect(results[1]).toEqual(
        expect.objectContaining({
          id: 'curseforge-999111',
          iconUrl: 'https://media.forgecdn.net/fallback.png',
          projectUrl: 'https://www.curseforge.com/minecraft/mc-mods/fallback-mod',
          loaders: ['other'],
        })
      );
    });

    it('maps forge, fabric, and quilt loader filters to 1, 4, and 5 respectively', async () => {
      mockGet.mockResolvedValue({ data: { data: [] } });

      await searchCurseforgeMods({ loader: 'Forge' });
      expect(mockGet).toHaveBeenLastCalledWith('/mods/search', {
        params: expect.objectContaining({ modLoaderType: 1 }),
      });

      await searchCurseforgeMods({ loader: 'Fabric' });
      expect(mockGet).toHaveBeenLastCalledWith('/mods/search', {
        params: expect.objectContaining({ modLoaderType: 4 }),
      });

      await searchCurseforgeMods({ loader: 'Quilt' });
      expect(mockGet).toHaveBeenLastCalledWith('/mods/search', {
        params: expect.objectContaining({ modLoaderType: 5 }),
      });
    });

    it('returns an empty array gracefully when the CurseForge search API fails', async () => {
      mockGet.mockRejectedValueOnce(new Error('CurseForge 503'));

      const results = await searchCurseforgeMods({ query: 'create' });
      expect(results).toEqual([]);
    });

    it('returns an empty array without calling HTTP when CurseForge API key is unconfigured or placeholder', async () => {
      vi.resetModules();
      vi.doMock('../config/index.js', () => ({
        config: {
          curseforge: {
            apiKey: 'your_curseforge_api_key_here',
            baseUrl: 'https://api.curseforge.com/v1',
          },
        },
      }));

      const { searchCurseforgeMods: unconfiguredSearch, getCurseforgeMod: unconfiguredGet } =
        await import('../services/curseforge.js');

      const searchResults = await unconfiguredSearch({ query: 'sodium' });
      const modResult = await unconfiguredGet(238222);

      expect(searchResults).toEqual([]);
      expect(modResult).toBeNull();
      expect(mockGet).not.toHaveBeenCalled();
    });
  });

  describe('getCurseforgeMod()', () => {
    it('fetches individual mod metadata and returns null on API error', async () => {
      mockGet.mockResolvedValueOnce({
        data: { data: { id: 328085, name: 'Create' } },
      });

      const mod = await getCurseforgeMod(328085);
      expect(mockGet).toHaveBeenCalledWith('/mods/328085');
      expect(mod).toEqual({ id: 328085, name: 'Create' });

      mockGet.mockRejectedValueOnce(new Error('Not found'));
      const missing = await getCurseforgeMod(99999999);
      expect(missing).toBeNull();
    });
  });
});
