import React from 'react';

/** Top-level navigation tabs available in the MCMC application. */
export type ActiveTab = 'main' | 'modpack' | 'search' | 'friends' | 'profile';

/**
 * Props for the Navbar component.
 */
interface NavbarProps {
  /** Currently active navigation tab. */
  activeTab: ActiveTab;
  /** Callback to switch between top-level navigation tabs. */
  onTabChange: (tab: ActiveTab) => void;
  /** Display name of the currently signed-in user. */
  currentUser: string;
  /** Optional flag indicating whether the user is authenticated. */
  isAuthenticated?: boolean;
  /** Optional ID of the modpack currently open for editing. */
  activeModpackId?: string;
  /** Optional title of the modpack currently open for editing. */
  activeModpackTitle?: string;
  onOpenActiveModpack?: () => void;
  /** Optional callback to sign the current user out. */
  onSignOut?: () => void;
}

/**
 * Global application navigation bar featuring:
 * - Brand logo and optional back button
 * - Primary tab navigation (Modpacks, Search, Friends, Profile)
 * - Sign Out action
 * - Contextual sub-navbar indicating the currently active modpack workspace
 */
export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  currentUser,
  activeModpackId,
  activeModpackTitle,
  onOpenActiveModpack,
  onSignOut,
}) => {
  return (
    <div className="relative z-20 w-full">
      <header className="w-full border-b border-[#24304A] bg-[#161D2F]/90 px-4 py-3 text-sm text-[#F8FAFC] backdrop-blur-xl shadow-lg">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onTabChange('main')}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3 py-1.5 text-left transition-all hover:border-[#F99EFF] hover:opacity-95"
            >
              <img src="/MCMC.png" alt="MCMC Logo" className="h-7 w-7 object-contain" />
              <strong className="font-bold tracking-tight text-[#F8FAFC]">MCMC</strong>
            </button>
          </div>

          {/* Center Section: Main Navigation Tabs */}
          <nav className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onTabChange('main')}
              className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-all ${
                activeTab === 'main'
                  ? 'border-[#1E679B] bg-[#1E679B] text-[#F8FAFC] shadow-lg hover:border-[#F99EFF] hover:bg-[#F99EFF]'
                  : 'border-[#24304A] bg-[#0B0F19]/60 text-[#94A3B8] hover:border-[#F99EFF] hover:text-[#F8FAFC]'
              }`}
            >
              Modpacks
            </button>

            <button
              type="button"
              onClick={() => onTabChange('search')}
              className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-all ${
                activeTab === 'search'
                  ? 'border-[#1E679B] bg-[#1E679B] text-[#F8FAFC] shadow-lg hover:border-[#F99EFF] hover:bg-[#F99EFF]'
                  : 'border-[#24304A] bg-[#0B0F19]/60 text-[#94A3B8] hover:border-[#F99EFF] hover:text-[#F8FAFC]'
              }`}
            >
              Search
            </button>

            <button
              type="button"
              onClick={() => onTabChange('friends')}
              className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-all ${
                activeTab === 'friends'
                  ? 'border-[#1E679B] bg-[#1E679B] text-[#F8FAFC] shadow-lg hover:border-[#F99EFF] hover:bg-[#F99EFF]'
                  : 'border-[#24304A] bg-[#0B0F19]/60 text-[#94A3B8] hover:border-[#F99EFF] hover:text-[#F8FAFC]'
              }`}
            >
              Friends
            </button>

            <button
              type="button"
              onClick={() => onTabChange('profile')}
              className={`cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-medium transition-all ${
                activeTab === 'profile'
                  ? 'border-[#1E679B] bg-[#1E679B] text-[#F8FAFC] shadow-lg hover:border-[#F99EFF] hover:bg-[#F99EFF]'
                  : 'border-[#24304A] bg-[#0B0F19]/60 text-[#94A3B8] hover:border-[#F99EFF] hover:text-[#F8FAFC]'
              }`}
            >
              Profile ({currentUser})
            </button>
          </nav>

          {/* Right Section: Account Actions */}
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={onSignOut}
              className="cursor-pointer rounded-xl border border-[#24304A] bg-[#0B0F19]/60 px-3.5 py-1.5 font-medium text-[#F8FAFC] shadow-lg transition-all hover:border-[#F99EFF]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Navbar below Main Navbar showing Currently Editing Modpack */}
      {activeModpackId && onOpenActiveModpack && (
        <div
          data-testid="editing-subnavbar"
          className="w-full border-b border-[#24304A] bg-[#0B0F19]/80 px-4 py-2 text-xs text-[#94A3B8] backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[#94A3B8]">Currently Editing Modpack:</span>
              <button
                type="button"
                onClick={onOpenActiveModpack}
                className={`cursor-pointer font-semibold transition-colors hover:text-[#F99EFF] hover:underline ${
                  activeTab === 'modpack' ? 'text-[#F99EFF]' : 'text-[#F8FAFC]'
                }`}
              >
                {activeModpackTitle || activeModpackId}
              </button>
            </div>
            {activeTab !== 'modpack' && (
              <button
                type="button"
                onClick={onOpenActiveModpack}
                className="cursor-pointer rounded-xl border border-[#24304A] bg-[#161D2F] px-3 py-1 text-xs font-medium text-[#F8FAFC] transition-all hover:border-[#F99EFF]"
              >
                Back to Modpack &rarr;
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
