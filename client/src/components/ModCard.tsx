import React from 'react';
import type { ModItem } from '../types/consts';
import { formatDownloads, getModProjectUrl } from '../utils/format';

/**
 * Props for the ModCard component.
 */
interface ModCardProps {
  /** Mod metadata object to display on the card. */
  mod: ModItem;
  /** Whether this mod is already installed in the active modpack. */
  isInstalled: boolean;
  /** Callback to add the mod to the active modpack. */
  onAdd: (mod: ModItem) => void;
  /** Callback to remove the mod from the active modpack by its ID. */
  onRemove: (modId: string) => void;
  /** Optional username of the collaborator who added this mod. */
  addedBy?: string;
}

/**
 * Compact card component representing a single Minecraft mod in search results
 * or recommendation grids, displaying its icon, source badge, summary,
 * download count, optional AI similarity score, and add/remove controls.
 */
export const ModCard: React.FC<ModCardProps> = ({
  mod,
  isInstalled,
  onAdd,
  onRemove,
  addedBy,
}) => {
  // Resolve the external project page URL (e.g., Modrinth or CurseForge)
  const projectUrl = getModProjectUrl(mod);

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-[#24304A] bg-[#161D2F] p-4 text-xs shadow-xl transition-all hover:border-[#F99EFF]/60">
      <div className="flex items-start gap-3">
        <img
          src={mod.iconUrl || '/MCMC.png'}
          alt={mod.name}
          className="h-12 w-12 shrink-0 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 object-contain"
        />

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <a
              href={projectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="cursor-pointer font-bold text-[#F8FAFC] underline transition-colors hover:text-[#F99EFF]"
            >
              {mod.name}
            </a>
            {/* Source badge: green for Modrinth, orange for CurseForge/other */}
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
          <p className="text-slate-300 line-clamp-2">{mod.summary}</p>

          <div className="text-[#94A3B8]">
            {formatDownloads(mod.downloads)}
            {typeof mod.similarity === 'number' && mod.similarity > 0
              ? ` | Match: ${Math.round(mod.similarity * 100)}%`
              : ''}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#24304A] pt-2.5">
        <span className="text-[#94A3B8]">
          {addedBy ? `By ${addedBy}` : mod.loaders?.slice(0, 2).join(', ') || 'Universal'}
        </span>

        {isInstalled ? (
          <button
            type="button"
            onClick={() => onRemove(mod.id)}
            className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 font-medium text-red-300 transition-all hover:border-red-400/50 hover:bg-red-900/30"
          >
            Remove
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onAdd(mod)}
            className="cursor-pointer rounded-xl bg-[#1E679B] px-3 py-1.5 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
          >
            Add to Modpack
          </button>
        )}
      </div>
    </div>
  );
};
