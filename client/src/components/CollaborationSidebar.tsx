import React, { useState } from 'react';
import type { FriendItem, ModpackInvite, UserPresence } from '../types/consts';

/**
 * Props for the CollaborationSidebar component.
 */
interface CollaborationSidebarProps {
  /** Username of the currently logged-in user. */
  currentUser: string;
  /** List of usernames (or IDs) who are contributors to the active modpack. */
  contributors: string[];
  /** Optional list of usernames or friend codes with outstanding invitations. */
  pendingInvites?: string[];
  /** Optional list of full invite objects used to match and accept/decline pending invites. */
  invites?: ModpackInvite[];
  /** List of users currently connected to the real-time collaboration session. */
  activeUsers: UserPresence[];
  /** The current user's friends list, used for quick invitations in the modal. */
  friends: FriendItem[];
  /** Callback triggered when inviting a collaborator by username or friend code. */
  onInviteContributor: (usernameOrCode: string) => void;
  /** Optional callback to accept a pending invitation by its ID. */
  onAcceptInvite?: (inviteId: string) => void;
  /** Optional callback to decline a pending invitation by its ID. */
  onDeclineInvite?: (inviteId: string) => void;
}

// Matches standard UUID v4 strings so raw user IDs can be filtered out from display names
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Sidebar displaying real-time collaboration details for a modpack, including:
 * - Active/joined contributors with live online presence badges
 * - Pending invitations with optional accept/decline controls
 * - An invite modal supporting both friends-list selection and manual friend codes
 */
export const CollaborationSidebar: React.FC<CollaborationSidebarProps> = ({
  currentUser,
  contributors,
  pendingInvites = [],
  invites = [],
  activeUsers,
  friends,
  onInviteContributor,
  onAcceptInvite,
  onDeclineInvite,
}) => {
  // Controls visibility of the "Invite Collaborator" modal
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  // Controlled input state for manual friend code entry
  const [friendCodeInput, setFriendCodeInput] = useState('');
  // Feedback banner shown inside the invite modal after sending an invitation
  const [inviteStatusMessage, setInviteStatusMessage] = useState<string | null>(null);

  // Filter out empty entries and raw UUIDs, then deduplicate (case-insensitively) with currentUser first
  const sanitizedContributors = contributors.filter((c) => c && !UUID_REGEX.test(c));

  const acceptedContributors: string[] = [];
  const seenContributors = new Set<string>();
  for (const name of [currentUser, ...sanitizedContributors]) {
    const trimmed = (name || '').trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seenContributors.has(key)) {
      seenContributors.add(key);
      acceptedContributors.push(trimmed);
    }
  }

  // Normalized lookup set of currently online usernames for presence indicators
  const onlineNames = new Set(
    activeUsers.map((u) => (u.username || '').trim().toLowerCase()).filter(Boolean)
  );
  const currentUserNormalized = (currentUser || '').trim().toLowerCase();

  /**
   * Handles submission of the manual friend code form.
   * Normalizes the code to uppercase, sends the invite, and shows confirmation.
   */
  const handleInviteByCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendCodeInput.trim()) return;
    const target = friendCodeInput.trim().toUpperCase();
    onInviteContributor(target);
    setFriendCodeInput('');
    setInviteStatusMessage(`Invitation sent to ${target}. Waiting for them to accept.`);
  };

  return (
    <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 text-xs shadow-2xl backdrop-blur-xl flex flex-col justify-between space-y-4">
      <div className="space-y-4">
        {/* Accepted Contributors */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between border-b border-[#24304A] pb-2.5">
            <strong className="text-sm font-bold text-[#F8FAFC]">Contributors</strong>
            <span className="text-[#94A3B8]">{acceptedContributors.length} joined</span>
          </div>

          <ul className="space-y-2">
            {acceptedContributors.map((member) => {
              const memberNormalized = member.trim().toLowerCase();
              const isSelf = memberNormalized === currentUserNormalized;
              const isOnline = onlineNames.has(memberNormalized) || isSelf;
              return (
                <li
                  key={member}
                  className="flex items-center justify-between rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2"
                >
                  <span className="font-semibold text-[#F8FAFC]">
                    {member} {isSelf ? '(You)' : ''}
                  </span>
                  {isOnline ? (
                    <span
                      data-testid="online-badge"
                      className="inline-flex items-center gap-1.5 rounded-full border border-green-700/60 bg-green-950/70 px-2.5 py-0.5 text-[11px] font-bold text-green-400"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
                      Online
                    </span>
                  ) : (
                    <span data-testid="collaborator-badge" className="text-[#94A3B8]">
                      Collaborator
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>

        {/* Pending Invitations (Not yet added to the modpack) */}
        {(pendingInvites.length > 0 || invites.length > 0) && (
          <div className="space-y-2.5 border-t border-[#24304A] pt-3.5">
            <div className="flex items-center justify-between">
              <strong className="text-[#F8FAFC]">Pending Invitations</strong>
              <span className="text-[#94A3B8]">{pendingInvites.length} pending</span>
            </div>

            <ul className="space-y-2">
              {pendingInvites.map((invitee) => {
                // Match the invitee name against full invite records to enable accept/decline actions
                const matchingInvite = invites.find(
                  (inv) =>
                    inv.invitedUser.toLowerCase() === invitee.toLowerCase() &&
                    inv.status === 'pending'
                );
                return (
                  <li
                    key={invitee}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2"
                  >
                    <div>
                      <span className="text-[#F8FAFC]">{invitee}</span>
                      <span className="ml-1.5 text-[10px] text-[#94A3B8]">(Invited)</span>
                    </div>

                    {matchingInvite && onAcceptInvite && onDeclineInvite && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAcceptInvite(matchingInvite.id)}
                          className="cursor-pointer rounded-lg bg-[#1E679B] px-2.5 py-1 text-[11px] font-medium text-[#F8FAFC] transition-all hover:bg-[#F99EFF]"
                        >
                          Accept Join
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeclineInvite(matchingInvite.id)}
                          className="cursor-pointer rounded-lg border border-[#24304A] bg-[#161D2F] px-2.5 py-1 text-[11px] text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Primary button to open the collaborator invite modal */}
      <button
        type="button"
        onClick={() => {
          setInviteStatusMessage(null);
          setIsInviteOpen(true);
        }}
        className="w-full cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2.5 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
      >
        Invite
      </button>

      {/* Invite Collaborator Modal */}
      {isInviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#24304A] bg-[#161D2F] p-6 text-xs text-[#F8FAFC] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#24304A] pb-3">
              <strong className="text-base font-bold text-[#F8FAFC]">Invite Collaborator</strong>
              <button
                type="button"
                onClick={() => setIsInviteOpen(false)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                Close
              </button>
            </div>

            {/* Confirmation / status message after sending an invite */}
            {inviteStatusMessage && (
              <div
                className="rounded-xl border p-3 text-xs"
                style={{
                  backgroundColor: 'rgba(0, 169, 233, 0.12)',
                  borderColor: 'rgba(0, 169, 233, 0.35)',
                  color: '#00A9E9',
                }}
              >
                {inviteStatusMessage}
              </div>
            )}

            {/* Invite from Friends List */}
            <div className="space-y-2">
              <label className="block font-semibold text-[#94A3B8]">Invite from Friends List</label>
              {friends.length === 0 ? (
                <p className="text-[#94A3B8]">No friends in list.</p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {friends.map((friend) => {
                    const alreadyJoined = acceptedContributors.some(
                      (c) => c.toLowerCase() === friend.username.toLowerCase()
                    );
                    const alreadyInvited = pendingInvites.some(
                      (p) =>
                        p.toLowerCase() === friend.username.toLowerCase() ||
                        p.toUpperCase() === friend.friendCode.toUpperCase()
                    );
                    return (
                      <div
                        key={friend.id}
                        className="flex items-center justify-between rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-2.5"
                      >
                        <div>
                          <strong className="text-[#F8FAFC]">{friend.username}</strong>{' '}
                          <span className="text-[#94A3B8]">({friend.friendCode})</span>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyJoined || alreadyInvited}
                          onClick={() => {
                            onInviteContributor(friend.friendCode || friend.username);
                            setInviteStatusMessage(
                              `Invitation sent to ${friend.username}. They will be added once they accept.`
                            );
                          }}
                          className="cursor-pointer rounded-xl bg-[#1E679B] px-3 py-1.5 font-medium text-[#F8FAFC] transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {alreadyJoined
                            ? 'Joined'
                            : alreadyInvited
                              ? 'Invite Sent'
                              : 'Send Invite'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Invite via Friend Code */}
            <form
              onSubmit={handleInviteByCode}
              className="space-y-2 border-t border-[#24304A] pt-4"
            >
              <label className="block font-semibold text-[#94A3B8]">Invite via Friend Code</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={friendCodeInput}
                  onChange={(e) => setFriendCodeInput(e.target.value)}
                  placeholder="Enter Friend Code (e.g. MCMC-4821)..."
                  className="flex-1 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2 font-mono text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
                />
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
