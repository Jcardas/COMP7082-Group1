import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase.js', () => ({
  supabase: null,
}));

vi.mock('../lib/huggingface.js', () => ({
  isConfigured: false,
  generateEmbedding: vi.fn(async () => null),
}));

const {
  mockSearchModrinthMods,
  mockGetModrinthProject,
  mockGetModrinthProjectVersions,
  mockSearchCurseforgeMods,
} = vi.hoisted(() => ({
  mockSearchModrinthMods: vi.fn(),
  mockGetModrinthProject: vi.fn(),
  mockGetModrinthProjectVersions: vi.fn(),
  mockSearchCurseforgeMods: vi.fn(),
}));

vi.mock('../services/modrinth.js', () => ({
  searchModrinthMods: mockSearchModrinthMods,
  getModrinthProject: mockGetModrinthProject,
  getModrinthProjectVersions: mockGetModrinthProjectVersions,
}));

vi.mock('../services/curseforge.js', () => ({
  searchCurseforgeMods: mockSearchCurseforgeMods,
}));

import {
  computeNameMatchScore,
  getModpackRecommendations,
  parseNLPQuery,
  rankSearchCandidates,
  resolveRequiredDependenciesForMod,
  searchModsWithNLP,
} from '../services/search.js';
import type { ModItem } from '../types/consts.js';

function makeMod(overrides: Partial<ModItem> & { id: string; name: string }): ModItem {
  return {
    source: 'modrinth',
    externalModId: overrides.id,
    slug: overrides.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    summary: '',
    dependencies: [],
    categories: [],
    loaders: ['forge'],
    gameVersions: ['1.21.1'],
    downloads: 1000,
    ...overrides,
  };
}

describe('Search Ranking & NLP Parser - search.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchModrinthMods.mockResolvedValue([]);
    mockSearchCurseforgeMods.mockResolvedValue([]);
    mockGetModrinthProject.mockResolvedValue(null);
    mockGetModrinthProjectVersions.mockResolvedValue([]);
  });

  describe('parseNLPQuery()', () => {
    it('strips conversational filler and avoids false substring triggers', () => {
      const parsed = parseNLPQuery('I want mods for create');
      expect(parsed.cleanKeywords).toEqual(['create']);
      expect(parsed.matchedCategories).toEqual([]);
      expect(parsed.targetedQueries).toEqual(['create']);
    });

    it('detects optimization triggers with word boundaries', () => {
      const parsed = parseNLPQuery('mods that boost fps and reduce lag');
      expect(parsed.matchedCategories).toContain('optimization');
      expect(parsed.targetedQueries).toContain('sodium');
    });

    it('does not trigger "fps" or "ram" inside unrelated words like "framerate-less" or "program"', () => {
      const parsed = parseNLPQuery('program');
      expect(parsed.matchedCategories).not.toContain('optimization');
    });
  });

  describe('computeNameMatchScore()', () => {
    it('returns 1.0 for exact name or slug matches', () => {
      expect(computeNameMatchScore('Create', 'create', 'create', ['create'])).toBe(1.0);
      expect(computeNameMatchScore('JEI (Just Enough Items)', 'jei', 'jei', ['jei'])).toBe(1.0);
    });

    it('returns 0.85 for prefix matches and 0.72 for substring matches', () => {
      expect(computeNameMatchScore('Sodium Extra', 'sodium-extra', 'sodium', ['sodium'])).toBe(0.85);
      expect(computeNameMatchScore('Super Create Addon', 'super-create-addon', 'create', ['create'])).toBe(0.72);
    });

    it('scores partial token matches lower than full phrase matches and unrelated names at 0', () => {
      const partial = computeNameMatchScore(
        'Applied Technology',
        'applied-technology',
        'applied energistics',
        ['applied', 'energistics']
      );
      expect(partial).toBeGreaterThan(0);
      expect(partial).toBeLessThan(0.72);
      expect(computeNameMatchScore('Biomes O Plenty', 'biomes-o-plenty', 'sodium', ['sodium'])).toBe(0);
    });
  });

  describe('rankSearchCandidates()', () => {
    it('prioritizes exact name match + high downloads over obscure or addon results', () => {
      const candidates = [
        {
          mod: makeMod({
            id: 'addon-obscure',
            name: 'Create Tiny Gears Addon',
            summary: 'Adds tiny gears for Create automation',
            downloads: 450,
          }),
          similarity: 0.92,
        },
        {
          mod: makeMod({
            id: 'unrelated-semantic',
            name: 'Mechanical Kinetic Boiler',
            summary: 'Create steam and kinetic machines',
            downloads: 200000,
          }),
          similarity: 0.95,
        },
        {
          mod: makeMod({
            id: 'create-main',
            name: 'Create',
            slug: 'create',
            summary: 'Building Tools and Aesthetic Technology',
            downloads: 45000000,
          }),
          similarity: 0.5,
        },
      ];

      const ranked = rankSearchCandidates(candidates, 'create', ['create'], true);
      expect(ranked.map((m) => m.id)).toEqual([
        'create-main',
        'addon-obscure',
        'unrelated-semantic',
      ]);
    });

    it('weights downloads heavily when two mods have comparable name matches', () => {
      const candidates = [
        {
          mod: makeMod({
            id: 'sodium-clone',
            name: 'Sodium',
            slug: 'sodium-clone',
            downloads: 120,
          }),
          similarity: 0.8,
        },
        {
          mod: makeMod({
            id: 'sodium-official',
            name: 'Sodium',
            slug: 'sodium',
            downloads: 32000000,
          }),
          similarity: 0.8,
        },
      ];

      const ranked = rankSearchCandidates(candidates, 'sodium', ['sodium'], false);
      expect(ranked[0].id).toBe('sodium-official');
    });
  });

  describe('searchModsWithNLP()', () => {
    it('merges, deduplicates, sorts by downloads, and paginates empty-query browse results', async () => {
      const modA = makeMod({ id: 'modrinth-1', name: 'Sodium', downloads: 5000000 });
      const modB = makeMod({ id: 'curseforge-2', source: 'curseforge', name: 'JEI', downloads: 9000000 });
      const modADup = makeMod({ id: 'modrinth-1', name: 'Sodium', downloads: 5000000 });

      mockSearchModrinthMods.mockResolvedValueOnce([modA]);
      mockSearchCurseforgeMods.mockResolvedValueOnce([modB, modADup]);

      const response = await searchModsWithNLP({
        query: '',
        loader: 'fabric',
        gameVersion: '1.21.1',
        page: 1,
        limit: 1,
      });

      expect(response.source).toBe('api-fallback');
      expect(response.total).toBe(2);
      expect(response.results).toHaveLength(1);
      expect(response.results[0].id).toBe('curseforge-2');
    });

    it('queries only Modrinth when source is modrinth and ranks results in fallback mode', async () => {
      mockSearchModrinthMods.mockResolvedValue([
        makeMod({ id: 'modrinth-sodium', name: 'Sodium', slug: 'sodium', downloads: 10000000 }),
        makeMod({ id: 'modrinth-extra', name: 'Sodium Extra', slug: 'sodium-extra', downloads: 200000 }),
      ]);

      const response = await searchModsWithNLP({
        query: 'mods that boost fps',
        source: 'modrinth',
        loader: 'fabric',
        gameVersion: '1.21.1',
        limit: 5,
      });

      expect(mockSearchCurseforgeMods).not.toHaveBeenCalled();
      expect(response.source).toBe('api-fallback');
      expect(response.results[0].id).toBe('modrinth-sodium');
    });
  });

  describe('resolveRequiredDependenciesForMod()', () => {
    it('resolves required Modrinth dependencies from project versions and skips optional ones', async () => {
      mockGetModrinthProjectVersions.mockResolvedValueOnce([
        {
          id: 'ver-1',
          dependencies: [
            { project_id: 'fabric-api-id', dependency_type: 'required' },
            { project_id: 'modmenu-id', dependency_type: 'optional' },
          ],
        },
      ]);
      mockGetModrinthProject.mockResolvedValueOnce({
        id: 'fabric-api-id',
        slug: 'fabric-api',
        title: 'Fabric API',
        description: 'Core hooks',
        downloads: 15000000,
        categories: ['library'],
        loaders: ['fabric'],
        game_versions: ['1.21.1'],
      });

      const parentMod = makeMod({
        id: 'modrinth-iris',
        externalModId: 'iris',
        name: 'Iris',
      });

      const deps = await resolveRequiredDependenciesForMod(parentMod, 'fabric', '1.21.1');

      expect(deps).toHaveLength(1);
      expect(deps[0]).toEqual(
        expect.objectContaining({
          id: 'modrinth-fabric-api-id',
          name: 'Fabric API',
          slug: 'fabric-api',
        })
      );
      expect(mockGetModrinthProject).toHaveBeenCalledTimes(1);
    });

    it('falls back to inline required ModDependency items when external version lookup yields none', async () => {
      const modWithInlineDep = makeMod({
        id: 'curseforge-100',
        source: 'curseforge',
        name: 'Addon Mod',
        dependencies: [
          { id: '238222', name: 'JEI', source: 'curseforge', dependencyType: 'required' },
          { id: '999', name: 'Optional Lib', source: 'curseforge', dependencyType: 'optional' },
        ],
      });

      const deps = await resolveRequiredDependenciesForMod(modWithInlineDep, 'forge', '1.20.1');

      expect(deps).toHaveLength(1);
      expect(deps[0]).toEqual(
        expect.objectContaining({
          id: 'curseforge-238222',
          name: 'JEI',
          loaders: ['forge'],
          gameVersions: ['1.20.1'],
        })
      );
    });
  });

  describe('getModpackRecommendations()', () => {
    it('suggests companion mods and excludes mods already installed in the pack', async () => {
      const installedCreate = makeMod({
        id: 'modrinth-create',
        externalModId: 'create',
        slug: 'create',
        name: 'Create',
        categories: ['technology'],
      });

      mockSearchModrinthMods.mockImplementation(async ({ query }) => {
        if (query === 'create-steam-and-rails') {
          return [
            makeMod({
              id: 'modrinth-steam-rails',
              externalModId: 'steam-rails',
              slug: 'create-steam-and-rails',
              name: 'Create: Steam n Rails',
              downloads: 4000000,
            }),
            // Duplicate of already installed Create should be filtered out
            installedCreate,
          ];
        }
        return [
          makeMod({
            id: 'modrinth-jei',
            externalModId: 'jei',
            slug: 'jei',
            name: 'Just Enough Items',
            downloads: 20000000,
          }),
        ];
      });

      const recs = await getModpackRecommendations([installedCreate], 'forge', '1.20.1');

      expect(recs.some((m) => m.slug === 'create')).toBe(false);
      expect(recs.map((m) => m.slug)).toContain('create-steam-and-rails');
      expect(recs[0].downloads ?? 0).toBeGreaterThanOrEqual(recs[recs.length - 1].downloads ?? 0);
    });
  });
});
