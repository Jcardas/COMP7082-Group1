import React, { useState } from 'react';
import { uploadImageFile } from '../services/api';

/**
 * Props for the ProfileView component.
 */
interface ProfileViewProps {
  /** Current user's display name. */
  username: string;
  /** Current user's registered email address. */
  email: string;
  /** URL of the current user's profile picture. */
  avatarUrl: string;
  /** Unique friend code other users can use to add or invite this user. */
  friendCode: string;
  /** Async callback to persist changes to username and/or avatar URL. */
  onUpdateProfile: (updates: { username?: string; avatarUrl?: string }) => Promise<void>;
  /** Async callback to submit an email address change. */
  onUpdateEmail: (newEmail: string) => Promise<void>;
  /** Async callback to update the user's account password. */
  onUpdatePassword: (newPassword: string) => Promise<void>;
  /** Async callback to permanently delete the user's account. */
  onDeleteAccount: () => Promise<void>;
}

/**
 * Account settings view allowing the user to:
 * - View and share their unique friend code
 * - Update their username and upload a new profile picture
 * - Change their email address or password
 * - Permanently delete their account with a two-step confirmation check
 */
export const ProfileView: React.FC<ProfileViewProps> = ({
  username,
  email,
  avatarUrl,
  friendCode,
  onUpdateProfile,
  onUpdateEmail,
  onUpdatePassword,
  onDeleteAccount,
}) => {
  // Draft overrides (null means "fall back to the latest prop value")
  const [editedName, setEditedName] = useState<string | null>(null);
  const [editedAvatar, setEditedAvatar] = useState<string | null>(null);
  const [editedEmail, setEditedEmail] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');

  // Status feedback and async operation flags
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Derived input values combining local edits with upstream props
  const nameInput = editedName ?? username;
  const avatarInput = editedAvatar ?? avatarUrl;
  const emailInput = editedEmail ?? email;

  /**
   * Uploads a selected image file as the new avatar and immediately persists it
   * to the user's profile.
   */
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setIsUploadingAvatar(true);
    try {
      const uploadedUrl = await uploadImageFile(file);
      setEditedAvatar(uploadedUrl);
      await onUpdateProfile({ username: nameInput, avatarUrl: uploadedUrl });
      setStatusMessage('Profile picture uploaded and saved.');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload profile picture.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  /**
   * Saves changes to the user's username and profile picture, then clears local draft state.
   */
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await onUpdateProfile({ username: nameInput, avatarUrl: avatarInput });
    setEditedName(null);
    setEditedAvatar(null);
    setStatusMessage('Profile username and picture updated.');
  };

  /**
   * Submits an email address update request and reports the outcome in the status banner.
   */
  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) return;
    try {
      await onUpdateEmail(emailInput.trim());
      setEditedEmail(null);
      setStatusMessage('Email change submitted.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to update email.');
    }
  };

  /**
   * Submits a password update request and clears the password input on success.
   */
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    try {
      await onUpdatePassword(passwordInput.trim());
      setPasswordInput('');
      setStatusMessage('Password updated.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  /**
   * Executes permanent account deletion after the user confirms the destructive action.
   */
  const handleConfirmedDelete = async () => {
    setIsDeleting(true);
    try {
      await onDeleteAccount();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5 text-xs">
      <div className="border-b border-[#24304A] pb-3">
        <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">Profile Settings</h1>
      </div>

      {/* Global Status / Feedback Banner */}
      {statusMessage && (
        <div
          className="rounded-xl border p-3.5 text-xs"
          style={{
            backgroundColor: 'rgba(0, 169, 233, 0.12)',
            borderColor: 'rgba(0, 169, 233, 0.35)',
            color: '#00A9E9',
          }}
        >
          {statusMessage}
        </div>
      )}

      {/* Friend Code Display */}
      <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 shadow-xl space-y-2">
        <strong className="text-sm text-[#F8FAFC] block">Your Friend Code</strong>
        <p className="text-[#94A3B8]">
          Share this code with friends so they can send you a friend request or invite you to modpacks:
        </p>
        <div className="mt-2 inline-block rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-4 py-2 font-mono text-sm font-bold text-[#F99EFF]">
          {friendCode}
        </div>
      </div>

      {/* Username & Profile Picture Upload */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 shadow-xl space-y-4"
      >
        <strong className="text-sm text-[#F8FAFC] block">Username &amp; Profile Picture</strong>

        <div className="flex items-center gap-4">
          <img
            src={avatarInput || '/MCMC.png'}
            alt={nameInput}
            className="h-14 w-14 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 object-contain shrink-0"
          />
          <div className="flex-1 space-y-3">
            <div className="space-y-1.5">
              <label className="block font-medium text-[#94A3B8]">Username</label>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setEditedName(e.target.value)}
                className="w-full rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2.5 text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium text-[#94A3B8]">Upload Profile Picture</label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={(e) => void handleAvatarUpload(e)}
                className="block w-full cursor-pointer text-[11px] text-[#94A3B8] file:mr-2.5 file:cursor-pointer file:rounded-lg file:border file:border-[#24304A] file:bg-[#0B0F19]/60 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#F8FAFC] file:transition-all hover:file:border-[#F99EFF]"
              />
              {isUploadingAvatar && (
                <p className="mt-1 text-[11px] text-[#00A9E9]">Uploading profile picture...</p>
              )}
              {uploadError && <p className="mt-1 text-[11px] text-red-400">{uploadError}</p>}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isUploadingAvatar}
          className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save Profile
        </button>
      </form>

      {/* Change Email Form */}
      <form
        onSubmit={handleSaveEmail}
        className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 shadow-xl space-y-4"
      >
        <strong className="text-sm text-[#F8FAFC] block">Change Email</strong>
        <div className="space-y-1.5">
          <label className="block font-medium text-[#94A3B8]">New Email Address</label>
          <input
            type="email"
            value={emailInput}
            onChange={(e) => setEditedEmail(e.target.value)}
            className="w-full rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2.5 text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
          />
        </div>
        <button
          type="submit"
          className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
        >
          Update Email
        </button>
      </form>

      {/* Change Password Form */}
      <form
        onSubmit={handleSavePassword}
        className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 shadow-xl space-y-4"
      >
        <strong className="text-sm text-[#F8FAFC] block">Change Password</strong>
        <div className="space-y-1.5">
          <label className="block font-medium text-[#94A3B8]">New Password</label>
          <input
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Enter new password..."
            className="w-full rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2.5 text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
          />
        </div>
        <button
          type="submit"
          className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
        >
          Update Password
        </button>
      </form>

      {/* Delete Account with Are You Sure Check */}
      <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 shadow-xl space-y-3">
        <strong className="text-sm text-[#F8FAFC] block">Delete Account</strong>
        <p className="text-[#94A3B8]">Permanently delete your account and sign out.</p>

        {!confirmingDelete ? (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="cursor-pointer rounded-xl border border-red-500/30 bg-red-900/40 px-4 py-2 font-medium text-red-300 transition-all hover:border-red-400/60 hover:bg-red-900/60 hover:text-white"
          >
            Delete Account
          </button>
        ) : (
          <div className="rounded-xl border border-red-500/30 bg-red-900/40 p-4 space-y-3">
            <p className="font-semibold text-red-200">
              Are you sure you want to permanently delete your account? This action cannot be undone.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmedDelete()}
                className="cursor-pointer rounded-xl border border-red-500/50 bg-red-700 px-4 py-2 font-medium text-white transition-all enabled:hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Yes, Delete Account'}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmingDelete(false)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-4 py-2 font-medium text-[#94A3B8] transition-all enabled:hover:border-[#F99EFF] enabled:hover:text-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
