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
    <div className="rounded-2xl border border-[#24304A] bg-[#161D2F] p-5 text-xs shadow-2xl backdrop-blur-xl space-y-3.5">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search mods (keyword or natural language query)..."
          className="flex-1 min-w-[220px] rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-2.5 text-xs text-[#F8FAFC] outline-none transition-all focus:border-[#F99EFF]"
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
          className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2.5 text-xs text-[#F8FAFC] outline-none transition-all hover:border-[#F99EFF] focus:border-[#F99EFF]"
        >
          <option value="both" className="bg-[#161D2F]">Both (CurseForge + Modrinth)</option>
          <option value="modrinth" className="bg-[#161D2F]">Modrinth Only</option>
          <option value="curseforge" className="bg-[#161D2F]">CurseForge Only</option>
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
          className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2.5 text-xs text-[#F8FAFC] outline-none transition-all hover:border-[#F99EFF] focus:border-[#F99EFF]"
        >
          <option value="forge" className="bg-[#161D2F]">Forge</option>
          <option value="fabric" className="bg-[#161D2F]">Fabric</option>
          <option value="neoforge" className="bg-[#161D2F]">NeoForge</option>
          <option value="quilt" className="bg-[#161D2F]">Quilt</option>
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
          className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2.5 text-xs text-[#F8FAFC] outline-none transition-all hover:border-[#F99EFF] focus:border-[#F99EFF]"
        >
          {COMMON_MC_VERSIONS.map((v) => (
            <option key={v} value={v} className="bg-[#161D2F]">
              MC {v}
            </option>
          ))}
        </select>

        {/* Search Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="cursor-pointer rounded-xl bg-[#1E679B] px-5 py-2.5 text-xs font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? 'Searching...' : 'Search'}
        </button>
      </form>

      {/* Popular Categories Filter */}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-[#24304A] pt-3">
        <span className="text-[#94A3B8] mr-1">Categories:</span>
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
            className={`cursor-pointer rounded-xl border px-3 py-1 capitalize font-medium transition-all ${
              selectedCategory === cat
                ? 'border-[#1E679B] bg-[#1E679B] text-[#F8FAFC] shadow-md hover:border-[#F99EFF] hover:bg-[#F99EFF]'
                : 'border-[#24304A] bg-[#0B0F19]/60 text-[#94A3B8] hover:border-[#F99EFF] hover:text-[#F8FAFC]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>
    </div>
  );
};
