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
      <div className="min-h-screen bg-neutral-950 text-neutral-400 flex items-center justify-center text-xs">
        Loading session...
      </div>
    );
  }

  // Redirect unauthenticated users to the login page without pushing to browser history
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
