import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchDiscoverView } from '../components/SearchDiscoverView';
import type { ModItem, Modpack } from '../types/consts';

const { mockResolveModDependencies } = vi.hoisted(() => ({
    mockResolveModDependencies: vi.fn(),
}));

vi.mock('../services/api', () => ({
    resolveModDependencies: mockResolveModDependencies,
}));

// Stub NaturalLanguageSearch so tests stay focused on SearchDiscoverView behavior
vi.mock('../components/NaturalLanguageSearch', () => ({
    NaturalLanguageSearch: () => <div data-testid="nl-search-stub" />,
}));

const sampleMod: ModItem = {
    id: 'mod-create',
    name: 'Create',
    summary: 'Aesthetic technology and automation',
    source: 'modrinth',
    downloads: 12500000,
    loaders: ['forge'],
    gameVersions: ['1.21.1'],
};

const forgePack: Modpack = {
    id: 'pack-forge',
    title: 'Forge Tech Pack',
    description: 'Forge 1.21.1 pack',
    minecraftVersion: '1.21.1',
    modLoader: 'forge',
    mods: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
};

const fabricPack: Modpack = {
    id: 'pack-fabric',
    title: 'Fabric Vanilla+ Pack',
    description: 'Fabric 1.20.4 pack',
    minecraftVersion: '1.20.4',
    modLoader: 'fabric',
    mods: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
};

const baseProps = {
    searchResults: [sampleMod],
    searchSource: 'modrinth',
    isSearching: false,
    selectedLoader: 'forge',
    selectedVersion: '1.21.1',
    selectedCategory: 'all',
    selectedSource: 'both' as const,
    searchPage: 1,
    searchTotal: 25,
    modpacks: [forgePack, fabricPack],
    activeModpackId: 'pack-forge',
    onSearch: vi.fn(),
    onLoaderChange: vi.fn(),
    onVersionChange: vi.fn(),
    onCategoryChange: vi.fn(),
    onSourceChange: vi.fn(),
    onPageChange: vi.fn(),
    onAddModToPack: vi.fn(),
};

describe('SearchDiscoverView — Compatibility & Dependency Preview Modal', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('opens the modal, shows compatible status, and previews resolved dependencies', async () => {
        const user = userEvent.setup();
        const flywheelDep: ModItem = {
            id: 'mod-flywheel',
            name: 'Flywheel',
            summary: 'Rendering library',
            source: 'modrinth',
            downloads: 8000000,
        };

        mockResolveModDependencies.mockResolvedValue([flywheelDep]);

        render(<SearchDiscoverView {...baseProps} />);

        await user.click(screen.getByRole('button', { name: /add to modpack/i }));

        await waitFor(() => {
            expect(mockResolveModDependencies).toHaveBeenCalledWith(sampleMod, 'forge', '1.21.1');
        });

        expect(screen.getByText(/compatible with selected modpack/i)).toBeInTheDocument();
        expect(
            screen.getByText(/flywheel \(will be automatically installed\)/i)
        ).toBeInTheDocument();
    });

    it('shows a compatibility warning and re-checks dependencies when switching to an incompatible modpack', async () => {
        const user = userEvent.setup();
        mockResolveModDependencies.mockResolvedValue([]);

        render(<SearchDiscoverView {...baseProps} />);

        await user.click(screen.getByRole('button', { name: /add to modpack/i }));

        // Initially compatible with Forge 1.21.1
        expect(await screen.findByText(/compatible with selected modpack/i)).toBeInTheDocument();

        // Switch target modpack to Fabric 1.20.4
        await user.selectOptions(screen.getByRole('combobox'), 'pack-fabric');

        await waitFor(() => {
            expect(mockResolveModDependencies).toHaveBeenCalledWith(sampleMod, 'fabric', '1.20.4');
        });

        expect(
            screen.getByText(/warning: mod metadata may not explicitly list this loader\/version/i)
        ).toBeInTheDocument();
        expect(screen.getByText(/no additional required dependencies\./i)).toBeInTheDocument();
    });

    it('confirms installation and displays a notice listing automatically added dependencies', async () => {
        const user = userEvent.setup();
        const flywheelDep: ModItem = {
            id: 'mod-flywheel',
            name: 'Flywheel',
            summary: 'Rendering library',
            source: 'modrinth',
            downloads: 8000000,
        };

        mockResolveModDependencies.mockResolvedValue([flywheelDep]);
        const onAddModToPack = vi.fn().mockResolvedValue({ addedDeps: [flywheelDep] });

        render(<SearchDiscoverView {...baseProps} onAddModToPack={onAddModToPack} />);

        await user.click(screen.getByRole('button', { name: /add to modpack/i }));
        await screen.findByText(/flywheel \(will be automatically installed\)/i);

        await user.click(screen.getByRole('button', { name: /confirm & add mod/i }));

        await waitFor(() => {
            expect(onAddModToPack).toHaveBeenCalledWith(sampleMod, 'pack-forge');
        });

        expect(
            screen.getByText(/added "create" along with required dependencies: flywheel\./i)
        ).toBeInTheDocument();
    });

    it('triggers pagination callbacks when clicking Next 10 Rows', async () => {
        const user = userEvent.setup();
        const onPageChange = vi.fn();
        const onSearch = vi.fn();

        render(
            <SearchDiscoverView
                {...baseProps}
                onPageChange={onPageChange}
                onSearch={onSearch}
            />
        );

        expect(screen.getByRole('button', { name: /previous 10 rows/i })).toBeDisabled();

        await user.click(screen.getByRole('button', { name: /next 10 rows/i }));

        expect(onPageChange).toHaveBeenCalledWith(2);
        expect(onSearch).toHaveBeenCalledWith({ page: 2, limit: 10 });
    });
});