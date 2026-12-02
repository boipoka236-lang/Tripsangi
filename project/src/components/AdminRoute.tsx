import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const AdminRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className='flex items-center justify-center min-h-screen'>Loading...</div>;
  }

  if (!user || !['admin', 'superadmin'].includes(user.role)) {
    return <Navigate to='/login' replace />;
  }

  return <>{children}</>;
};

export default AdminRoute;
