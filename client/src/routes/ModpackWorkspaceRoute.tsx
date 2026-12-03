import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ActiveModpackView } from '../components/ActiveModpackView';
import { CollaborationSidebar } from '../components/CollaborationSidebar';
import { ExportModal } from '../components/ExportModal';
import { useCollabSocket } from '../hooks/useCollabSocket';
import { useDependencyAnalysis } from '../hooks/useDependencyAnalysis';
import { useModpack } from '../hooks/useModpack';
import { NotFoundView } from './NotFoundView';

/**
 * Props for the ModpackWorkspaceRoute component.
 */
interface ModpackWorkspaceRouteProps {
  /** Display name of the currently signed-in user. */
  currentUser: string;
  /** Unique identifier of the currently signed-in user. */
  currentUserId: string;
  /** Current user's MCMC friend code. */
  currentFriendCode: string;
  /** Optional callback notifying parent navigation state whenever the active modpack loads or changes. */
  onActiveModpackChange?: (id: string, title: string) => void;
}

/**
 * Route-level container for the active modpack workspace (`/modpacks/:id`).
 * Wires together modpack state, real-time Socket.IO collaboration, background
 * dependency analysis, access/not-found guards, and the export modal.
 */
export const ModpackWorkspaceRoute: React.FC<ModpackWorkspaceRouteProps> = ({
  currentUser,
  currentUserId,
  currentFriendCode,
  onActiveModpackChange,
}) => {
  // Extract the modpack ID from the URL route parameters
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const resolvedId = id || '';
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Core modpack state and CRUD/mod actions scoped to the route's modpack ID
  const pack = useModpack(resolvedId, currentUser, currentUserId, currentFriendCode);

  // Real-time Socket.IO room subscription wired to apply remote collaborator updates
  const collab = useCollabSocket(resolvedId, currentUser, {
    onModAdded: pack.applyRemoteModAdded,
    onModRemoved: pack.applyRemoteModRemoved,
    onModVoted: pack.applyRemoteModVoted,
    onModCommented: pack.applyRemoteModCommented,
  });
  // Trigger background dependency analysis whenever the installed mods list changes
  useDependencyAnalysis(pack.modpack.mods);

  // Notify parent layout (e.g., Navbar sub-bar) once the requested modpack has loaded validly
  useEffect(() => {
    if (!pack.isNotFound && !pack.isAccessDenied && pack.modpack.id && pack.modpack.id === resolvedId) {
      onActiveModpackChange?.(pack.modpack.id, pack.modpack.title);
    }
  }, [onActiveModpackChange, pack.isAccessDenied, pack.isNotFound, pack.modpack.id, pack.modpack.title, resolvedId]);

  // Guard: render access-denied fallback if the user is not the owner or an accepted collaborator
  if (pack.isAccessDenied) {
    return (
      <NotFoundView
        message="You do not have access to this modpack. Only the owner and accepted collaborators can view or edit it."
      />
    );
  }

  // Guard: render not-found view if the modpack does not exist or the route ID is missing
  if (pack.isNotFound || !resolvedId) {
    return <NotFoundView modpackId={resolvedId} />;
  }

  return (
    <>
      {/* Floating real-time collaboration toast notification */}
      {collab.notification && (
        <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-[#00A9E9]/40 bg-[#161D2F]/95 px-4 py-2.5 text-xs font-medium text-[#F8FAFC] shadow-2xl backdrop-blur-xl">
          {collab.notification}
        </div>
      )}

      {/* Main Two-Column Workspace Layout: Modlist (8 cols) + Collaboration Sidebar (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ActiveModpackView
            modpack={pack.modpack}
            currentUser={currentUser}
            recommendations={pack.recommendations}
            isLoadingRecs={pack.isLoadingRecs}
            installedModIds={pack.installedModIds}
            onRefreshRecommendations={pack.fetchRecommendations}
            onAddMod={pack.addMod}
            onRemoveMod={pack.removeMod}
            onVoteMod={pack.voteMod}
            onCommentMod={pack.commentMod}
            onOpenExport={() => setIsExportModalOpen(true)}
            onGoToSearch={() => void navigate('/search')}
            onBackToProjects={() => void navigate('/')}
          />
        </div>
        <div className="lg:col-span-4">
          <CollaborationSidebar
            currentUser={currentUser}
            contributors={pack.modpack.contributors || []}
            pendingInvites={pack.modpack.pendingInvites || []}
            invites={pack.invites.filter((inv) => inv.modpackId === pack.modpack.id)}
            activeUsers={collab.activeUsers}
            friends={pack.friends}
            onInviteContributor={(code) => void pack.inviteContributor(pack.modpack.id, code)}
            onAcceptInvite={(inviteId) => void pack.acceptInvite(inviteId)}
            onDeclineInvite={(inviteId) => void pack.declineInvite(inviteId)}
          />
        </div>
      </div>

      {/* Modpack Export Modal */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        modpack={pack.modpack}
      />
    </>
  );
};
