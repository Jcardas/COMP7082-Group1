import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

interface ProtectedRouteProps {
  isAuthenticated: boolean;
  isLoading?: boolean;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  isAuthenticated,
  isLoading,
  children,
}) => {
  const location = useLocation();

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

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};
