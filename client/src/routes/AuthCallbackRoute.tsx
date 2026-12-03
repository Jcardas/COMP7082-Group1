import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getAuthCallbackError, isPasswordRecoveryCallback } from '../utils/authRedirect';

interface AuthCallbackRouteProps {
  /** Whether the current user has an active authenticated session. */
  isAuthenticated: boolean;
  /** Whether authentication / callback session exchange is still in progress. */
  isLoading: boolean;
  /** Whether the current auth session originated from a password recovery link. */
  isPasswordRecovery?: boolean;
}

/**
 * Handles Supabase OAuth, email confirmation, and password recovery redirects to `/auth/callback`.
 * Waits for session hydration before redirecting into the app or back to `/login`.
 */
export const AuthCallbackRoute: React.FC<AuthCallbackRouteProps> = ({
  isAuthenticated,
  isLoading,
  isPasswordRecovery = false,
}) => {
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0B0F19] text-[#94A3B8] flex items-center justify-center p-6 text-xs">
        <div className="flex items-center gap-3 rounded-2xl border border-[#24304A] bg-[#161D2F] px-5 py-3.5 shadow-2xl">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#00A9E9] border-t-transparent" />
          <span className="font-medium text-[#F8FAFC]">Completing sign-in...</span>
        </div>
      </div>
    );
  }

  if (isAuthenticated) {
    const recoveryFlow =
      isPasswordRecovery || isPasswordRecoveryCallback(location.search, location.hash);
    return <Navigate to={recoveryFlow ? '/profile' : '/'} replace />;
  }

  const authError = getAuthCallbackError(location.search, location.hash);
  return (
    <Navigate
      to="/login"
      replace
      state={authError ? { authError } : undefined}
    />
  );
};
