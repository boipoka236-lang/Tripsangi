import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { MapPin, Car, Hotel, Route, Menu, X, Sun, Moon, Compass, Shield, Building2, UserRound, Sparkles, X as CloseIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';

export default function Navbar() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);

  const profilePath = user?.role === 'hotel_owner' ? '/hotel-owner/dashboard/home'
    : user?.role === 'hotel_manager' ? '/hotel-manager'
      : user?.role === 'vehicle_owner' ? '/vehicle-owner/dashboard'
        : user?.role === 'admin' || user?.role === 'superadmin' ? '/admin' : '/login';

  const mobileItems = [
    { to: '/locations', label: 'Destinations', shortLabel: 'Explore', icon: MapPin },
    { to: '/transport', label: 'Transport', shortLabel: 'Transport', icon: Car },
    { to: '/hotels', label: 'Hotels', shortLabel: 'Hotels', icon: Hotel },
    { to: '/nearest-hotels', label: 'Nearest Hotels', shortLabel: 'Nearby', icon: Compass },
    { to: '/route-planning', label: 'Route Planning', shortLabel: 'Routes', icon: Route },
    { to: profilePath, label: 'Profile', shortLabel: 'Profile', icon: UserRound },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
    <nav className='bg-white dark:bg-gray-800 shadow-sm border-b border-gray-200 dark:border-gray-700'>
      <div className='max-w-7xl mx-auto px-4'>
        <div className='flex items-center justify-between h-16'>
          <div className='flex items-center gap-4'>
            <Link to='/' className='flex items-center gap-3'>
              <div className='w-10 h-10 rounded-full overflow-hidden flex items-center justify-center bg-white dark:bg-gray-700'>
                {!logoError ? (
                  <img
                    src='/uploads/admin/logo.png'
                    alt='TripSangi'
                    className='w-full h-full object-cover'
                    onError={() => setLogoError(true)}
                  />
                ) : (
                  <div className='w-full h-full flex items-center justify-center bg-blue-600 text-white font-bold'>
                    TS
                  </div>
                )}
              </div>

              <span className='text-xl font-extrabold tracking-tight text-gray-900 dark:text-white'>
                TripSangi
              </span>
            </Link>

            <div className='hidden xl:flex items-center space-x-2 2xl:space-x-4'>
              <Link
                to='/locations'
                className='flex items-center px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                <MapPin className='h-5 w-5 mr-2' />
                <span>Destinations</span>
              </Link>
              <Link
                to='/transport'
                className='flex items-center px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                <Car className='h-5 w-5 mr-2' />
                <span>Transport</span>
              </Link>
              <Link
                to='/hotels'
                className='flex items-center px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                <Hotel className='h-5 w-5 mr-2' />
                <span>Hotels</span>
              </Link>
              <Link
                to='/nearest-hotels'
                className='flex items-center px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                <Compass className='h-5 w-5 mr-2' />
                <span>Nearest Hotels</span>
              </Link>
              <Link
                to='/route-planning'
                className='flex items-center px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                <Route className='h-5 w-5 mr-2' />
                <span>Route Planning</span>
              </Link>
              {user?.role === 'hotel_manager' && (
                <Link
                  to='/hotel-manager'
                  className='flex items-center px-3 py-2 rounded-md bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 font-medium'
                >
                  <Building2 className='h-4 w-4 mr-1.5' />
                  <span>Manager Portal</span>
                </Link>
              )}
              {user?.role === 'hotel_owner' && <Link to='/hotel-owner/dashboard/home' className='flex items-center px-3 py-2 rounded-md text-indigo-700 dark:text-indigo-300 font-medium'><Building2 className='h-4 w-4 mr-1.5' /><span>Hotel Owner</span></Link>}
              {user?.role === 'vehicle_owner' && <Link to='/vehicle-owner/dashboard' className='flex items-center px-3 py-2 rounded-md text-indigo-700 dark:text-indigo-300 font-medium'><Car className='h-4 w-4 mr-1.5' /><span>Vehicle Owner</span></Link>}
              {user?.role === 'superadmin' && (
                <Link
                  to='/superadmin'
                  className='flex items-center px-3 py-2 rounded-md bg-purple-600 text-white font-medium text-sm'
                >
                  <Shield className='h-4 w-4 mr-1.5' />
                  <span>Super Admin</span>
                </Link>
              )}
              {(user?.role === 'admin' || user?.role === 'hotel_owner' || user?.role === 'superadmin') && (
                <Link
                  to='/admin'
                  className='flex items-center px-3 py-2 rounded-md bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-medium'
                >
                  <Shield className='h-4 w-4 mr-1.5' />
                  <span>Admin Panel</span>
                </Link>
              )}
            </div>
          </div>

          <div className='flex items-center gap-2 sm:gap-4'>
            <div className='hidden xl:flex items-center space-x-3'>
              <button
                onClick={toggleTheme}
                aria-label='Toggle theme'
                className='p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors'
              >
                {theme === 'dark' ? (
                  <Sun className='h-5 w-5 text-yellow-400' />
                ) : (
                  <Moon className='h-5 w-5 text-gray-600' />
                )}
              </button>

              {user ? (
                <>
                  <span className='text-gray-700 dark:text-gray-300'>Hi, {user.name}</span>
                  <button
                    onClick={handleLogout}
                    className='px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors'
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to='/login'
                    className='px-3 py-2 rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors'
                  >
                    Login
                  </Link>
                  <Link
                    to='/signup'
                    className='px-3 py-2 rounded-md bg-blue-600 dark:bg-blue-700 text-white hover:bg-blue-700 dark:hover:bg-blue-800 transition-colors'
                  >
                    Register
                  </Link>
                </>
              )}
            </div>

            <button
              className='xl:hidden p-2 rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              onClick={() => setOpen((s) => !s)}
              aria-expanded={open}
              aria-label='Toggle menu'
            >
              {open ? <X className='h-6 w-6' /> : <Menu className='h-6 w-6' />}
            </button>
          </div>
        </div>

        {open && (
          <div className='xl:hidden mt-2 pb-4 border-t border-gray-200 dark:border-gray-700'>
            <div className='flex flex-col space-y-2'>
              <div className='flex items-center justify-between'>
                <div>
                  <Link
                    to='/'
                    onClick={() => setOpen(false)}
                    className='px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
                  >
                    Home
                  </Link>
                </div>
                <button
                  onClick={toggleTheme}
                  aria-label='Toggle theme'
                  className='p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors'
                >
                  {theme === 'dark' ? (
                    <Sun className='h-5 w-5 text-yellow-400' />
                  ) : (
                    <Moon className='h-5 w-5 text-gray-600' />
                  )}
                </button>
              </div>

              <Link
                to='/locations'
                onClick={() => setOpen(false)}
                className='px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                Locations
              </Link>
              <Link
                to='/transport'
                onClick={() => setOpen(false)}
                className='px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                Transport
              </Link>
              <Link
                to='/hotels'
                onClick={() => setOpen(false)}
                className='px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                Hotels
              </Link>
              <Link
                to='/nearest-hotels'
                onClick={() => setOpen(false)}
                className='px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                Nearest Hotels
              </Link>
              <Link
                to='/route-planning'
                onClick={() => setOpen(false)}
                className='px-3 py-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400'
              >
                Route Planning
              </Link>
              {user?.role === 'hotel_manager' && (
                <Link
                  to='/hotel-manager'
                  onClick={() => setOpen(false)}
                  className='px-3 py-2 rounded-md text-indigo-600 dark:text-indigo-400 font-medium'
                >
                  Manager Portal
                </Link>
              )}
              {user?.role === 'hotel_owner' && (
                <Link to='/hotel-owner/dashboard/home' onClick={() => setOpen(false)} className='px-3 py-2 rounded-md text-indigo-600 dark:text-indigo-400 font-medium'>Hotel owner portal</Link>
              )}
              {user?.role === 'vehicle_owner' && (
                <Link to='/vehicle-owner/dashboard' onClick={() => setOpen(false)} className='px-3 py-2 rounded-md text-indigo-600 dark:text-indigo-400 font-medium'>Vehicle owner portal</Link>
              )}
              {user?.role === 'superadmin' && (
                <Link
                  to='/superadmin'
                  onClick={() => setOpen(false)}
                  className='flex items-center px-3 py-2 rounded-md bg-purple-600 text-white font-medium text-sm'
                >
                  <Shield className='h-4 w-4 mr-1.5' />
                  <span>Super Admin</span>
                </Link>
              )}
              {(user?.role === 'admin' || user?.role === 'hotel_owner' || user?.role === 'superadmin') && (
                <Link
                  to='/admin'
                  onClick={() => setOpen(false)}
                  className='px-3 py-2 rounded-md text-purple-600 dark:text-purple-400 font-medium'
                >
                  Admin Panel
                </Link>
              )}
              {user ? (
                <button
                  onClick={() => {
                    setOpen(false);
                    handleLogout();
                  }}
                  className='mt-2 px-3 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors'
                >
                  Logout
                </button>
              ) : (
                <div className='mt-2 flex gap-2'>
                  <Link
                    to='/login'
                    onClick={() => setOpen(false)}
                    className='px-3 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors'
                  >
                    Login
                  </Link>
                  <Link
                    to='/signup'
                    onClick={() => setOpen(false)}
                    className='px-3 py-2 bg-blue-600 dark:bg-blue-700 text-white rounded-md hover:bg-blue-700 dark:hover:bg-blue-800 transition-colors'
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
    <nav className='mobile-bottom-nav' aria-label='Primary navigation'>
      <div className='mobile-nav-items'>
        {mobileItems.map(({ to, label, shortLabel, icon: Icon }) => (
          <NavLink key={label} to={to} className={({ isActive }) => `mobile-nav-link${isActive ? ' is-active' : ''}`} aria-label={label}>
            <Icon aria-hidden='true' /> <span>{shortLabel}</span>
          </NavLink>
        ))}
      </div>
      <button className='mobile-explore-fab' onClick={() => setExploreOpen(true)} aria-label='Open Explore menu' aria-expanded={exploreOpen}>
        <Sparkles aria-hidden='true' />
      </button>
    </nav>
    {exploreOpen && <div className='explore-sheet-backdrop' onClick={() => setExploreOpen(false)}>
      <section className='explore-sheet' role='dialog' aria-modal='true' aria-labelledby='explore-sheet-title' onClick={(event) => event.stopPropagation()}>
        <div className='explore-sheet-heading'><div><span className='explore-eyebrow'>TRIPSANGI</span><h2 id='explore-sheet-title'>Where to next?</h2></div><button className='explore-close' onClick={() => setExploreOpen(false)} aria-label='Close Explore menu'><CloseIcon /></button></div>
        <div className='explore-sheet-links'>
          {[
            { to: '/locations', label: 'Explore Destinations', icon: MapPin },
            { to: '/transport', label: 'Find Transport', icon: Car },
            { to: '/hotels', label: 'Discover Hotels', icon: Hotel },
            { to: '/nearest-hotels', label: 'Find Nearby Hotels', icon: Compass },
            { to: '/route-planning', label: 'Plan a Route', icon: Route },
            { to: profilePath, label: 'My Profile', icon: UserRound },
          ].map(({ to, label, icon: Icon }) => <Link key={label} to={to} onClick={() => setExploreOpen(false)}><Icon aria-hidden='true' /><span>{label}</span><span aria-hidden='true'>›</span></Link>)}
        </div>
      </section>
    </div>}
    </>
  );
}
