import React, { useState } from 'react';
import type { SearchFilterOptions } from '../services/api';
import { resolveModDependencies } from '../services/api';
import type { ModItem, Modpack } from '../types/consts';
import { formatDownloads, getModProjectUrl } from '../utils/format';
import { NaturalLanguageSearch } from './NaturalLanguageSearch';

/**
 * Props for the SearchDiscoverView component.
 */
interface SearchDiscoverViewProps {
  /** Paginated list of mods returned by the current search query. */
  searchResults: ModItem[];
  /** Name/label of the search engine or ranking backend used for the current results. */
  searchSource: string;
  /** Loading state indicator while a mod search request is in flight. */
  isSearching: boolean;
  /** Currently selected modloader filter (e.g., 'forge', 'fabric'). */
  selectedLoader: string;
  /** Currently selected Minecraft version filter (e.g., '1.21.1'). */
  selectedVersion: string;
  /** Currently selected mod category filter. */
  selectedCategory: string;
  /** Currently selected mod repository source ('both', 'modrinth', or 'curseforge'). */
  selectedSource: 'both' | 'modrinth' | 'curseforge';
  /** Current 1-based pagination page number. */
  searchPage: number;
  /** Total number of matching mods across all pages. */
  searchTotal: number;
  /** List of the user's modpacks available as targets when adding a mod. */
  modpacks: Modpack[];
  /** ID of the currently active modpack, used as the default selection in the add modal. */
  activeModpackId: string;
  /** Callback to execute a search with updated query or filter options. */
  onSearch: (opts: SearchFilterOptions) => void;
  /** Callback to update the selected modloader filter. */
  onLoaderChange: (loader: string) => void;
  /** Callback to update the selected Minecraft version filter. */
  onVersionChange: (version: string) => void;
  /** Callback to update the selected mod category filter. */
  onCategoryChange: (category: string) => void;
  /** Callback to update the selected repository source filter. */
  onSourceChange: (source: 'both' | 'modrinth' | 'curseforge') => void;
  /** Callback to update the current pagination page. */
  onPageChange: (page: number) => void;
  /** Async callback to install a mod (and any resolved dependencies) into a target modpack. */
  onAddModToPack: (mod: ModItem, targetPackId: string) => Promise<{ addedDeps: ModItem[] }>;
}

/**
 * Mod discovery and search view featuring:
 * - Natural language / keyword search bar and filter controls
 * - Paginated list of search results (10 rows per page)
 * - "Add to Modpack" modal with compatibility checks and automatic dependency resolution preview
 */
export const SearchDiscoverView: React.FC<SearchDiscoverViewProps> = ({
  searchResults,
  searchSource,
  isSearching,
  selectedLoader,
  selectedVersion,
  selectedCategory,
  selectedSource,
  searchPage,
  searchTotal,
  modpacks,
  activeModpackId,
  onSearch,
  onLoaderChange,
  onVersionChange,
  onCategoryChange,
  onSourceChange,
  onPageChange,
  onAddModToPack,
}) => {
  // Mod currently selected for installation via the "Add to Modpack" modal
  const [modalMod, setModalMod] = useState<ModItem | null>(null);
  // Target modpack ID selected inside the modal
  const [selectedPackId, setSelectedPackId] = useState<string>(activeModpackId);
  // Required dependencies resolved for the selected mod + target modpack combination
  const [previewDeps, setPreviewDeps] = useState<ModItem[]>([]);
  // Loading state while fetching dependency metadata
  const [isCheckingDeps, setIsCheckingDeps] = useState(false);
  // Confirmation banner displayed after successfully adding a mod
  const [installNotice, setInstallNotice] = useState<string | null>(null);

  /**
   * Opens the "Add to Modpack" modal for the given mod, pre-selecting the active
   * modpack (or first available modpack) and resolving required dependencies.
   */
  const openAddModal = async (mod: ModItem) => {
    const initialPackId =
      (activeModpackId && modpacks.some((p) => p.id === activeModpackId)
        ? activeModpackId
        : modpacks[0]?.id) || '';
    setModalMod(mod);
    setSelectedPackId(initialPackId);
    setInstallNotice(null);
    setPreviewDeps([]);

    const pack = modpacks.find((p) => p.id === initialPackId);
    if (pack) {
      setIsCheckingDeps(true);
      const deps = await resolveModDependencies(mod, pack.modLoader, pack.minecraftVersion);
      setPreviewDeps(deps);
      setIsCheckingDeps(false);
    }
  };

  /**
   * Updates the target modpack inside the modal and re-runs dependency resolution
   * for the newly selected modpack's loader and Minecraft version.
   */
  const handlePackSelectChange = async (newPackId: string) => {
    setSelectedPackId(newPackId);
    setInstallNotice(null);
    if (!modalMod) return;
    const pack = modpacks.find((p) => p.id === newPackId);
    if (pack) {
      setIsCheckingDeps(true);
      const deps = await resolveModDependencies(modalMod, pack.modLoader, pack.minecraftVersion);
      setPreviewDeps(deps);
      setIsCheckingDeps(false);
    }
  };

  // Resolve the currently selected target modpack and evaluate metadata compatibility
  const targetPack = modpacks.find((p) => p.id === selectedPackId);

  const isLoaderCompatible =
    !targetPack ||
    !modalMod?.loaders ||
    modalMod.loaders.length === 0 ||
    modalMod.loaders.some((l) => l.toLowerCase() === targetPack.modLoader.toLowerCase());

  const isVersionCompatible =
    !targetPack ||
    !modalMod?.gameVersions ||
    modalMod.gameVersions.length === 0 ||
    modalMod.gameVersions.includes(targetPack.minecraftVersion);

  const isCompatible = isLoaderCompatible && isVersionCompatible;

  /**
   * Installs the selected mod into the target modpack and displays a summary
   * of any required dependencies that were automatically added alongside it.
   */
  const handleConfirmAdd = async () => {
    if (!modalMod || !selectedPackId) return;
    const { addedDeps } = await onAddModToPack(modalMod, selectedPackId);
    if (addedDeps.length > 0) {
      setInstallNotice(
        `Added "${modalMod.name}" along with required dependencies: ${addedDeps
          .map((d) => d.name)
          .join(', ')}.`
      );
    } else {
      setInstallNotice(`Added "${modalMod.name}" to modpack.`);
    }
  };

  // Enforce strictly 10 rows per page and compute total page count
  const visibleRows = searchResults.slice(0, 10);
  const totalPages = Math.max(1, Math.ceil(searchTotal / 10));

  return (
    <div className="space-y-4">
      {/* Search Bar & Filter Controls */}
      <NaturalLanguageSearch
        onSearch={onSearch}
        isLoading={isSearching}
        selectedLoader={selectedLoader}
        selectedVersion={selectedVersion}
        selectedCategory={selectedCategory}
        selectedSource={selectedSource}
        onLoaderChange={onLoaderChange}
        onVersionChange={onVersionChange}
        onCategoryChange={onCategoryChange}
        onSourceChange={onSourceChange}
      />

      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
        <span>
          Showing {visibleRows.length} of {searchTotal} results (Page {searchPage} of {totalPages})
        </span>
        {searchSource && <span>Engine: {searchSource}</span>}
      </div>

      {/* Search Results List (Loading, Populated, or Empty State) */}
      {isSearching ? (
        <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-8 text-center text-xs text-[#94A3B8] shadow-xl">
          Searching mods...
        </div>
      ) : visibleRows.length > 0 ? (
        <div className="space-y-2.5">
          {/* 10 Rows of Entries */}
          {visibleRows.map((mod) => {
            const projectUrl = getModProjectUrl(mod);
            return (
              <div
                key={mod.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#24304A] bg-[#161D2F] p-4 text-xs shadow-xl transition-all hover:border-[#F99EFF]/60"
              >
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <img
                    src={mod.iconUrl || '/MCMC.png'}
                    alt={mod.name}
                    className="h-12 w-12 shrink-0 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 object-contain"
                  />
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={projectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="cursor-pointer text-sm font-bold text-[#F8FAFC] underline transition-colors hover:text-[#F99EFF]"
                      >
                        {mod.name}
                      </a>
                      {/* Modrinth tag is green, CurseForge is orange */}
                      <span
                        className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          mod.source === 'modrinth'
                            ? 'border-green-700/60 bg-green-950/70 text-green-400'
                            : 'border-orange-700/60 bg-orange-950/70 text-orange-400'
                        }`}
                      >
                        {mod.source}
                      </span>
                    </div>

                    {/* Description above the download count */}
                    <p className="text-slate-300">{mod.summary}</p>

                    <div className="text-[#94A3B8]">
                      {formatDownloads(mod.downloads)}
                      {mod.loaders && mod.loaders.length > 0
                        ? ` | Loaders: ${mod.loaders.slice(0, 3).join(', ')}`
                        : ''}
                    </div>
                  </div>
                </div>

                {/* Add to Modpack Trigger */}
                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => void openAddModal(mod)}
                    className="cursor-pointer rounded-xl bg-[#1E679B] px-3.5 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
                  >
                    Add to Modpack
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-8 text-center text-xs text-[#94A3B8] shadow-xl">
          No mods found.
        </div>
      )}

      {/* Pagination Widget (10 rows per page) */}
      <div className="flex items-center justify-between rounded-2xl border border-[#24304A] bg-[#161D2F] px-4 py-3 text-xs shadow-xl">
        <button
          type="button"
          disabled={searchPage <= 1 || isSearching}
          onClick={() => {
            const prev = Math.max(1, searchPage - 1);
            onPageChange(prev);
            onSearch({ page: prev, limit: 10 });
          }}
          className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-1.5 font-medium text-[#F8FAFC] transition-all enabled:hover:border-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Previous 10 Rows
        </button>

        <span className="text-[#94A3B8]">
          Page <strong className="text-[#F8FAFC]">{searchPage}</strong> of {totalPages}
        </span>

        <button
          type="button"
          disabled={searchPage >= totalPages || isSearching}
          onClick={() => {
            const next = searchPage + 1;
            onPageChange(next);
            onSearch({ page: next, limit: 10 });
          }}
          className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-1.5 font-medium text-[#F8FAFC] transition-all enabled:hover:border-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next 10 Rows
        </button>
      </div>

      {/* Add to Modpack Modal */}
      {modalMod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#24304A] bg-[#161D2F] p-6 text-xs text-[#F8FAFC] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#24304A] pb-3">
              <strong className="text-base font-bold text-[#F8FAFC]">Add Mod to Modpack</strong>
              <button
                type="button"
                onClick={() => setModalMod(null)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                Close
              </button>
            </div>

            {/* Modal Body: Mod Summary, Target Pack Picker, Compatibility, and Dependencies */}
            <div className="space-y-3">
              <div>
                <p className="font-bold text-[#F8FAFC]">{modalMod.name}</p>
                <p className="text-[#94A3B8]">{modalMod.summary}</p>
              </div>

              {modpacks.length === 0 ? (
                <div className="rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3.5 text-slate-300">
                  You don&apos;t have any modpacks yet. Create a modpack or accept an invite on the
                  Modpacks page first.
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label className="block font-medium text-[#94A3B8]">
                      Select Target Modpack
                    </label>
                    <select
                      value={selectedPackId}
                      onChange={(e) => void handlePackSelectChange(e.target.value)}
                      className="w-full cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2.5 text-[#F8FAFC] outline-none transition-all hover:border-[#F99EFF] focus:border-[#F99EFF]"
                    >
                      {modpacks.map((pack) => (
                        <option key={pack.id} value={pack.id} className="bg-[#161D2F]">
                          {pack.title} (MC {pack.minecraftVersion} - {pack.modLoader.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Compatibility Status */}
                  <div className="rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3 space-y-1">
                    <p>
                      <strong>Compatibility Check: </strong>
                      <span className={isCompatible ? 'text-green-400' : 'text-orange-400'}>
                        {isCompatible
                          ? 'Compatible with selected modpack'
                          : 'Warning: Mod metadata may not explicitly list this loader/version'}
                      </span>
                    </p>
                  </div>

                  {/* Dependencies Notice */}
                  <div className="rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3 space-y-1">
                    <strong className="block text-[#F8FAFC]">
                      Required Dependencies to Install:
                    </strong>
                    {isCheckingDeps ? (
                      <p className="text-[#94A3B8]">Checking dependencies...</p>
                    ) : previewDeps.length === 0 ? (
                      <p className="text-[#94A3B8]">No additional required dependencies.</p>
                    ) : (
                      <ul className="list-disc list-inside text-slate-300">
                        {previewDeps.map((dep) => (
                          <li key={dep.id}>{dep.name} (Will be automatically installed)</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}

              {/* Post-Install Confirmation Banner */}
              {installNotice && (
                <div
                  className="rounded-xl border p-3 text-xs"
                  style={{
                    backgroundColor: 'rgba(0, 169, 233, 0.12)',
                    borderColor: 'rgba(0, 169, 233, 0.35)',
                    color: '#00A9E9',
                  }}
                >
                  {installNotice}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-[#24304A] pt-4">
              <button
                type="button"
                onClick={() => setModalMod(null)}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-4 py-2 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmAdd()}
                disabled={isCheckingDeps || !selectedPackId}
                className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Confirm &amp; Add Mod
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
