import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import type { UserRole } from '../contexts/AuthContext';

const PrivateRoute: React.FC<{ children: React.ReactNode; allowedRoles?: UserRole[] }> = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const roleHome = user.role === 'hotel_owner'
      ? '/hotel-owner/dashboard'
      : user.role === 'hotel_manager'
        ? '/hotel-manager/dashboard'
        : user.role === 'vehicle_owner'
          ? '/vehicle-owner/dashboard'
        : '/';
    return <Navigate to={roleHome} replace />;
  }

  return <>{children}</>;
};

export default PrivateRoute;
