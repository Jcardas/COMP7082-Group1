import React, { useState } from 'react';
import type { FriendItem, FriendRequest, Modpack, ModpackInvite } from '../types/consts';

interface FriendsViewProps {
  friends: FriendItem[];
  incomingFriendRequests?: FriendRequest[];
  outgoingFriendRequests?: FriendRequest[];
  modpacks: Modpack[];
  invites?: ModpackInvite[];
  onSendFriendRequest: (friendCode: string) => Promise<FriendRequest>;
  onAcceptFriendRequest: (requestId: string) => Promise<FriendItem>;
  onDeclineFriendRequest: (requestId: string) => Promise<void>;
  onRemoveFriend: (id: string) => Promise<void>;
  onInviteFriendToModpack: (modpackId: string, friendCodeOrUsername: string) => Promise<void>;
  onAcceptInvite?: (inviteId: string) => Promise<void>;
  onDeclineInvite?: (inviteId: string) => Promise<void>;
}

export const FriendsView: React.FC<FriendsViewProps> = ({
  friends,
  incomingFriendRequests = [],
  outgoingFriendRequests = [],
  modpacks,
  invites = [],
  onSendFriendRequest,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onRemoveFriend,
  onInviteFriendToModpack,
  onAcceptInvite,
  onDeclineInvite,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [friendCode, setFriendCode] = useState('');
  const [requestStatus, setRequestStatus] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  const [viewingFriend, setViewingFriend] = useState<FriendItem | null>(null);
  const [invitingFriend, setInvitingFriend] = useState<FriendItem | null>(null);
  const [selectedModpackId, setSelectedModpackId] = useState<string>(modpacks[0]?.id || '');
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = friendCode.trim().toUpperCase();
    if (!cleaned) return;
    setRequestError(null);
    setRequestStatus(null);
    try {
      const req = await onSendFriendRequest(cleaned);
      setFriendCode('');
      setIsAddModalOpen(false);
      setRequestStatus(
        `Friend request sent to ${req.toUsername} (${req.toFriendCode}). They will appear in your friends list once they accept.`
      );
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Failed to send friend request.');
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invitingFriend || !selectedModpackId) return;
    await onInviteFriendToModpack(
      selectedModpackId,
      invitingFriend.friendCode || invitingFriend.username
    );
    setInviteMessage(
      `Invitation sent to ${invitingFriend.username}. They will be permanently added as a collaborator once they accept.`
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
        <h1 className="text-lg font-bold text-white">Friends &amp; Invitations</h1>
        <button
          type="button"
          onClick={() => {
            setRequestError(null);
            setFriendCode('');
            setIsAddModalOpen(true);
          }}
          className="cursor-pointer border border-neutral-600 bg-neutral-800 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:border-neutral-400 hover:bg-neutral-700"
        >
          + Add Friend
        </button>
      </div>

      {requestStatus && (
        <div className="border border-neutral-700 bg-neutral-900 p-3 text-xs text-white">
          {requestStatus}
        </div>
      )}

      {/* Incoming Friend Requests */}
      {incomingFriendRequests.length > 0 && (
        <div className="border border-neutral-700 bg-neutral-950 p-3 text-xs space-y-2">
          <strong className="text-white block">Incoming Friend Requests</strong>
          <div className="space-y-1.5">
            {incomingFriendRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 border border-neutral-800 bg-neutral-900 p-2"
              >
                <div className="flex items-center gap-2.5">
                  <img
                    src={req.fromAvatarUrl || '/MCMC.png'}
                    alt={req.fromUsername}
                    className="h-8 w-8 border border-neutral-800 bg-neutral-950 object-contain"
                  />
                  <div>
                    <span className="font-bold text-white">{req.fromUsername}</span>{' '}
                    <span className="text-neutral-400">({req.fromFriendCode})</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onAcceptFriendRequest(req.id)}
                    className="cursor-pointer border border-neutral-600 bg-neutral-800 px-2.5 py-1 font-bold text-white transition-colors hover:border-neutral-400 hover:bg-neutral-700"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeclineFriendRequest(req.id)}
                    className="cursor-pointer border border-neutral-800 bg-neutral-950 px-2.5 py-1 text-neutral-400 transition-colors hover:border-neutral-600 hover:bg-neutral-900 hover:text-neutral-200"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Outgoing Pending Friend Requests */}
      {outgoingFriendRequests.length > 0 && (
        <div className="border border-neutral-800 bg-neutral-950 p-3 text-xs space-y-2">
          <strong className="text-neutral-300 block">Sent Friend Requests (Pending)</strong>
          <div className="space-y-1.5">
            {outgoingFriendRequests.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between border border-neutral-800 bg-neutral-900/50 px-2.5 py-1.5"
              >
                <span className="text-neutral-300">
                  {req.toUsername} <span className="text-neutral-500">({req.toFriendCode})</span>
                </span>
                <span className="text-neutral-500">Pending Acceptance</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Modpack Invitations Section */}
      {invites.length > 0 && (
        <div className="border border-neutral-700 bg-neutral-950 p-3 text-xs space-y-2">
          <strong className="text-white block">Modpack Invitations</strong>
          <div className="space-y-1.5">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 border border-neutral-800 bg-neutral-900 p-2"
              >
                <div>
                  <span className="font-bold text-white">{inv.modpackTitle}</span>{' '}
                  <span className="text-neutral-400">— Invited by {inv.invitedBy}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {onAcceptInvite && (
                    <button
                      type="button"
                      onClick={() => void onAcceptInvite(inv.id)}
                      className="cursor-pointer border border-neutral-600 bg-neutral-800 px-2.5 py-1 font-bold text-white transition-colors hover:border-neutral-400 hover:bg-neutral-700"
                    >
                      Accept Invite
                    </button>
                  )}
                  {onDeclineInvite && (
                    <button
                      type="button"
                      onClick={() => void onDeclineInvite(inv.id)}
                      className="cursor-pointer border border-neutral-800 bg-neutral-950 px-2.5 py-1 text-neutral-400 transition-colors hover:border-neutral-600 hover:bg-neutral-900 hover:text-neutral-200"
                    >
                      Decline
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {friends.length === 0 ? (
        <div className="border border-neutral-800 bg-neutral-950 p-6 text-center text-xs text-neutral-400">
          No friends added yet.
        </div>
      ) : (
        <div className="space-y-2">
          {friends.map((friend) => (
            <div
              key={friend.id}
              className="flex flex-wrap items-center justify-between gap-4 border border-neutral-800 bg-neutral-950 p-3 text-xs"
            >
              <div className="flex items-center gap-3">
                <img
                  src={friend.avatarUrl || '/MCMC.png'}
                  alt={friend.username}
                  className="h-10 w-10 border border-neutral-800 bg-neutral-900 object-contain"
                />
                <div>
                  <strong className="text-sm text-white">{friend.username}</strong>
                  <p className="text-neutral-400">Friend Code: {friend.friendCode}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewingFriend(friend)}
                  className="cursor-pointer border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-neutral-200 transition-colors hover:border-neutral-500 hover:bg-neutral-800 hover:text-white"
                >
                  View Profile
                </button>
                <button
                  type="button"
                  disabled={modpacks.length === 0}
                  onClick={() => {
                    setInvitingFriend(friend);
                    setSelectedModpackId(modpacks[0]?.id || '');
                    setInviteMessage(null);
                  }}
                  className="cursor-pointer border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-neutral-200 transition-colors enabled:hover:border-neutral-500 enabled:hover:bg-neutral-800 enabled:hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Invite to Modpack
                </button>
                <button
                  type="button"
                  onClick={() => void onRemoveFriend(friend.id)}
                  className="cursor-pointer border border-neutral-700 bg-neutral-900 px-2.5 py-1 text-neutral-300 transition-colors hover:border-neutral-500 hover:bg-neutral-800 hover:text-white"
                >
                  Remove Friend
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Send Friend Request Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-neutral-700 bg-neutral-950 p-4 text-xs text-neutral-200 space-y-3">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <strong className="text-sm text-white">Send Friend Request</strong>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="cursor-pointer border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200 transition-colors hover:border-neutral-500 hover:bg-neutral-800 hover:text-white"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-3">
              <div>
                <label className="block text-neutral-400 mb-1">Friend Code</label>
                <input
                  type="text"
                  required
                  value={friendCode}
                  onChange={(e) => setFriendCode(e.target.value)}
                  placeholder="e.g. MCMC-4821"
                  className="w-full border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 font-mono text-white"
                />
                <p className="mt-1 text-[11px] text-neutral-500">
                  Sends a friend request. Their username will appear once they accept.
                </p>
              </div>

              {requestError && (
                <div className="border border-red-800 bg-red-950/60 p-2 text-red-200">
                  {requestError}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-neutral-800 pt-3">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="cursor-pointer border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-neutral-300 transition-colors hover:border-neutral-500 hover:bg-neutral-800 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cursor-pointer border border-neutral-600 bg-neutral-800 px-3 py-1.5 font-bold text-white transition-colors hover:border-neutral-400 hover:bg-neutral-700"
                >
                  Send Friend Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Friend Profile Modal */}
      {viewingFriend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-neutral-700 bg-neutral-950 p-4 text-xs text-neutral-200 space-y-3">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <strong className="text-sm text-white">Friend Profile</strong>
              <button
                type="button"
                onClick={() => setViewingFriend(null)}
                className="cursor-pointer border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200 transition-colors hover:border-neutral-500 hover:bg-neutral-800 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="flex items-center gap-3">
              <img
                src={viewingFriend.avatarUrl || '/MCMC.png'}
                alt={viewingFriend.username}
                className="h-14 w-14 border border-neutral-800 bg-neutral-900 object-contain"
              />
              <div>
                <p className="text-sm font-bold text-white">{viewingFriend.username}</p>
                <p className="text-neutral-400">Friend Code: {viewingFriend.friendCode}</p>
              </div>
            </div>

            <p className="border border-neutral-800 bg-neutral-900 p-2.5 text-neutral-300">
              {viewingFriend.bio || 'No bio provided.'}
            </p>
          </div>
        </div>
      )}

      {/* Invite Friend to Modpack Modal */}
      {invitingFriend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-neutral-700 bg-neutral-950 p-4 text-xs text-neutral-200 space-y-3">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <strong className="text-sm text-white">
                Invite {invitingFriend.username} to Modpack
              </strong>
              <button
                type="button"
                onClick={() => setInvitingFriend(null)}
                className="cursor-pointer border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200 transition-colors hover:border-neutral-500 hover:bg-neutral-800 hover:text-white"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="space-y-3">
              <div>
                <label className="block text-neutral-400 mb-1">Select Modpack</label>
                <select
                  value={selectedModpackId}
                  onChange={(e) => setSelectedModpackId(e.target.value)}
                  className="w-full cursor-pointer border border-neutral-700 bg-neutral-900 px-2.5 py-2 text-white transition-colors hover:border-neutral-500"
                >
                  {modpacks.map((pack) => (
                    <option key={pack.id} value={pack.id}>
                      {pack.title} (MC {pack.minecraftVersion} - {pack.modLoader.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              {inviteMessage && (
                <div className="border border-neutral-700 bg-neutral-900 p-2 text-white">
                  {inviteMessage}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-neutral-800 pt-3">
                <button
                  type="button"
                  onClick={() => setInvitingFriend(null)}
                  className="cursor-pointer border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-neutral-300 transition-colors hover:border-neutral-500 hover:bg-neutral-800 hover:text-white"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="cursor-pointer border border-neutral-600 bg-neutral-800 px-3 py-1.5 font-bold text-white transition-colors hover:border-neutral-400 hover:bg-neutral-700"
                >
                  Send Invite
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
