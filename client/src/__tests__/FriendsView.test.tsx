import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FriendsView } from '../components/FriendsView';
import type { FriendItem, FriendRequest } from '../types/consts';

const baseProps = {
    friends: [] as FriendItem[],
    incomingFriendRequests: [] as FriendRequest[],
    outgoingFriendRequests: [] as FriendRequest[],
    modpacks: [],
    invites: [],
    onSendFriendRequest: vi.fn(),
    onAcceptFriendRequest: vi.fn(),
    onDeclineFriendRequest: vi.fn(),
    onRemoveFriend: vi.fn(),
    onInviteFriendToModpack: vi.fn(),
};

describe('FriendsView — Adding and Managing Friends', () => {
    it('sends a friend request with an uppercased friend code and shows confirmation', async () => {
        const user = userEvent.setup();
        const mockRequest: FriendRequest = {
            id: 'req-1',
            fromUserId: 'user-1',
            fromUsername: 'James',
            fromFriendCode: 'MCMC-1111',
            toUserId: 'user-2',
            toUsername: 'Alex',
            toFriendCode: 'MCMC-4821',
            status: 'pending',
            createdAt: '2026-12-01T00:00:00.000Z',
        };

        const onSendFriendRequest = vi.fn().mockResolvedValue(mockRequest);

        render(<FriendsView {...baseProps} onSendFriendRequest={onSendFriendRequest} />);

        // Open the "Add Friend" modal
        await user.click(screen.getByRole('button', { name: /\+ add friend/i }));

        // Enter a lowercase friend code with extra whitespace
        const input = screen.getByPlaceholderText(/e\.g\. mcmc-4821/i);
        await user.type(input, '  mcmc-4821  ');
        await user.click(screen.getByRole('button', { name: /send friend request/i }));

        await waitFor(() => {
            expect(onSendFriendRequest).toHaveBeenCalledWith('MCMC-4821');
        });

        // Confirmation banner should appear and modal should close
        expect(
            screen.getByText(/friend request sent to alex \(mcmc-4821\)/i)
        ).toBeInTheDocument();
        expect(screen.queryByPlaceholderText(/e\.g\. mcmc-4821/i)).not.toBeInTheDocument();
    });

    it('displays an error message if sending a friend request fails', async () => {
        const user = userEvent.setup();
        const onSendFriendRequest = vi
            .fn()
            .mockRejectedValue(new Error('No user found with that friend code.'));

        render(<FriendsView {...baseProps} onSendFriendRequest={onSendFriendRequest} />);

        await user.click(screen.getByRole('button', { name: /\+ add friend/i }));
        await user.type(screen.getByPlaceholderText(/e\.g\. mcmc-4821/i), 'MCMC-9999');
        await user.click(screen.getByRole('button', { name: /send friend request/i }));

        expect(
            await screen.findByText('No user found with that friend code.')
        ).toBeInTheDocument();
    });

    it('allows accepting and declining incoming friend requests', async () => {
        const user = userEvent.setup();
        const onAcceptFriendRequest = vi.fn().mockResolvedValue({});
        const onDeclineFriendRequest = vi.fn().mockResolvedValue(undefined);

        const incoming: FriendRequest[] = [
            {
                id: 'req-42',
                fromUserId: 'user-3',
                fromUsername: 'Sam',
                fromFriendCode: 'MCMC-3333',
                toUserId: 'user-1',
                toUsername: 'James',
                toFriendCode: 'MCMC-1111',
                status: 'pending',
                createdAt: '2026-12-01T00:00:00.000Z',
            },
        ];

        render(
            <FriendsView
                {...baseProps}
                incomingFriendRequests={incoming}
                onAcceptFriendRequest={onAcceptFriendRequest}
                onDeclineFriendRequest={onDeclineFriendRequest}
            />
        );

        await user.click(screen.getByRole('button', { name: /^accept$/i }));
        expect(onAcceptFriendRequest).toHaveBeenCalledWith('req-42');

        await user.click(screen.getByRole('button', { name: /^decline$/i }));
        expect(onDeclineFriendRequest).toHaveBeenCalledWith('req-42');
    });
});