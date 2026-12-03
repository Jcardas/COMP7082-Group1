import React, { useState } from 'react';
import type { FriendItem, FriendRequest, Modpack, ModpackInvite } from '../types/consts';

/**
 * Props for the FriendsView component.
 */
interface FriendsViewProps {
  /** List of the current user's accepted friends. */
  friends: FriendItem[];
  /** Optional list of incoming friend requests awaiting the user's response. */
  incomingFriendRequests?: FriendRequest[];
  /** Optional list of outgoing friend requests sent by the user that are still pending. */
  outgoingFriendRequests?: FriendRequest[];
  /** List of the user's modpacks available for inviting friends to collaborate on. */
  modpacks: Modpack[];
  /** Optional list of incoming modpack collaboration invitations. */
  invites?: ModpackInvite[];
  /** Async callback to send a new friend request using a target user's friend code. */
  onSendFriendRequest: (friendCode: string) => Promise<FriendRequest>;
  /** Async callback to accept an incoming friend request by its ID. */
  onAcceptFriendRequest: (requestId: string) => Promise<FriendItem>;
  /** Async callback to decline an incoming friend request by its ID. */
  onDeclineFriendRequest: (requestId: string) => Promise<void>;
  /** Async callback to remove an existing friend by their ID. */
  onRemoveFriend: (id: string) => Promise<void>;
  /** Async callback to invite a friend to collaborate on a specific modpack. */
  onInviteFriendToModpack: (modpackId: string, friendCodeOrUsername: string) => Promise<void>;
  /** Optional async callback to accept an incoming modpack invitation by its ID. */
  onAcceptInvite?: (inviteId: string) => Promise<void>;
  /** Optional async callback to decline an incoming modpack invitation by its ID. */
  onDeclineInvite?: (inviteId: string) => Promise<void>;
}

/**
 * Main social management view for handling friends and collaboration invites, including:
 * - Incoming and outgoing friend requests
 * - Incoming modpack collaboration invitations
 * - Friends list with profile viewing, modpack inviting, and removal actions
 * - Modals for adding friends, viewing profiles, and inviting friends to modpacks
 */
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
  // State for the "Add Friend" modal and request feedback banners
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [friendCode, setFriendCode] = useState('');
  const [requestStatus, setRequestStatus] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  // State for viewing a friend's profile modal
  const [viewingFriend, setViewingFriend] = useState<FriendItem | null>(null);

  // State for the "Invite Friend to Modpack" modal
  const [invitingFriend, setInvitingFriend] = useState<FriendItem | null>(null);
  const [selectedModpackId, setSelectedModpackId] = useState<string>(modpacks[0]?.id || '');
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);

  /**
   * Submits a friend request using the entered friend code.
   * Normalizes the code to uppercase, closes the modal on success, and displays status or error feedback.
   */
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

  /**
   * Sends a modpack collaboration invitation to the currently selected friend
   * for the chosen modpack, then displays a confirmation message inside the modal.
   */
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
    <div className="space-y-5">
      <div className="flex items-center justify-between border-b border-[#24304A] pb-3">
        <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">
          Friends &amp; Invitations
        </h1>
        <button
          type="button"
          onClick={() => {
            setRequestError(null);
            setFriendCode('');
            setIsAddModalOpen(true);
          }}
          className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 text-xs font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
        >
          + Add Friend
        </button>
      </div>

      {/* Confirmation Banner after Sending a Friend Request */}
      {requestStatus && (
        <div
          className="rounded-xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'rgba(0, 169, 233, 0.12)',
            borderColor: 'rgba(0, 169, 233, 0.35)',
            color: '#00A9E9',
          }}
        >
          {requestStatus}
        </div>
      )}

      {/* Incoming Friend Requests */}
      {incomingFriendRequests.length > 0 && (
        <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-4 text-xs shadow-xl space-y-2.5">
          <strong className="text-sm text-[#F8FAFC] block">Incoming Friend Requests</strong>
          <div className="space-y-2">
            {incomingFriendRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3"
              >
                <div className="flex items-center gap-2.5">
                  <img
                    src={req.fromAvatarUrl || '/MCMC.png'}
                    alt={req.fromUsername}
                    className="h-8 w-8 rounded-lg border border-[#24304A] bg-[#161D2F] object-contain"
                  />
                  <div>
                    <span className="font-bold text-[#F8FAFC]">{req.fromUsername}</span>{' '}
                    <span className="text-[#94A3B8]">({req.fromFriendCode})</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onAcceptFriendRequest(req.id)}
                    className="cursor-pointer rounded-xl bg-[#1E679B] px-3 py-1.5 font-medium text-[#F8FAFC] transition-all hover:bg-[#F99EFF]"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeclineFriendRequest(req.id)}
                    className="cursor-pointer rounded-xl border border-[#24304A] bg-[#161D2F] px-3 py-1.5 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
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
        <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-4 text-xs shadow-xl space-y-2.5">
          <strong className="text-sm text-[#F8FAFC] block">Sent Friend Requests (Pending)</strong>
          <div className="space-y-2">
            {outgoingFriendRequests.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2"
              >
                <span className="text-[#F8FAFC]">
                  {req.toUsername} <span className="text-[#94A3B8]">({req.toFriendCode})</span>
                </span>
                <span className="text-[#94A3B8]">Pending Acceptance</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Modpack Invitations Section */}
      {invites.length > 0 && (
        <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-4 text-xs shadow-xl space-y-2.5">
          <strong className="text-sm text-[#F8FAFC] block">Modpack Invitations</strong>
          <div className="space-y-2">
            {invites.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3"
              >
                <div>
                  <span className="font-bold text-[#F8FAFC]">{inv.modpackTitle}</span>{' '}
                  <span className="text-[#94A3B8]">— Invited by {inv.invitedBy}</span>
                </div>
                <div className="flex items-center gap-2">
                  {onAcceptInvite && (
                    <button
                      type="button"
                      onClick={() => void onAcceptInvite(inv.id)}
                      className="cursor-pointer rounded-xl bg-[#1E679B] px-3 py-1.5 font-medium text-[#F8FAFC] transition-all hover:bg-[#F99EFF]"
                    >
                      Accept Invite
                    </button>
                  )}
                  {onDeclineInvite && (
                    <button
                      type="button"
                      onClick={() => void onDeclineInvite(inv.id)}
                      className="cursor-pointer rounded-xl border border-[#24304A] bg-[#161D2F] px-3 py-1.5 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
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

      {/* Accepted Friends List (or Empty State) */}
      {friends.length === 0 ? (
        <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-8 text-center text-xs text-[#94A3B8] shadow-xl">
          No friends added yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {friends.map((friend) => (
            <div
              key={friend.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#24304A] bg-[#161D2F] p-4 text-xs shadow-xl transition-all hover:border-[#F99EFF]/60"
            >
              <div className="flex items-center gap-3.5">
                <img
                  src={friend.avatarUrl || '/MCMC.png'}
                  alt={friend.username}
                  className="h-10 w-10 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 object-contain"
                />
                <div>
                  <strong className="text-sm text-[#F8FAFC]">{friend.username}</strong>
                  <p className="text-[#94A3B8]">Friend Code: {friend.friendCode}</p>
                </div>
              </div>

              {/* Friend Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewingFriend(friend)}
                  className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 font-medium text-[#F8FAFC] transition-all hover:border-[#F99EFF]"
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
                  className="cursor-pointer rounded-xl bg-[#1E679B] px-3 py-1.5 font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Invite to Modpack
                </button>
                <button
                  type="button"
                  onClick={() => void onRemoveFriend(friend.id)}
                  className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 font-medium text-red-300 transition-all hover:border-red-400/50 hover:bg-red-900/30"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#24304A] bg-[#161D2F] p-6 text-xs text-[#F8FAFC] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#24304A] pb-3">
              <strong className="text-base font-bold text-[#F8FAFC]">Send Friend Request</strong>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block font-medium text-[#94A3B8]">Friend Code</label>
                <input
                  type="text"
                  required
                  value={friendCode}
                  onChange={(e) => setFriendCode(e.target.value)}
                  placeholder="e.g. MCMC-4821"
                  className="w-full rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2.5 font-mono text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
                />
                <p className="text-[11px] text-[#94A3B8]">
                  Sends a friend request. Their username will appear once they accept.
                </p>
              </div>

              {requestError && (
                <div className="rounded-xl border border-red-500/30 bg-red-900/40 p-3 text-red-300">
                  {requestError}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#24304A] pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-4 py-2 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#24304A] bg-[#161D2F] p-6 text-xs text-[#F8FAFC] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#24304A] pb-3">
              <strong className="text-base font-bold text-[#F8FAFC]">Friend Profile</strong>
              <button
                type="button"
                onClick={() => setViewingFriend(null)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                Close
              </button>
            </div>

            <div className="flex items-center gap-3.5">
              <img
                src={viewingFriend.avatarUrl || '/MCMC.png'}
                alt={viewingFriend.username}
                className="h-14 w-14 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 object-contain"
              />
              <div>
                <p className="text-sm font-bold text-[#F8FAFC]">{viewingFriend.username}</p>
                <p className="text-[#94A3B8]">Friend Code: {viewingFriend.friendCode}</p>
              </div>
            </div>

            <p className="rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3 text-slate-300">
              {viewingFriend.bio || 'No bio provided.'}
            </p>
          </div>
        </div>
      )}

      {/* Invite Friend to Modpack Modal */}
      {invitingFriend && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#24304A] bg-[#161D2F] p-6 text-xs text-[#F8FAFC] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#24304A] pb-3">
              <strong className="text-base font-bold text-[#F8FAFC]">
                Invite {invitingFriend.username} to Modpack
              </strong>
              <button
                type="button"
                onClick={() => setInvitingFriend(null)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block font-medium text-[#94A3B8]">Select Modpack</label>
                <select
                  value={selectedModpackId}
                  onChange={(e) => setSelectedModpackId(e.target.value)}
                  className="w-full cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2.5 text-[#F8FAFC] outline-none transition-all hover:border-[#F99EFF] focus:border-[#F99EFF]"
                >
                  {modpacks.map((pack) => (
                    <option key={pack.id} value={pack.id} className="bg-[#161D2F]">
                      {pack.title} (MC {pack.minecraftVersion} - {pack.modLoader.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              {inviteMessage && (
                <div
                  className="rounded-xl border p-3 text-xs"
                  style={{
                    backgroundColor: 'rgba(0, 169, 233, 0.12)',
                    borderColor: 'rgba(0, 169, 233, 0.35)',
                    color: '#00A9E9',
                  }}
                >
                  {inviteMessage}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#24304A] pt-4">
                <button
                  type="button"
                  onClick={() => setInvitingFriend(null)}
                  className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-4 py-2 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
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
