import { useState, useEffect } from 'react';
import { Users, MapPin, Bus, Hotel, Building2, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { API_BASE } from '../../config/api';

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalSpots: 0,
    totalTransports: 0,
    totalHotels: 0,
    totalAgencies: 0,
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await axios.get(`${API_BASE}/api/admin/stats/overview`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          withCredentials: true,
        });
        if (response.data?.stats) {
          setStats(response.data.stats);
        }
      } catch (error) {
        console.error('Failed to fetch stats:', error);
      }
    };
    fetchStats();
  }, []);

  const statCards = [
    { title: 'Total Users', value: stats.totalUsers, icon: Users, color: 'bg-blue-500' },
    { title: 'Tourist Spots', value: stats.totalSpots, icon: MapPin, color: 'bg-green-500' },
    { title: 'Transports', value: stats.totalTransports, icon: Bus, color: 'bg-purple-500' },
    { title: 'Hotels', value: stats.totalHotels, icon: Hotel, color: 'bg-orange-500' },
    { title: 'Agencies', value: stats.totalAgencies, icon: Building2, color: 'bg-teal-500' },
  ];

  return (
    <div className='space-y-8'>
      <div className='flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4'>
        <h1 className='text-2xl font-bold text-gray-900 dark:text-white'>Dashboard Overview</h1>
        <Link
          to='/admin/nearest-hotels'
          className='inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold'
        >
          <Compass className='h-4 w-4' />
          Nearest Hotels Map
        </Link>
      </div>

      <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5'>
        {statCards.map((card) => (
          <div
            key={card.title}
            className='bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-5 hover:shadow-md transition-shadow'
          >
            <div className={`inline-flex p-3 rounded-lg ${card.color}`}>
              <card.icon className='h-6 w-6 text-white' />
            </div>
            <h3 className='text-sm font-semibold text-gray-600 dark:text-gray-400 mt-4'>
              {card.title}
            </h3>
            <p className='text-2xl font-bold text-gray-900 dark:text-white mt-1'>{card.value}</p>
          </div>
        ))}
      </div>

      <div className='grid grid-cols-1 md:grid-cols-3 gap-6'>
        <Link
          to='/admin/hotels'
          className='bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 hover:border-blue-500 transition'
        >
          <h3 className='font-bold text-gray-900 dark:text-white'>Manage Hotels</h3>
          <p className='text-sm text-gray-500 dark:text-gray-400 mt-1'>
            Add, edit, or remove hotel listings and coordinates.
          </p>
        </Link>
        <Link
          to='/admin/transports'
          className='bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 hover:border-blue-500 transition'
        >
          <h3 className='font-bold text-gray-900 dark:text-white'>Manage Transports</h3>
          <p className='text-sm text-gray-500 dark:text-gray-400 mt-1'>
            Update buses, trains, flights, and local transport routes.
          </p>
        </Link>
        <Link
          to='/admin/orders'
          className='bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 hover:border-blue-500 transition'
        >
          <h3 className='font-bold text-gray-900 dark:text-white'>Manage Orders</h3>
          <p className='text-sm text-gray-500 dark:text-gray-400 mt-1'>
            Review and approve hotel and transport bookings.
          </p>
        </Link>
      </div>
    </div>
  );
}
