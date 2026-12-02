import React, { useState } from 'react';
import { COMMON_MC_VERSIONS, POPULAR_MOD_CATEGORIES } from '../types/consts';
import type { SearchFilterOptions } from '../services/api';

/**
 * Props for the NaturalLanguageSearch component.
 */
interface NaturalLanguageSearchProps {
  /** Callback triggered to execute a mod search with the current query and filter options. */
  onSearch: (opts: SearchFilterOptions) => void;
  /** Loading state indicator while a search request is in progress. */
  isLoading: boolean;
  /** Currently selected modloader filter (e.g., 'forge', 'fabric', 'neoforge', 'quilt'). */
  selectedLoader: string;
  /** Currently selected Minecraft version filter (e.g., '1.21.1'). */
  selectedVersion: string;
  /** Currently active mod category filter. */
  selectedCategory: string;
  /** Currently selected mod repository source ('both', 'modrinth', or 'curseforge'). */
  selectedSource: 'both' | 'modrinth' | 'curseforge';
  /** Callback to update the selected modloader filter. */
  onLoaderChange: (loader: string) => void;
  /** Callback to update the selected Minecraft version filter. */
  onVersionChange: (version: string) => void;
  /** Callback to update the selected mod category filter. */
  onCategoryChange: (category: string) => void;
  /** Callback to update the selected mod repository source. */
  onSourceChange: (source: 'both' | 'modrinth' | 'curseforge') => void;
}

/**
 * Search bar and filter toolbar for discovering Minecraft mods using either
 * keyword or natural language queries, paired with instant-search dropdowns
 * for source, modloader, Minecraft version, and popular categories.
 */
export const NaturalLanguageSearch: React.FC<NaturalLanguageSearchProps> = ({
  onSearch,
  isLoading,
  selectedLoader,
  selectedVersion,
  selectedCategory,
  selectedSource,
  onLoaderChange,
  onVersionChange,
  onCategoryChange,
  onSourceChange,
}) => {
  // Controlled text input for the keyword or natural language search query
  const [query, setQuery] = useState('');

  /**
   * Submits the search form, resetting pagination to page 1 with the active filters.
   */
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch({
      query,
      loader: selectedLoader,
      version: selectedVersion,
      category: selectedCategory,
      source: selectedSource,
      page: 1,
      limit: 10,
    });
  };

  return (
    <div className="border border-neutral-800 bg-neutral-950 p-4 text-xs space-y-3">
      {/* Primary Search Form: Query Input, Filter Dropdowns, and Submit Button */}
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search mods (keyword or natural language query)..."
          className="flex-1 min-w-[220px] border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs text-white"
        />

        {/* Source Selector: Modrinth, CurseForge, or Both */}
        <select
          value={selectedSource}
          onChange={(e) => {
            const val = e.target.value as 'both' | 'modrinth' | 'curseforge';
            onSourceChange(val);
            onSearch({
              query,
              loader: selectedLoader,
              version: selectedVersion,
              category: selectedCategory,
              source: val,
              page: 1,
              limit: 10,
            });
          }}
          className="border border-neutral-700 bg-neutral-900 px-2.5 py-2 text-xs text-white"
        >
          <option value="both">Both (CurseForge + Modrinth)</option>
          <option value="modrinth">Modrinth Only</option>
          <option value="curseforge">CurseForge Only</option>
        </select>

        {/* Modloader Selector (triggers immediate re-search) */}
        <select
          value={selectedLoader}
          onChange={(e) => {
            const val = e.target.value;
            onLoaderChange(val);
            onSearch({
              query,
              loader: val,
              version: selectedVersion,
              category: selectedCategory,
              source: selectedSource,
              page: 1,
              limit: 10,
            });
          }}
          className="border border-neutral-700 bg-neutral-900 px-2.5 py-2 text-xs text-white"
        >
          <option value="forge">Forge</option>
          <option value="fabric">Fabric</option>
          <option value="neoforge">NeoForge</option>
          <option value="quilt">Quilt</option>
        </select>

        {/* Minecraft Version Selector (triggers immediate re-search) */}
        <select
          value={selectedVersion}
          onChange={(e) => {
            const val = e.target.value;
            onVersionChange(val);
            onSearch({
              query,
              loader: selectedLoader,
              version: val,
              category: selectedCategory,
              source: selectedSource,
              page: 1,
              limit: 10,
            });
          }}
          className="border border-neutral-700 bg-neutral-900 px-2.5 py-2 text-xs text-white"
        >
          {COMMON_MC_VERSIONS.map((v) => (
            <option key={v} value={v}>
              MC {v}
            </option>
          ))}
        </select>

        {/* Search Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="border border-neutral-600 bg-neutral-800 px-4 py-2 text-xs font-bold text-white hover:bg-neutral-700 disabled:opacity-50"
        >
          {isLoading ? 'Searching...' : 'Search'}
        </button>
      </form>

      {/* Popular Categories Quick-Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-800 pt-2">
        <span className="text-neutral-400 mr-1">Categories:</span>
        {POPULAR_MOD_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              onCategoryChange(cat);
              onSearch({
                query,
                loader: selectedLoader,
                version: selectedVersion,
                category: cat,
                source: selectedSource,
                page: 1,
                limit: 10,
              });
            }}
            className={`border px-2.5 py-1 capitalize ${
              selectedCategory === cat
                ? 'border-neutral-400 bg-neutral-800 text-white'
                : 'border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>
    </div>
  );
};
