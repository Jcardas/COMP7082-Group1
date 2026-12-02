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

// Enforce strictly 10 rows per page and compute total page count  const visibleRows = searchResults.slice(0, 10);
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

      {/* Result Count & Search Engine Metadata Bar */}
      <div className="flex items-center justify-between text-xs text-neutral-400">
        <span>
          Showing {visibleRows.length} of {searchTotal} results (Page {searchPage} of {totalPages})
        </span>
        {searchSource && <span>Engine: {searchSource}</span>}
      </div>

      {/* Search Results List (Loading, Populated, or Empty State) */}
      {isSearching ? (
        <div className="border border-neutral-800 bg-neutral-950 p-6 text-center text-xs text-neutral-400">
          Searching mods...
        </div>
      ) : visibleRows.length > 0 ? (
        <div className="space-y-2">
          {/* 10 Rows of Entries */}
          {visibleRows.map((mod) => {
            const projectUrl = getModProjectUrl(mod);
            return (
              <div
                key={mod.id}
                className="flex flex-wrap items-center justify-between gap-4 border border-neutral-800 bg-neutral-950 p-3 text-xs"
              >
                {/* Mod Icon, Title, Source Badge, Summary, and Stats */}
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <img
                    src={mod.iconUrl || '/MCMC.png'}
                    alt={mod.name}
                    className="h-12 w-12 shrink-0 border border-neutral-800 bg-neutral-900 object-contain"
                  />
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={projectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-bold text-white underline"
                      >
                        {mod.name}
                      </a>
                      {/* Modrinth tag is green, CurseForge is orange */}
                      <span
                        className={`border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          mod.source === 'modrinth'
                            ? 'border-green-700 bg-green-950 text-green-400'
                            : 'border-orange-700 bg-orange-950 text-orange-400'
                        }`}
                      >
                        {mod.source}
                      </span>
                    </div>

                    {/* Description above the download count */}
                    <p className="text-neutral-300">{mod.summary}</p>

                    <div className="text-neutral-400">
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
                    className="border border-neutral-600 bg-neutral-800 px-3 py-1.5 font-bold text-white hover:bg-neutral-700"
                  >
                    Add to Modpack
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="border border-neutral-800 bg-neutral-950 p-6 text-center text-xs text-neutral-400">
          No mods found.
        </div>
      )}

      {/* Pagination Widget (10 rows per page) */}
      <div className="flex items-center justify-between border border-neutral-800 bg-neutral-950 px-4 py-2.5 text-xs">
        <button
          type="button"
          disabled={searchPage <= 1 || isSearching}
          onClick={() => {
            const prev = Math.max(1, searchPage - 1);
            onPageChange(prev);
            onSearch({ page: prev, limit: 10 });
          }}
          className="border border-neutral-700 bg-neutral-900 px-3 py-1 text-neutral-200 hover:bg-neutral-800 disabled:opacity-40"
        >
          Previous 10 Rows
        </button>

        <span className="text-neutral-400">
          Page <strong className="text-white">{searchPage}</strong> of {totalPages}
        </span>

        <button
          type="button"
          disabled={searchPage >= totalPages || isSearching}
          onClick={() => {
            const next = searchPage + 1;
            onPageChange(next);
            onSearch({ page: next, limit: 10 });
          }}
          className="border border-neutral-700 bg-neutral-900 px-3 py-1 text-neutral-200 hover:bg-neutral-800 disabled:opacity-40"
        >
          Next 10 Rows
        </button>
      </div>

      {/* Add to Modpack Modal */}
      {modalMod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md border border-neutral-700 bg-neutral-950 p-4 text-xs text-neutral-200 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
              <strong className="text-sm text-white">Add Mod to Modpack</strong>
              <button
                type="button"
                onClick={() => setModalMod(null)}
                className="border border-neutral-700 bg-neutral-900 px-2 py-1"
              >
                Close
              </button>
            </div>

            {/* Modal Body: Mod Summary, Target Pack Picker, Compatibility, and Dependencies */}
            <div className="space-y-3">
              <div>
                <p className="font-bold text-white">{modalMod.name}</p>
                <p className="text-neutral-400">{modalMod.summary}</p>
              </div>

              {modpacks.length === 0 ? (
                <div className="border border-neutral-800 bg-neutral-900 p-3 text-neutral-300">
                  You don&apos;t have any modpacks yet. Create a modpack or accept an invite on the
                  Modpacks page first.
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-neutral-400 mb-1">Select Target Modpack</label>
                    <select
                      value={selectedPackId}
                      onChange={(e) => void handlePackSelectChange(e.target.value)}
                      className="w-full border border-neutral-700 bg-neutral-900 px-2.5 py-2 text-white"
                    >
                      {modpacks.map((pack) => (
                        <option key={pack.id} value={pack.id}>
                          {pack.title} (MC {pack.minecraftVersion} - {pack.modLoader.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Compatibility Status */}
                  <div className="border border-neutral-800 bg-neutral-900 p-2.5 space-y-1">
                    <p>
                      <strong>Compatibility Check: </strong>
                      <span className={isCompatible ? 'text-green-400' : 'text-orange-400'}>
                        {isCompatible
                          ? 'Compatible with selected modpack'
                          : 'Warning: Mod metadata may not explicitly list this loader/version'}
                      </span>
                    </p>
                  </div>

                  {/* Auto-Resolved Required Dependencies Preview */}
                  <div className="border border-neutral-800 bg-neutral-900 p-2.5 space-y-1">
                    <strong className="block text-white">Required Dependencies to Install:</strong>
                    {isCheckingDeps ? (
                      <p className="text-neutral-400">Checking dependencies...</p>
                    ) : previewDeps.length === 0 ? (
                      <p className="text-neutral-400">No additional required dependencies.</p>
                    ) : (
                      <ul className="list-disc list-inside text-neutral-300">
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
                <div className="border border-neutral-600 bg-neutral-900 p-2.5 text-white">
                  {installNotice}
                </div>
              )}
            </div>

            {/* Modal Footer: Close & Confirm Buttons */}
            <div className="flex justify-end gap-2 border-t border-neutral-800 pt-3">
              <button
                type="button"
                onClick={() => setModalMod(null)}
                className="border border-neutral-700 bg-neutral-900 px-3 py-1.5"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmAdd()}
                disabled={isCheckingDeps || !selectedPackId}
                className="border border-neutral-600 bg-neutral-800 px-3 py-1.5 font-bold text-white hover:bg-neutral-700 disabled:opacity-50"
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
