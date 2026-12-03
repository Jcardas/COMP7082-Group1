import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useModpack } from '../hooks/useModpack';
import type { ModItem, Modpack } from '../types/consts';

const {
    mockGetModpack,
    mockResolveModDependencies,
    mockAddModToPackApi,
    mockUpdateModpack,
    mockVoteModApi,
    mockSocketEmit,
} = vi.hoisted(() => ({
    mockGetModpack: vi.fn(),
    mockResolveModDependencies: vi.fn(),
    mockAddModToPackApi: vi.fn(),
    mockUpdateModpack: vi.fn(),
    mockVoteModApi: vi.fn(),
    mockSocketEmit: vi.fn(),
}));

vi.mock('../services/api', () => ({
    ModpackNotFoundError: class ModpackNotFoundError extends Error {},
    ModpackAccessError: class ModpackAccessError extends Error {},
    listModpacks: vi.fn().mockResolvedValue([]),
    listFriends: vi.fn().mockResolvedValue([]),
    listFriendRequests: vi.fn().mockResolvedValue({ incoming: [], outgoing: [] }),
    listModpackInvites: vi.fn().mockResolvedValue([]),
    searchMods: vi.fn().mockResolvedValue({ results: [], source: 'modrinth', total: 0 }),
    getRecommendations: vi.fn().mockResolvedValue([]),
    getModpack: mockGetModpack,
    resolveModDependencies: mockResolveModDependencies,
    addModToPackApi: mockAddModToPackApi,
    updateModpack: mockUpdateModpack,
    voteModApi: mockVoteModApi,
    removeModFromPackApi: vi.fn().mockResolvedValue(undefined),
    commentModApi: vi.fn().mockResolvedValue({}),
}));

vi.mock('../services/socket', () => ({
    socket: {
        emit: mockSocketEmit,
    },
}));

const initialPack: Modpack = {
    id: 'pack-1',
    title: 'Test Pack',
    description: 'Hook unit test modpack',
    minecraftVersion: '1.21.1',
    modLoader: 'forge',
    contributors: ['James', 'Alex'],
    pendingInvites: [],
    mods: [
        {
            id: 'mod-jei',
            name: 'Just Enough Items',
            summary: 'View items and recipes',
            source: 'modrinth',
            downloads: 5000000,
            votes: { yes: [], no: [] },
            comments: [],
        },
    ],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('useModpack — Voting & Dependency Resolution', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetModpack.mockResolvedValue(initialPack);
        mockAddModToPackApi.mockResolvedValue({});
        mockUpdateModpack.mockResolvedValue(initialPack);
        mockVoteModApi.mockResolvedValue(null);
    });

    it('toggles yes/no votes and switches sides cleanly', async () => {
        const { result } = renderHook(() =>
            useModpack('pack-1', 'James', 'user-1', 'MCMC-1111')
        );

        await waitFor(() => {
            expect(result.current.modpack.mods).toHaveLength(1);
        });

        // 1. Cast a YES vote
        act(() => {
            result.current.voteMod('mod-jei', 'yes');
        });
        expect(result.current.modpack.mods[0].votes).toEqual({ yes: ['James'], no: [] });
        expect(mockSocketEmit).toHaveBeenCalledWith('mod_vote', {
            modpackId: 'pack-1',
            modId: 'mod-jei',
            vote: 'yes',
            user: 'James',
        });

        // 2. Switch from YES to NO
        act(() => {
            result.current.voteMod('mod-jei', 'no');
        });
        expect(result.current.modpack.mods[0].votes).toEqual({ yes: [], no: ['James'] });

        // 3. Click NO again to remove the vote
        act(() => {
            result.current.voteMod('mod-jei', 'no');
        });
        expect(result.current.modpack.mods[0].votes).toEqual({ yes: [], no: [] });
    });

    it('automatically resolves and installs required dependencies when adding a mod', async () => {
        const mainMod: ModItem = {
            id: 'mod-create',
            name: 'Create',
            summary: 'Aesthetic technology',
            source: 'modrinth',
            downloads: 12000000,
        };

        const requiredDep: ModItem = {
            id: 'mod-flywheel',
            name: 'Flywheel',
            summary: 'Rendering library',
            source: 'modrinth',
            downloads: 8000000,
        };

        mockResolveModDependencies.mockResolvedValue([requiredDep]);

        const { result } = renderHook(() =>
            useModpack('pack-1', 'James', 'user-1', 'MCMC-1111')
        );

        await waitFor(() => {
            expect(result.current.modpack.id).toBe('pack-1');
        });

        let addResult: { addedDeps: ModItem[] } = { addedDeps: [] };
        await act(async () => {
            addResult = await result.current.addModToTargetPack(mainMod, 'pack-1');
        });

        // Dependency resolver called with the target pack's loader and Minecraft version
        expect(mockResolveModDependencies).toHaveBeenCalledWith(mainMod, 'forge', '1.21.1');
        expect(addResult.addedDeps).toEqual([requiredDep]);

        // Both the main mod and its dependency are now in the modpack
        const modIds = result.current.modpack.mods.map((m) => m.id);
        expect(modIds).toContain('mod-create');
        expect(modIds).toContain('mod-flywheel');

        // Socket.IO broadcast and API persistence triggered for both items
        expect(mockSocketEmit).toHaveBeenCalledWith(
            'mod_add',
            expect.objectContaining({ modpackId: 'pack-1', user: 'James' })
        );
        expect(mockAddModToPackApi).toHaveBeenCalledTimes(2);
    });

    it('applies remote collaborator votes while ignoring echoed self-votes', async () => {
        const { result } = renderHook(() =>
            useModpack('pack-1', 'James', 'user-1', 'MCMC-1111')
        );

        await waitFor(() => {
            expect(result.current.modpack.mods).toHaveLength(1);
        });

        // Remote user's vote should be applied
        act(() => {
            result.current.applyRemoteModVoted('mod-jei', 'yes', 'Alex');
        });
        expect(result.current.modpack.mods[0].votes).toEqual({ yes: ['Alex'], no: [] });

        // Echoed vote from currentUser ('James') should be ignored
        act(() => {
            result.current.applyRemoteModVoted('mod-jei', 'yes', 'James');
        });
        expect(result.current.modpack.mods[0].votes).toEqual({ yes: ['Alex'], no: [] });
    });
});