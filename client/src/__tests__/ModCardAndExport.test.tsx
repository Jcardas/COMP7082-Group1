import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExportModal } from '../components/ExportModal';
import { ModCard } from '../components/ModCard';
import type { ModItem, Modpack } from '../types/consts';

const { mockExportModpackZip } = vi.hoisted(() => ({
    mockExportModpackZip: vi.fn(),
}));

vi.mock('../services/api', () => ({
    exportModpackZip: mockExportModpackZip,
}));

const sampleMod: ModItem = {
    id: 'mod-create',
    name: 'Create',
    summary: 'Aesthetic technology and automation',
    source: 'modrinth',
    downloads: 12500000,
    similarity: 0.92,
    loaders: ['forge', 'neoforge'],
};

describe('ModCard', () => {
    it('renders mod metadata, match percentage, and triggers onAdd when not installed', async () => {
        const user = userEvent.setup();
        const onAdd = vi.fn();

        render(
            <ModCard
                mod={sampleMod}
                isInstalled={false}
                onAdd={onAdd}
                onRemove={vi.fn()}
            />
        );

        expect(screen.getByText('Create')).toBeInTheDocument();
        expect(screen.getByText(/match: 92%/i)).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: /add to modpack/i }));
        expect(onAdd).toHaveBeenCalledWith(sampleMod);
    });

    it('triggers onRemove when the mod is already installed', async () => {
        const user = userEvent.setup();
        const onRemove = vi.fn();

        render(
            <ModCard
                mod={sampleMod}
                isInstalled={true}
                onAdd={vi.fn()}
                onRemove={onRemove}
            />
        );

        await user.click(screen.getByRole('button', { name: /^remove$/i }));
        expect(onRemove).toHaveBeenCalledWith('mod-create');
    });
});

describe('ExportModal', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
        window.URL.revokeObjectURL = vi.fn();
    });

    it('disables Download ZIP when the modpack has no mods', () => {
        const emptyPack: Modpack = {
            id: 'pack-empty',
            title: 'Empty Pack',
            description: '',
            minecraftVersion: '1.21.1',
            modLoader: 'forge',
            mods: [],
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
        };

        render(<ExportModal isOpen={true} onClose={vi.fn()} modpack={emptyPack} />);
        expect(screen.getByRole('button', { name: /download zip/i })).toBeDisabled();
    });

    it('exports the modpack in the selected format and shows completion notice', async () => {
        const user = userEvent.setup();
        mockExportModpackZip.mockResolvedValue(new Blob(['zip-bytes'], { type: 'application/zip' }));

        const pack: Modpack = {
            id: 'pack-1',
            title: 'Sky Factory',
            description: '',
            minecraftVersion: '1.21.1',
            modLoader: 'fabric',
            mods: [sampleMod],
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
        };

        render(<ExportModal isOpen={true} onClose={vi.fn()} modpack={pack} />);

        // Switch export format to Modrinth
        await user.selectOptions(screen.getByRole('combobox'), 'modrinth');
        await user.click(screen.getByRole('button', { name: /download zip/i }));

        await waitFor(() => {
            expect(mockExportModpackZip).toHaveBeenCalledWith(pack, 'modrinth');
        });

        expect(
            await screen.findByText(/export complete\. download started\./i)
        ).toBeInTheDocument();
    });
});