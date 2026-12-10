import { useState } from 'react';
import { Outlet, Navigate, NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  LayoutDashboard,
  MapPin,
  Hotel,
  Bus,
  Camera,
  LogOut,
  Compass,
  ShoppingBag,
  ShieldAlert,
  Menu,
  X,
} from 'lucide-react';

export default function AdminLayout() {
  const { user, logout, loading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading) {
    return (
      <div className='flex items-center justify-center min-h-screen bg-gray-100 dark:bg-gray-900'>
        <div className='animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600' />
      </div>
    );
  }

  /* 🔒 Protect admin routes */
  if (!user || !['admin', 'hotel_owner', 'superadmin'].includes(user.role)) {
    return <Navigate to='/login' replace />;
  }

  // The admin dashboard has admin-only statistics. Hotel owners start in the
  // hotel list, where the API returns only hotels assigned to their account.
  if (user.role === 'hotel_owner' && window.location.pathname === '/admin') {
    return <Navigate to='/admin/hotels' replace />;
  }

  const sidebarContent = (
    <>
      <div className='p-6 text-xl font-bold border-b border-gray-700 flex items-center justify-between'>
        <span>Admin Panel</span>
        <button
          onClick={() => setSidebarOpen(false)}
          className='md:hidden p-1 text-gray-300 hover:text-white'
          aria-label='Close sidebar'
        >
          <X className='h-5 w-5' />
        </button>
      </div>

      <nav className='flex-1 p-4 space-y-2 overflow-y-auto'>
        {user.role !== 'hotel_owner' && (
          <AdminLink to='/admin/dashboard' icon={<LayoutDashboard />} onClick={() => setSidebarOpen(false)}>
            Dashboard
          </AdminLink>
        )}

        {user.role !== 'hotel_owner' && (
          <AdminLink to='/admin/locations' icon={<MapPin />} onClick={() => setSidebarOpen(false)}>
            Locations
          </AdminLink>
        )}

        <AdminLink to='/admin/hotels' icon={<Hotel />} onClick={() => setSidebarOpen(false)}>
          Hotels
        </AdminLink>

        {user.role !== 'hotel_owner' && (
          <AdminLink to='/admin/transports' icon={<Bus />} onClick={() => setSidebarOpen(false)}>
            Transports
          </AdminLink>
        )}

        {user.role !== 'hotel_owner' && (
          <AdminLink to='/admin/tourist-spots' icon={<Camera />} onClick={() => setSidebarOpen(false)}>
            Tourist Spots
          </AdminLink>
        )}

        {user.role !== 'hotel_owner' && (
          <AdminLink to='/admin/orders' icon={<ShoppingBag />} onClick={() => setSidebarOpen(false)}>
            Orders
          </AdminLink>
        )}

        {user.role !== 'hotel_owner' && (
          <AdminLink to='/admin/nearest-hotels' icon={<Compass />} onClick={() => setSidebarOpen(false)}>
            Nearest Hotels
          </AdminLink>
        )}

        {user.role === 'superadmin' && (
          <AdminLink to='/superadmin' icon={<ShieldAlert />} onClick={() => setSidebarOpen(false)}>
            Super Admin
          </AdminLink>
        )}
      </nav>

      {/* ---------- FOOTER ---------- */}
      <button
        onClick={logout}
        className='flex items-center gap-3 px-6 py-4 bg-red-600 hover:bg-red-700 transition'
      >
        <LogOut />
        Logout
      </button>
    </>
  );

  return (
    <div className='min-h-screen flex flex-col md:flex-row bg-gray-100 dark:bg-gray-900'>
      {/* Mobile Header */}
      <div className='md:hidden flex items-center justify-between bg-gray-900 text-white px-4 py-3 border-b border-gray-700'>
        <span className='font-bold text-lg'>Admin Panel</span>
        <button
          onClick={() => setSidebarOpen(true)}
          className='p-2 rounded-lg hover:bg-gray-800'
          aria-label='Open menu'
        >
          <Menu className='h-6 w-6' />
        </button>
      </div>

      {/* Desktop Sidebar */}
      <aside className='hidden md:flex w-64 bg-gray-900 text-white flex-col shrink-0'>
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className='fixed inset-0 z-50 md:hidden flex'>
          <div className='fixed inset-0 bg-black/50' onClick={() => setSidebarOpen(false)} />
          <aside className='relative w-64 max-w-[80vw] bg-gray-900 text-white flex flex-col h-full z-10'>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* ---------- CONTENT ---------- */}
      <main className='flex-1 p-4 md:p-8 overflow-x-hidden overflow-y-auto'>
        <Outlet />
      </main>
    </div>
  );
}

/* ---------- Sidebar Link ---------- */

function AdminLink({
  to,
  icon,
  children,
  onClick,
}: {
  to: string;
  icon: JSX.Element;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 px-4 py-3 rounded-lg transition
        ${isActive ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-800'}`
      }
    >
      {icon}
      {children}
    </NavLink>
  );
}
