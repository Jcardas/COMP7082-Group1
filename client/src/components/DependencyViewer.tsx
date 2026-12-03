import React from 'react';
import type { DependencyAnalysisResult } from '../types/consts';

/**
 * Props for the DependencyViewer modal component.
 */
interface DependencyViewerProps {
  /** Controls whether the dependency analysis modal is visible. */
  isOpen: boolean;
  /** Callback to close the modal. */
  onClose: () => void;
  /** The result of the modpack dependency analysis, or null if not yet loaded. */
  analysis: DependencyAnalysisResult | null;
  /** Loading state indicator while dependency analysis is running. */
  isLoading: boolean;
  /** Callback to re-run the dependency analysis check. */
  onRefresh: () => void;
}

/**
 * Modal dialog that displays the results of a modpack dependency analysis,
 * including overall validity status, missing dependencies, and circular dependencies.
 */
export const DependencyViewer: React.FC<DependencyViewerProps> = ({
  isOpen,
  onClose,
  analysis,
  isLoading,
  onRefresh,
}) => {
  // Do not render anything when the modal is closed
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F19]/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-2xl border border-[#24304A] bg-[#161D2F] text-xs text-[#F8FAFC] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#24304A] px-6 py-4">
          <strong className="text-base font-bold text-[#F8FAFC]">Dependency Analysis</strong>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 font-medium text-[#F8FAFC] transition-all enabled:hover:border-[#F99EFF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? 'Checking...' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-[#94A3B8] transition-all hover:border-[#F99EFF] hover:text-[#F8FAFC]"
            >
              Close
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6 space-y-4">
          {isLoading ? (
            <p className="text-[#94A3B8]">Analyzing dependencies...</p>
          ) : !analysis ? (
            <p className="text-[#94A3B8]">No dependency data available.</p>
          ) : (
            <>
              <div className="rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3.5">
                <strong className="text-[#F8FAFC]">
                  Status: {analysis.isValid ? 'VALID' : 'ISSUES DETECTED'}
                </strong>
              </div>

              {/* Missing Dependencies Section (rendered only if missing deps exist) */}
              {analysis.missingDependencies.length > 0 && (
                <div className="space-y-2">
                  <strong className="text-[#F8FAFC]">
                    Missing Dependencies ({analysis.missingDependencies.length})
                  </strong>
                  {analysis.missingDependencies.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3"
                    >
                      <p className="font-bold text-[#F8FAFC]">{item.modName}</p>
                      <ul className="mt-1 list-disc list-inside text-slate-300">
                        {item.missing.map((dep, dIdx) => (
                          <li key={dIdx}>
                            {dep.name || dep.id} ({dep.dependencyType})
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {/* Circular Dependencies Section (rendered only if cycles are detected) */}
              {analysis.cycles.length > 0 && (
                <div className="space-y-2">
                  <strong className="text-[#F8FAFC]">
                    Circular Dependencies ({analysis.cycles.length})
                  </strong>
                  <div className="rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3">
                    {analysis.cycles.map((cycle, idx) => (
                      <p key={idx} className="font-mono text-slate-300">
                        {cycle.join(' -> ')}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {analysis.installOrder && analysis.installOrder.length > 0 && (
                <div className="space-y-2">
                  <strong className="text-[#F8FAFC]">Topological Install Order</strong>
                  <ol className="list-decimal list-inside rounded-xl border border-[#24304A] bg-[#0B0F19]/60 p-3 space-y-1 text-slate-300">
                    {analysis.installOrder.map((modName: string, idx: number) => (
                      <li key={idx}>{modName}</li>
                    ))}
                  </ol>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
