import React from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Props for the NotFoundView component.
 */
interface NotFoundViewProps {
    /** Optional custom error message (e.g., for access-denied states). */
    message?: string;
    /** Optional modpack ID to display in the default not-found message. */
    modpackId?: string;
}

/**
 * Fallback 404 / error view displayed when a route or modpack workspace
 * cannot be found or accessed, with a button to return to the dashboard.
 */
export const NotFoundView: React.FC<NotFoundViewProps> = ({ message, modpackId }) => {
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-[#24304A] bg-[#161D2F] p-8 text-center text-sm text-[#F8FAFC] shadow-2xl backdrop-blur-xl space-y-4">
      <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">404 — Page Not Found</h1>
      <p className="text-xs text-[#94A3B8]">
        {message ||
          (modpackId
            ? `Modpack "${modpackId}" could not be found or no longer exists.`
            : 'The page or modpack workspace you requested does not exist.')}
      </p>
        {/* Primary recovery action back to the modpack dashboard */}
      <div className="flex justify-center gap-2 pt-2 text-xs">
        <button
          type="button"
          onClick={() => void navigate('/')}
          className="cursor-pointer rounded-xl bg-[#1E679B] px-4 py-2.5 font-medium text-[#F8FAFC] shadow-lg transition-all hover:bg-[#F99EFF]"
        >
          Return to Modpack Dashboard
        </button>
      </div>
    </div>
  );
};
