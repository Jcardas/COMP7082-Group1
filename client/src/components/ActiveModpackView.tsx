import React, { useState } from 'react';
import type { ModItem, Modpack } from '../types/consts';
import { formatDownloads, getModProjectUrl } from '../utils/format';
import { ModCard } from './ModCard';

/**
 * Props for the ActiveModpackView component.
 */
interface ActiveModpackViewProps {
  /** The currently active modpack object containing metadata and installed mods. */
  modpack: Modpack;
  /** Identifier (e.g., username) of the currently logged-in user for vote tracking. */
  currentUser: string;
  /** List of suggested mods based on the current modpack contents. */
  recommendations: ModItem[];
  /** Loading state indicator while fetching new mod recommendations. */
  isLoadingRecs: boolean;
  /** Set of mod IDs currently installed in the modpack for quick lookup. */
  installedModIds: Set<string>;
  /** Callback to manually refresh the recommended mods list. */
  onRefreshRecommendations: () => void;
  /** Callback to add a mod to the active modpack. */
  onAddMod: (mod: ModItem) => void;
  /** Callback to remove a mod from the active modpack by its ID. */
  onRemoveMod: (modId: string) => void;
  /** Callback to cast or toggle a 'yes' or 'no' vote on a specific mod. */
  onVoteMod: (modId: string, vote: 'yes' | 'no') => void;
  /** Callback to post a new comment on a specific mod. */
  onCommentMod: (modId: string, text: string) => void;
  /** Callback to open the modpack export modal/flow. */
  onOpenExport: () => void;
  /** Callback to navigate to the mod search/discovery view. */
  onGoToSearch: () => void;
  /** Optional callback to navigate back to the list of all modpack projects. */
  onBackToProjects?: () => void;
}

/**
 * Displays the workspace for an active Minecraft modpack, including:
 * - Modpack header with metadata and quick actions
 * - List of installed mods with collaborative voting, comments, and removal
 * - Dynamically updated mod recommendations
 */
export const ActiveModpackView: React.FC<ActiveModpackViewProps> = ({
  modpack,
  currentUser,
  recommendations,
  isLoadingRecs,
  installedModIds,
  onRefreshRecommendations,
  onAddMod,
  onRemoveMod,
  onVoteMod,
  onCommentMod,
  onOpenExport,
  onGoToSearch,
  onBackToProjects,
}) => {
  // Stores draft comment text keyed by mod ID so inputs remain independent per mod
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  // Tracks which mod currently has its comment section expanded (only one open at a time)
  const [expandedCommentsModId, setExpandedCommentsModId] = useState<string | null>(null);

  /**
   * Handles submission of a new comment for a specific mod.
   * Ignores empty/whitespace-only submissions and clears the input on success.
   */
  const handleCommentSubmit = (modId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (commentInputs[modId] || '').trim();
    if (!text) return;

    onCommentMod(modId, text);
    setCommentInputs((prev) => ({ ...prev, [modId]: '' }));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 shadow-2xl backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={modpack.imageUrl || '/MCMC.png'}
              alt={modpack.title}
              className="h-12 w-12 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 object-contain p-0.5"
            />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-[#F8FAFC]">{modpack.title}</h1>
              <p className="text-xs text-[#94A3B8]">
                MC {modpack.minecraftVersion} | Loader: {modpack.modLoader.toUpperCase()} | Mods:{' '}
                {modpack.mods.length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {onBackToProjects && (
              <button
                type="button"
                onClick={onBackToProjects}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                All Modpacks
              </button>
            )}
            <button
              type="button"
              onClick={onGoToSearch}
              className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2 font-medium text-[#F8FAFC] transition-all hover:border-[#F99EFF]"
            >
              Add Mods
            </button>
            <button
              type="button"
              onClick={onOpenExport}
              className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
            >
              Export Modpack
            </button>
          </div>
        </div>
      </div>

      {/* Installed Mods List */}
      {modpack.mods.length === 0 ? (
        <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-8 text-center text-sm text-[#94A3B8] shadow-xl">
          <p>No mods in this modpack.</p>
          <button
            type="button"
            onClick={onGoToSearch}
            className="mt-4 cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 text-xs font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
          >
            Go to Search
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {modpack.mods.map((mod) => {
            const projectUrl = getModProjectUrl(mod);
            const yesVotes = mod.votes?.yes || [];
            const noVotes = mod.votes?.no || [];
            const hasVotedYes = yesVotes.includes(currentUser);
            const hasVotedNo = noVotes.includes(currentUser);
            const commentCount = mod.comments?.length || 0;
            const isCommentsOpen = expandedCommentsModId === mod.id;

            return (
              <div
                key={mod.id}
                className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-4 text-sm shadow-xl"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <img
                      src={mod.iconUrl || '/MCMC.png'}
                      alt={mod.name}
                      className="h-10 w-10 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 object-contain shrink-0"
                    />
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={projectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="cursor-pointer font-bold text-[#F8FAFC] underline transition-colors hover:text-[#F99EFF]"
                        >
                          {mod.name}
                        </a>
                        <span
                          className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            mod.source === 'modrinth'
                              ? 'border-green-700/60 bg-green-950/70 text-green-400'
                              : 'border-orange-700/60 bg-orange-950/70 text-orange-400'
                          }`}
                        >
                          {mod.source}
                        </span>
                        {mod.addedBy && (
                          <span className="text-xs text-[#94A3B8]">Added by: {mod.addedBy}</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300">{mod.summary}</p>
                      <div className="text-xs text-[#94A3B8]">
                        {formatDownloads(mod.downloads)}
                      </div>
                    </div>
                  </div>

                  {/* Mod Controls: Collaborative Yes/No Voting and Remove Button */}
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => onVoteMod(mod.id, 'yes')}
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 font-medium transition-all ${
                        hasVotedYes
                          ? 'border-[#1E679B] bg-[#1E679B]/25 text-[#F8FAFC] hover:border-[#F99EFF]'
                          : 'border-[#24304A] bg-[#0B0F19]/60 text-[#94A3B8] hover:border-[#F99EFF] hover:text-[#F8FAFC]'
                      }`}
                    >
                      Yes ({yesVotes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => onVoteMod(mod.id, 'no')}
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 font-medium transition-all ${
                        hasVotedNo
                          ? 'border-[#F99EFF] bg-[#F99EFF]/20 text-[#F8FAFC] hover:bg-[#F99EFF]/30'
                          : 'border-[#24304A] bg-[#0B0F19]/60 text-[#94A3B8] hover:border-[#F99EFF] hover:text-[#F8FAFC]'
                      }`}
                    >
                      No ({noVotes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveMod(mod.id)}
                      className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 font-medium text-red-300 transition-all hover:border-red-400/50 hover:bg-red-900/30"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="mt-3 border-t border-[#24304A] pt-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedCommentsModId(isCommentsOpen ? null : mod.id)}
                    className="cursor-pointer font-medium text-[#94A3B8] underline transition-colors hover:text-[#F99EFF]"
                  >
                    Comments ({commentCount})
                  </button>

                  {isCommentsOpen && (
                    <div className="mt-2.5 space-y-2.5 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3">
                      {commentCount === 0 ? (
                        <p className="text-[#94A3B8]">No comments.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {mod.comments!.map((comment) => (
                            <div
                              key={comment.id}
                              className="border-b border-[#24304A] pb-1.5 last:border-b-0"
                            >
                              <span className="font-semibold text-[#F8FAFC]">{comment.user}: </span>
                              <span className="text-slate-300">{comment.text}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* New Comment Form */}
                      <form
                        onSubmit={(e) => handleCommentSubmit(mod.id, e)}
                        className="flex gap-2 pt-1"
                      >
                        <input
                          type="text"
                          value={commentInputs[mod.id] || ''}
                          onChange={(e) =>
                            setCommentInputs((prev) => ({
                              ...prev,
                              [mod.id]: e.target.value,
                            }))
                          }
                          placeholder="Add comment..."
                          className="flex-1 rounded-xl border border-[#24304A] bg-[#161D2F] px-3 py-1.5 text-xs text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
                        />
                        <button
                          type="submit"
                          className="cursor-pointer rounded-xl bg-[#1E679B] px-3.5 py-1.5 text-xs font-medium text-[#F8FAFC] transition-all hover:bg-[#F99EFF]"
                        >
                          Post
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dynamic Recommendations at the Bottom of the Modlist */}
      <div className="border-t border-[#24304A] pt-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <strong className="text-sm text-[#F8FAFC]">Recommended Mods</strong>
            <p className="text-xs text-[#94A3B8]">
              Automatically updated based on your current modlist. Required dependencies are
              installed automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshRecommendations}
            disabled={isLoadingRecs}
            className="cursor-pointer rounded-xl border border-[#24304A] bg-[#161D2F] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:border-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoadingRecs ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* Recommendations Content: Loading, Grid of ModCards, or Empty State */}
        {isLoadingRecs ? (
          <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 text-center text-xs text-[#94A3B8]">
            Loading recommendations...
          </div>
        ) : recommendations.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {recommendations.map((mod) => (
              <ModCard
                key={mod.id}
                mod={mod}
                isInstalled={installedModIds.has(mod.id)}
                onAdd={onAddMod}
                onRemove={onRemoveMod}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 text-center text-xs text-[#94A3B8]">
            No additional recommendations available.
          </div>
        )}
      </div>
    </div>
  );
};
