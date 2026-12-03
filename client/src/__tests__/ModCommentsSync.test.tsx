import React, { useState } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveModpackView } from '../components/ActiveModpackView';
import { useCollabSocket } from '../hooks/useCollabSocket';
import type { ModComment, Modpack } from '../types/consts';

// Simple in-memory event bus mocking Socket.IO across multiple mounted clients
type Listener = (...args: unknown[]) => void;

const { mockSocket, resetMockSocket, triggerSocketEvent } = vi.hoisted(() => {
    const listeners = new Map<string, Set<Listener>>();

    const trigger = (event: string, ...args: unknown[]) => {
        listeners.get(event)?.forEach((fn) => fn(...args));
    };

    return {
        mockSocket: {
            connected: true,
            connect: vi.fn(),
            emit: vi.fn(),
            on: vi.fn((event: string, fn: Listener) => {
                if (!listeners.has(event)) listeners.set(event, new Set());
                listeners.get(event)!.add(fn);
            }),
            off: vi.fn((event: string, fn: Listener) => {
                listeners.get(event)?.delete(fn);
            }),
        },
        resetMockSocket: () => {
            listeners.clear();
        },
        triggerSocketEvent: trigger,
    };
});

vi.mock('../services/socket', () => ({
    socket: mockSocket,
}));

const sampleModpack: Modpack = {
    id: 'pack-1',
    title: 'Test Adventure Pack',
    description: 'A test modpack',
    minecraftVersion: '1.21.1',
    modLoader: 'forge',
    contributors: ['ClientA', 'ClientB'],
    mods: [
        {
            id: 'mod-jei',
            name: 'Just Enough Items',
            summary: 'View items and recipes',
            source: 'modrinth',
            downloads: 5000000,
            votes: { yes: ['ClientA'], no: [] },
            comments: [],
        },
    ],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
};

/**
 * Harness simulating an independent client instance wired to useCollabSocket
 * and ActiveModpackView.
 */
const ClientInstance: React.FC<{ username: string }> = ({ username }) => {
    const [pack, setPack] = useState<Modpack>(sampleModpack);

    const appendComment = (modId: string, comment: ModComment) => {
        setPack((prev) => ({
            ...prev,
            mods: prev.mods.map((m) => {
                if (m.id !== modId) return m;
                if ((m.comments || []).some((c) => c.id === comment.id)) return m;
                return { ...m, comments: [...(m.comments || []), comment] };
            }),
        }));
    };

    useCollabSocket(pack.id, username, {
        onModCommented: (modId, comment) => {
            if (comment.user === username) return;
            appendComment(modId, comment);
        },
    });

    const handleCommentMod = (modId: string, text: string) => {
        const comment: ModComment = {
            id: `comment-${Date.now()}`,
            user: username,
            text,
            createdAt: new Date().toISOString(),
        };
        appendComment(modId, comment);
        // Simulate server broadcast to other connected clients
        mockSocket.emit('mod_comment', { modpackId: pack.id, modId, comment });
        triggerSocketEvent('mod_commented', { modId, comment });
    };

    return (
        <div data-testid={`client-${username}`}>
            <ActiveModpackView
                modpack={pack}
                currentUser={username}
                recommendations={[]}
                isLoadingRecs={false}
                installedModIds={new Set(['mod-jei'])}
                onRefreshRecommendations={vi.fn()}
                onAddMod={vi.fn()}
                onRemoveMod={vi.fn()}
                onVoteMod={vi.fn()}
                onCommentMod={handleCommentMod}
                onOpenExport={vi.fn()}
                onGoToSearch={vi.fn()}
            />
        </div>
    );
};

describe('Mod Comments — Local Posting & Cross-Client Sync', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        resetMockSocket();
    });

    it('posts a comment on Client A and displays it on Client B in real time', async () => {
        const user = userEvent.setup();

        // Render two separate client instances connected to the same modpack room
        render(
            <>
                <ClientInstance username="ClientA" />
                <ClientInstance username="ClientB" />
            </>
        );

        const clientA = screen.getByTestId('client-ClientA');
        const clientB = screen.getByTestId('client-ClientB');

        // Open the comments drawer on both clients
        await user.click(within(clientA).getByRole('button', { name: /comments \(0\)/i }));
        await user.click(within(clientB).getByRole('button', { name: /comments \(0\)/i }));

        // Client A types and submits a comment
        await user.type(
            within(clientA).getByPlaceholderText(/add comment\.\.\./i),
            'Works great with Create mod!'
        );

        await act(async () => {
            await user.click(within(clientA).getByRole('button', { name: /^post$/i }));
        });

        // Client A types and submits a comment
        const commentInputs = screen.getAllByPlaceholderText(/add comment\.\.\./i);
        await user.type(commentInputs[0], 'Works great with Create mod!');
        const postButtons = screen.getAllByRole('button', { name: /^post$/i });

        await act(async () => {
            await user.click(postButtons[0]);
        });

        // Comment should appear on Client A AND on Client B
        expect(clientA).toHaveTextContent('ClientA:');
        expect(clientA).toHaveTextContent('Works great with Create mod!');

        expect(clientB).toHaveTextContent('ClientA:');
        expect(clientB).toHaveTextContent('Works great with Create mod!');
    });
});