import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

/**
 * Props for the ProtectedRoute wrapper component.
 */
interface ProtectedRouteProps {
  /** Whether the current user has an active authenticated session. */
  isAuthenticated: boolean;
  /** Optional flag indicating that authentication state is still being resolved. */
  isLoading?: boolean;
  /** Protected route content to render when the user is authenticated. */
  children: React.ReactNode;
}

/**
 * Route guard component that restricts access to authenticated users.
 * Displays a loading screen while auth state initializes, and redirects
 * unauthenticated visitors to `/login` while preserving their intended destination.
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  isAuthenticated,
  isLoading,
  children,
}) => {
  // Capture the current location so the login flow can redirect back after sign-in
  const location = useLocation();

  // Wait for session hydration before deciding whether to redirect
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0B0F19] text-[#94A3B8] flex items-center justify-center p-6 text-xs">
        <div className="flex items-center gap-3 rounded-2xl border border-[#24304A] bg-[#161D2F] px-5 py-3.5 shadow-2xl">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#00A9E9] border-t-transparent" />
          <span className="font-medium text-[#F8FAFC]">Loading session...</span>
        </div>
      </div>
    );
  }

  // Redirect unauthenticated users to the login page without pushing to browser history
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
