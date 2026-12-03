import React, { useState } from 'react';
import { exportModpackZip } from '../services/api';
import type { Modpack } from '../types/consts';

/**
 * Props for the ExportModal component.
 */
interface ExportModalProps {
  /** Controls whether the export modal is visible. */
  isOpen: boolean;
  /** Callback to close the modal. */
  onClose: () => void;
  /** The modpack object to be exported. */
  modpack: Modpack;
}

/**
 * Modal dialog allowing users to review modpack metadata, choose an export format
 * (CurseForge or Modrinth), and download the generated modpack archive.
 */
export const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose, modpack }) => {
  // Selected archive format for export
  const [format, setFormat] = useState<'curseforge' | 'modrinth'>('curseforge');
  // Tracks whether the export API request is currently in progress
  const [isExporting, setIsExporting] = useState(false);
  // Displays a confirmation banner once the download has been triggered
  const [downloadSuccess, setDownloadSuccess] = useState(false);

  // Do not render anything when the modal is closed
  if (!isOpen) return null;

  /**
   * Requests the exported modpack ZIP from the backend, creates a temporary
   * object URL, and programmatically triggers a browser file download.
   */
  const handleDownload = async () => {
    try {
      setIsExporting(true);
      setDownloadSuccess(false);

      const blob = await exportModpackZip(modpack, format);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      // Sanitize modpack title to create a filesystem-safe filename
      a.download = `${modpack.title.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}_${modpack.minecraftVersion}_${format}.zip`;
      document.body.appendChild(a);
      a.click();
      // Clean up the temporary object URL and anchor element
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      setDownloadSuccess(true);
      setIsExporting(false);
    } catch (err) {
      console.error('Export error:', err);
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[#24304A] bg-[#161D2F] text-xs text-[#F8FAFC] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#24304A] px-6 py-4">
          <strong className="text-base font-bold text-[#F8FAFC]">Export Modpack</strong>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
          >
            Close
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3.5 space-y-1.5 text-slate-300">
            <p>
              <strong className="text-[#F8FAFC]">Title:</strong> {modpack.title}
            </p>
            <p>
              <strong className="text-[#F8FAFC]">Minecraft Version:</strong>{' '}
              {modpack.minecraftVersion}
            </p>
            <p>
              <strong className="text-[#F8FAFC]">Mod Loader:</strong> {modpack.modLoader}
            </p>
            <p>
              <strong className="text-[#F8FAFC]">Mods:</strong> {modpack.mods.length}
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block font-medium text-[#94A3B8]">Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'curseforge' | 'modrinth')}
              className="w-full cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-2.5 text-xs text-[#F8FAFC] outline-none transition-all hover:border-[#F99EFF] focus:border-[#F99EFF]"
            >
              <option value="curseforge" className="bg-[#161D2F]">CurseForge Manifest (.zip)</option>
              <option value="modrinth" className="bg-[#161D2F]">Modrinth (.mrpack / .zip)</option>
            </select>
          </div>

          {downloadSuccess && (
            <div
              className="rounded-xl border p-3 text-xs"
              style={{
                backgroundColor: 'rgba(0, 169, 233, 0.12)',
                borderColor: 'rgba(0, 169, 233, 0.35)',
                color: '#00A9E9',
              }}
            >
              Export complete. Download started.
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#24304A] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-4 py-2 font-medium text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting || modpack.mods.length === 0}
            className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2 font-medium text-[#F8FAFC] shadow-lg transition-all enabled:hover:bg-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isExporting ? 'Exporting...' : 'Download ZIP'}
          </button>
        </div>
      </div>
    </div>
  );
};
