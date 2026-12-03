import React, { useState } from 'react';
import { uploadImageFile } from '../services/api';
import { COMMON_MC_VERSIONS, type FriendItem, type Modpack, type ModpackInvite } from '../types/consts';

/**
 * Props for the ModpackProjectsView component.
 */
interface ModpackProjectsViewProps {
  /** List of all modpack projects accessible to the current user. */
  modpacks: Modpack[];
  /** Current user's friends list, used for quick collaborator invitations in modals. */
  friends: FriendItem[];
  /** Optional list of pending incoming modpack invitations. */
  invites?: ModpackInvite[];
  /** Optional ID of the currently active modpack to display a quick "Return to Editing" button. */
  activeModpackId?: string;
  /** Callback invoked when the user selects a modpack to open in the workspace. */
  onSelectModpack: (pack: Modpack) => void;
  /** Async callback to create a new modpack project and return the created record. */
  onCreateModpack: (payload: {
    title: string;
    description?: string;
    imageUrl?: string;
    contributors?: string[];
    minecraftVersion: string;
    modLoader: Modpack['modLoader'];
  }) => Promise<Modpack>;
  /** Async callback to update an existing modpack's metadata and pending invites. */
  onEditModpack: (
    id: string,
    payload: {
      title?: string;
      imageUrl?: string;
      contributors?: string[];
      pendingInvites?: string[];
    }
  ) => Promise<Modpack>;
  /** Async callback to delete a modpack project by its ID. */
  onDeleteModpack: (id: string) => Promise<void>;
  /** Optional async callback to send an invitation to a newly added collaborator during editing. */
  onInviteContributor?: (modpackId: string, usernameOrCode: string) => Promise<void>;
  /** Optional async callback to accept a pending modpack invitation by its ID. */
  onAcceptInvite?: (inviteId: string) => Promise<void>;
  /** Optional async callback to decline a pending modpack invitation by its ID. */
  onDeclineInvite?: (inviteId: string) => Promise<void>;
}

// Matches standard UUID strings so raw user IDs are excluded from displayed collaborator counts
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Dashboard view displaying all of the user's Minecraft modpack projects, including:
 * - A banner for accepting or declining incoming modpack invitations
 * - A responsive grid of modpack cards with hover edit/delete actions
 * - Modals for creating and editing modpacks (with image upload and collaborator inviting)
 */
export const ModpackProjectsView: React.FC<ModpackProjectsViewProps> = ({
  modpacks,
  friends,
  invites = [],
  activeModpackId,
  onSelectModpack,
  onCreateModpack,
  onEditModpack,
  onDeleteModpack,
  onInviteContributor,
  onAcceptInvite,
  onDeclineInvite,
}) => {
  // Modal visibility and invitation response state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingPack, setEditingPack] = useState<Modpack | null>(null);
  const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  // Shared Create/Edit form state
  const [title, setTitle] = useState('');
  const [mcVersion, setMcVersion] = useState<string>('1.21.1');
  const [modLoader, setModLoader] = useState<Modpack['modLoader']>('forge');
  const [imageUrl, setImageUrl] = useState('/MCMC.png');
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Queued friend codes or usernames to invite when creating or saving a modpack
  const [selectedInviteCodes, setSelectedInviteCodes] = useState<string[]>([]);
  const [inviteCodeInput, setInviteCodeInput] = useState('');

  /**
   * Handles accepting or declining a pending modpack invitation,
   * tracking per-invite loading state and surfacing any errors.
   */
  const handleRespondInvite = async (inviteId: string, action: 'accept' | 'decline') => {
    const handler = action === 'accept' ? onAcceptInvite : onDeclineInvite;
    if (!handler) return;
    setInviteError(null);
    setRespondingInviteId(inviteId);
    try {
      await handler(inviteId);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : `Failed to ${action} modpack invitation`);
    } finally {
      setRespondingInviteId(null);
    }
  };

  /**
   * Resets form fields to defaults and opens the "Create New Modpack" modal.
   */
  const openCreateModal = () => {
    setTitle('');
    setMcVersion('1.21.1');
    setModLoader('forge');
    setImageUrl('/MCMC.png');
    setUploadError(null);
    setSelectedInviteCodes([]);
    setInviteCodeInput('');
    setIsCreateOpen(true);
  };

  /**
   * Populates form fields from the selected modpack and opens the "Edit Modpack" modal.
   * Stops event propagation so clicking Edit does not also open the modpack workspace.
   */
  const openEditModal = (pack: Modpack, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingPack(pack);
    setTitle(pack.title);
    setImageUrl(pack.imageUrl || '/MCMC.png');
    setUploadError(null);
    setSelectedInviteCodes(pack.pendingInvites || []);
    setInviteCodeInput('');
  };

  /**
   * Triggers deletion of a modpack while preventing the parent card's click handler from firing.
   */
  const handleDeleteClick = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    void onDeleteModpack(id);
  };

  /**
   * Uploads a newly selected modpack thumbnail image to the server and updates the preview URL.
   */
  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsUploadingImage(true);
    try {
      const uploadedUrl = await uploadImageFile(file);
      setImageUrl(uploadedUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload image');
    } finally {
      setIsUploadingImage(false);
    }
  };

  /**
   * Toggles a friend's normalized friend code in the queued collaborator invitations list.
   */
  const toggleFriendInvite = (friendCode: string) => {
    const normalized = friendCode.trim().toUpperCase();
    setSelectedInviteCodes((prev) =>
      prev.includes(normalized) ? prev.filter((c) => c !== normalized) : [...prev, normalized]
    );
  };

  /**
   * Appends a manually entered friend code to the queued invitations list if not already present.
   */
  const handleAddInviteCode = () => {
    const trimmed = inviteCodeInput.trim().toUpperCase();
    if (!trimmed) return;
    if (!selectedInviteCodes.includes(trimmed)) {
      setSelectedInviteCodes((prev) => [...prev, trimmed]);
    }
    setInviteCodeInput('');
  };

  /**
   * Formats a queued invite code as "Username (CODE)" if it matches someone in the friends list.
   */
  const formatInviteDisplay = (codeOrLabel: string): string => {
    const matchedFriend = friends.find(
      (f) => f.friendCode.toUpperCase() === codeOrLabel.toUpperCase()
    );
    return matchedFriend ? `${matchedFriend.username} (${matchedFriend.friendCode})` : codeOrLabel;
  };

  /**
   * Submits the Create Modpack form, closes the modal, and immediately opens the new modpack.
   */
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || isUploadingImage) return;
    const created = await onCreateModpack({
      title: title.trim(),
      imageUrl: imageUrl || '/MCMC.png',
      contributors: selectedInviteCodes,
      minecraftVersion: mcVersion,
      modLoader,
    });
    setIsCreateOpen(false);
    onSelectModpack(created);
  };

  /**
   * Submits the Edit Modpack form and dispatches invitations for any newly added invitees.
   */
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPack || !title.trim() || isUploadingImage) return;
    await onEditModpack(editingPack.id, {
      title: title.trim(),
      imageUrl: imageUrl || '/MCMC.png',
      pendingInvites: selectedInviteCodes,
    });
    // Send live invite requests only for newly queued collaborators not already pending
    if (onInviteContributor) {
      const existingPending = editingPack.pendingInvites || [];
      for (const invitee of selectedInviteCodes) {
        if (!existingPending.includes(invitee)) {
          await onInviteContributor(editingPack.id, invitee);
        }
      }
    }
    setEditingPack(null);
  };

  // Resolve the currently active modpack (if any) for the "Return to Editing" shortcut
  const activePack = modpacks.find((p) => p.id === activeModpackId);

  /**
   * Renders the shared collaborator invitation UI (friends picker, manual friend code input,
   * and queued invite tags) used inside both the Create and Edit modals.
   */
  const renderCollaboratorInviteSection = (isEdit = false) => (
    <div className="space-y-2.5 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3.5">
      <div className="flex items-center justify-between">
        <label className="font-semibold text-[#F8FAFC]">Invite Collaborators</label>
        <span className="text-[11px] text-[#94A3B8]">Accepts invite before joining</span>
      </div>

      {/* Clean Friends List */}
      <div className="space-y-1.5">
        <span className="block text-[11px] text-[#94A3B8]">From Your Friends</span>
        {friends.length === 0 ? (
          <p className="rounded-xl border border-[#24304A] bg-[#161D2F]/60 px-3 py-2 text-[#94A3B8]">
            No friends added yet. Use a friend code below to invite someone.
          </p>
        ) : (
          <div className="max-h-32 overflow-y-auto rounded-xl border border-[#24304A] bg-[#161D2F]/60 divide-y divide-[#24304A]">
            {friends.map((f) => {
              const isSelected = selectedInviteCodes.some(
                (c) =>
                  c.toUpperCase() === f.friendCode.toUpperCase() ||
                  c.toLowerCase() === f.username.toLowerCase()
              );
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-[#F8FAFC] truncate">{f.username}</span>
                    <span className="font-mono text-[10px] text-[#94A3B8]">
                      {f.friendCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFriendInvite(f.friendCode)}
                    className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-all ${
                      isSelected
                        ? 'border-[#1E679B] bg-[#1E679B] text-[#F8FAFC] hover:border-[#F99EFF] hover:bg-[#F99EFF]'
                        : 'border-[#24304A] bg-[#0B0F19]/70 text-[#94A3B8] hover:border-[#F99EFF] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {isSelected ? 'Invited ✓' : '+ Invite'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Invite by Friend Code */}
      <div className="space-y-1.5 pt-1">
        <span className="block text-[11px] text-[#94A3B8]">Invite by Friend Code</span>
        <div className="flex gap-2">
          <input
            type="text"
            value={inviteCodeInput}
            onChange={(e) => setInviteCodeInput(e.target.value)}
            placeholder="Enter friend code (e.g. MCMC-4821)..."
            className="flex-1 rounded-xl border border-[#24304A] bg-[#161D2F] px-3 py-2 font-mono text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
          />
          <button
            type="button"
            onClick={handleAddInviteCode}
            className="cursor-pointer rounded-xl border border-[#24304A] bg-[#161D2F] px-3.5 py-2 font-medium text-[#F8FAFC] transition-all hover:border-[#F99EFF]"
          >
            {isEdit ? 'Add Invite' : 'Invite'}
          </button>
        </div>
      </div>

      {/* Removable Chips for Queued Invitations */}
      {selectedInviteCodes.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {selectedInviteCodes.map((code) => (
            <span
              key={code}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24304A] bg-[#161D2F] px-2.5 py-1 text-[11px] text-[#F8FAFC]"
            >
              <span>{formatInviteDisplay(code)}</span>
              <button
                type="button"
                onClick={() =>
                  setSelectedInviteCodes((prev) => prev.filter((item) => item !== code))
                }
                className="cursor-pointer text-[#94A3B8] transition-colors hover:text-[#F99EFF]"
                aria-label={`Remove ${code}`}
              >
                &times;
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#24304A] pb-3">
        <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">Modpacks</h1>
        {activePack && (
          <button
            type="button"
            onClick={() => onSelectModpack(activePack)}
            className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 text-xs font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
          >
            Return to Editing: {activePack.title} &rarr;
          </button>
        )}
      </div>

      {/* Pending Modpack Invitations Banner */}
      {invites.length > 0 && (
        <div
          data-testid="pending-modpack-invites"
          className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-4 text-xs shadow-xl space-y-2.5"
        >
          <strong className="text-sm text-[#F8FAFC] block">Pending Modpack Invitations</strong>
          {inviteError && (
            <div className="rounded-xl border border-red-500/30 bg-red-900/40 px-3 py-2 text-red-300">
              {inviteError}
            </div>
          )}
          <div className="space-y-2">
            {invites.map((inv) => {
              const isBusy = respondingInviteId === inv.id;
              return (
                <div
                  key={inv.id}
                  data-testid={`modpack-invite-${inv.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3"
                >
                  <div>
                    <span className="font-semibold text-[#F8FAFC]">{inv.modpackTitle}</span>{' '}
                    <span className="text-[#94A3B8]">
                      — Invited by {inv.invitedBy}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {onAcceptInvite && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRespondInvite(inv.id, 'accept')}
                        className="cursor-pointer rounded-xl bg-[#1E679B] px-3 py-1.5 font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isBusy ? 'Accepting...' : 'Accept & Join'}
                      </button>
                    )}
                    {onDeclineInvite && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRespondInvite(inv.id, 'decline')}
                        className="cursor-pointer rounded-xl border border-[#24304A] bg-[#161D2F] px-3 py-1.5 font-medium text-[#94A3B8] transition-all enabled:hover:border-[#F99EFF] enabled:hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Decline
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Grid of active modpack projects + Create New Modpack button as the last entry */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {modpacks.map((pack) => {
          const cleanCollaborators = (pack.contributors || []).filter((c) => !UUID_REGEX.test(c));
          return (
            <div
              key={pack.id}
              onClick={() => onSelectModpack(pack)}
              className="group relative flex cursor-pointer flex-col justify-between rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 shadow-xl transition-all hover:border-[#F99EFF]"
            >
              {/* Hover Edit and Delete buttons */}
              <div className="invisible absolute right-3 top-3 flex gap-1.5 group-hover:visible">
                <button
                  type="button"
                  onClick={(e) => openEditModal(pack, e)}
                  className="cursor-pointer rounded-lg border border-[#24304A] bg-[#0B0F19]/80 px-2.5 py-1 text-xs font-medium text-[#F8FAFC] transition-all hover:border-[#F99EFF]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDeleteClick(pack.id, e)}
                  className="cursor-pointer rounded-lg border border-[#24304A] bg-[#0B0F19]/80 px-2.5 py-1 text-xs font-medium text-red-300 transition-all hover:border-red-400/60 hover:bg-red-900/40"
                >
                  Delete
                </button>
              </div>

              <div className="flex items-center gap-3.5">
                <img
                  src={pack.imageUrl || '/MCMC.png'}
                  alt={pack.title}
                  className="h-12 w-12 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 object-contain p-0.5"
                />
                <div className="min-w-0">
                  <h2 className="truncate font-bold text-[#F8FAFC]">{pack.title}</h2>
                  <p className="text-xs text-[#94A3B8]">
                    MC {pack.minecraftVersion} | {pack.modLoader.toUpperCase()}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#24304A] pt-3 text-xs text-[#94A3B8]">
                <span>{pack.mods.length} Mods</span>
                <span>
                  {cleanCollaborators.length} Collaborator{cleanCollaborators.length === 1 ? '' : 's'}
                  {pack.pendingInvites && pack.pendingInvites.length > 0
                    ? ` (${pack.pendingInvites.length} invited)`
                    : ''}
                </span>
              </div>
            </div>
          );
        })}

        {/* Create New Modpack Button as the last entry in the grid */}
        <button
          type="button"
          onClick={openCreateModal}
          className="flex min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#24304A] bg-[#161D2F]/60 p-5 text-sm font-semibold text-[#94A3B8] shadow-xl transition-all hover:border-[#F99EFF] hover:bg-[#161D2F] hover:text-[#F8FAFC]"
        >
          + Create New Modpack
        </button>
      </div>

      {/* Create Modpack Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#24304A] bg-[#161D2F] p-6 text-xs text-[#F8FAFC] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#24304A] pb-3">
              <strong className="text-base font-bold text-[#F8FAFC]">Create New Modpack</strong>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label className="block font-medium text-[#94A3B8]">Modpack Name</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter modpack name..."
                  className="w-full rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2.5 text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block font-medium text-[#94A3B8]">Minecraft Version</label>
                  <select
                    value={mcVersion}
                    onChange={(e) => setMcVersion(e.target.value)}
                    className="w-full cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2.5 text-[#F8FAFC] outline-none transition-all hover:border-[#F99EFF] focus:border-[#F99EFF]"
                  >
                    {COMMON_MC_VERSIONS.map((v) => (
                      <option key={v} value={v} className="bg-[#161D2F]">
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block font-medium text-[#94A3B8]">Modloader</label>
                  <select
                    value={modLoader}
                    onChange={(e) => setModLoader(e.target.value as Modpack['modLoader'])}
                    className="w-full cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2.5 text-[#F8FAFC] outline-none transition-all hover:border-[#F99EFF] focus:border-[#F99EFF]"
                  >
                    <option value="forge" className="bg-[#161D2F]">Forge</option>
                    <option value="fabric" className="bg-[#161D2F]">Fabric</option>
                    <option value="neoforge" className="bg-[#161D2F]">NeoForge</option>
                    <option value="quilt" className="bg-[#161D2F]">Quilt</option>
                  </select>
                </div>
              </div>

              {/* Modpack Image File Upload */}
              <div className="space-y-1.5">
                <label className="block font-medium text-[#94A3B8]">Modpack Picture</label>
                <div className="flex items-center gap-3 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3">
                  <img
                    src={imageUrl || '/MCMC.png'}
                    alt="Modpack preview"
                    className="h-12 w-12 shrink-0 rounded-xl border border-[#24304A] bg-[#161D2F] object-contain"
                  />
                  <div className="flex-1 space-y-1">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleImageFileChange(e)}
                      className="block w-full cursor-pointer text-[11px] text-[#94A3B8] file:mr-2.5 file:cursor-pointer file:rounded-lg file:border file:border-[#24304A] file:bg-[#161D2F] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#F8FAFC] file:transition-all hover:file:border-[#F99EFF]"
                    />
                    {isUploadingImage && (
                      <p className="text-[11px] text-[#00A9E9]">Uploading image...</p>
                    )}
                    {uploadError && <p className="text-[11px] text-red-400">{uploadError}</p>}
                  </div>
                </div>
              </div>

              {renderCollaboratorInviteSection(false)}

              <div className="flex justify-end gap-2 border-t border-[#24304A] pt-4">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-4 py-2 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingImage}
                  className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Create Modpack
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modpack Modal */}
      {editingPack && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#24304A] bg-[#161D2F] p-6 text-xs text-[#F8FAFC] shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#24304A] pb-3">
              <strong className="text-base font-bold text-[#F8FAFC]">Edit Modpack</strong>
              <button
                type="button"
                onClick={() => setEditingPack(null)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <label className="block font-medium text-[#94A3B8]">Modpack Name</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2.5 text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
                />
              </div>

              {/* Modpack Image File Upload */}
              <div className="space-y-1.5">
                <label className="block font-medium text-[#94A3B8]">Modpack Picture</label>
                <div className="flex items-center gap-3 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3">
                  <img
                    src={imageUrl || '/MCMC.png'}
                    alt="Modpack preview"
                    className="h-12 w-12 shrink-0 rounded-xl border border-[#24304A] bg-[#161D2F] object-contain"
                  />
                  <div className="flex-1 space-y-1">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => void handleImageFileChange(e)}
                      className="block w-full cursor-pointer text-[11px] text-[#94A3B8] file:mr-2.5 file:cursor-pointer file:rounded-lg file:border file:border-[#24304A] file:bg-[#161D2F] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#F8FAFC] file:transition-all hover:file:border-[#F99EFF]"
                    />
                    {isUploadingImage && (
                      <p className="text-[11px] text-[#00A9E9]">Uploading image...</p>
                    )}
                    {uploadError && <p className="text-[11px] text-red-400">{uploadError}</p>}
                  </div>
                </div>
              </div>

              {renderCollaboratorInviteSection(true)}

              <div className="flex justify-end gap-2 border-t border-[#24304A] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingPack(null)}
                  className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-4 py-2 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingImage}
                  className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
