import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { CarFront, CircleUserRound, Home, Landmark, Plus, Trash2 } from 'lucide-react';
import { API_BASE } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';
import PartnerDashboardNav from '../../components/PartnerDashboardNav';
import OwnerVerificationPage from '../../components/OwnerVerificationPage';

type Vehicle = { _id: string; name: string; vehicleType: string; registrationNumber?: string; fuelType: string; seats: number; costPerKm: number; currentLocation?: string; isAvailable: boolean };
const initialForm = { name: '', vehicleType: 'car', registrationNumber: '', fuelType: 'petrol', seats: '4', costPerKm: '7', currentLocation: '' };

export default function VehicleOwnerDashboard() {
  const { user, logout } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [form, setForm] = useState(initialForm);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');
  const token = localStorage.getItem('token');
  const getConfig = useCallback(() => ({ headers: { Authorization: `Bearer ${token}` }, withCredentials: true }), [token]);
  const loadVehicles = useCallback(async () => {
    try {
      const { data } = await axios.get<Vehicle[]>(`${API_BASE}/api/user-vehicles`, getConfig());
      setVehicles(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Could not load your vehicles. Please refresh and try again.');
    } finally { setLoading(false); }
  }, [getConfig]);

  useEffect(() => { void loadVehicles(); }, [loadVehicles]);

  const addVehicle = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await axios.post(`${API_BASE}/api/user-vehicles`, { ...form, seats: Number(form.seats), costPerKm: Number(form.costPerKm) }, getConfig());
      setForm(initialForm);
      setShowForm(false);
      toast.success('Vehicle added to your list.');
      await loadVehicles();
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not add vehicle.' : 'Could not add vehicle.');
    }
  };

  const toggleAvailability = async (vehicle: Vehicle) => {
    try {
      await axios.put(`${API_BASE}/api/user-vehicles/${vehicle._id}`, { isAvailable: !vehicle.isAvailable }, getConfig());
      await loadVehicles();
    } catch { toast.error('Could not update vehicle availability.'); }
  };

  const removeVehicle = async (vehicle: Vehicle) => {
    if (!window.confirm(`Remove ${vehicle.name} from your vehicle list?`)) return;
    try {
      await axios.delete(`${API_BASE}/api/user-vehicles/${vehicle._id}`, getConfig());
      toast.success('Vehicle removed.');
      await loadVehicles();
    } catch { toast.error('Could not remove vehicle.'); }
  };

  return <main className='min-h-screen bg-slate-50 pb-24 text-slate-900 dark:bg-gray-950 dark:text-white md:pl-64 md:pb-8'>
    <PartnerDashboardNav activeId={tab} onChange={setTab} primaryIds={['overview', 'vehicles', 'profile']} items={[
      { id: 'overview', label: 'Home', icon: <Home className='h-5 w-5' /> },
      { id: 'vehicles', label: 'My vehicles', icon: <CarFront className='h-5 w-5' /> },
      { id: 'profile', label: 'My account', icon: <CircleUserRound className='h-5 w-5' /> },
      { id: 'verification', label: 'Verification & payouts', icon: <Landmark className='h-5 w-5' /> },
    ]} />
    <div className='mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 md:px-8'>
      <header className='flex flex-wrap items-center justify-between gap-3'><div><p className='text-sm font-semibold text-blue-600'>Vehicle owner</p><h1 className='mt-1 text-3xl font-bold'>Hello, {user?.name}</h1><p className='mt-1 text-slate-500'>Keep your vehicle information up to date.</p></div><button onClick={logout} className='rounded-xl border bg-white px-4 py-2 text-sm dark:bg-gray-900'>Sign out</button></header>
      {tab === 'overview' && <section className='grid gap-4 sm:grid-cols-2'><article className='rounded-2xl border bg-white p-5 dark:bg-gray-900'><p className='text-sm text-slate-500'>Vehicles in your list</p><p className='mt-2 text-3xl font-bold'>{vehicles.length}</p><button onClick={() => { setTab('vehicles'); setShowForm(true); }} className='mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white'><Plus className='mr-1 inline h-4 w-4' />Add a vehicle</button></article><article className='rounded-2xl border bg-white p-5 text-sm leading-6 text-slate-600 dark:bg-gray-900 dark:text-gray-300'><h2 className='font-semibold text-slate-900 dark:text-white'>Getting started</h2><p className='mt-2'>Add your vehicle details and keep its availability current. Contact TripSangi support if you need help.</p></article></section>}
      {tab === 'vehicles' && <section className='space-y-4'><div className='flex items-center justify-between gap-3'><h2 className='text-xl font-bold'>My vehicles</h2><button onClick={() => setShowForm((value) => !value)} className='rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white'><Plus className='mr-1 inline h-4 w-4' />Add vehicle</button></div>
        {showForm && <form onSubmit={addVehicle} className='grid gap-3 rounded-2xl border bg-white p-4 dark:bg-gray-900 sm:grid-cols-2'><label className='text-sm font-medium'>Vehicle name<input required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder='e.g. City cab' className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm font-medium'>Type<select value={form.vehicleType} onChange={(event) => setForm({ ...form, vehicleType: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2'>{['car', 'bike', 'suv', 'scooter', 'ev', 'van', 'other'].map((type) => <option key={type}>{type}</option>)}</select></label><label className='text-sm font-medium'>Registration number<input value={form.registrationNumber} onChange={(event) => setForm({ ...form, registrationNumber: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm font-medium'>Fuel type<select value={form.fuelType} onChange={(event) => setForm({ ...form, fuelType: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2'>{['petrol', 'diesel', 'electric', 'cng', 'hybrid'].map((fuel) => <option key={fuel}>{fuel}</option>)}</select></label><label className='text-sm font-medium'>Seats<input type='number' min='1' value={form.seats} onChange={(event) => setForm({ ...form, seats: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm font-medium'>Cost per km (₹)<input type='number' min='0' step='0.5' value={form.costPerKm} onChange={(event) => setForm({ ...form, costPerKm: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><label className='text-sm font-medium sm:col-span-2'>Usual location<input value={form.currentLocation} onChange={(event) => setForm({ ...form, currentLocation: event.target.value })} className='mt-1 w-full rounded-lg border bg-transparent p-2' /></label><div className='flex gap-2 sm:col-span-2'><button className='rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white'>Save vehicle</button><button type='button' onClick={() => setShowForm(false)} className='rounded-xl border px-4 py-2'>Cancel</button></div></form>}
        {loading ? <p className='rounded-xl border bg-white p-6 text-center dark:bg-gray-900'>Loading your vehicles…</p> : vehicles.length === 0 ? <p className='rounded-xl border border-dashed p-8 text-center text-slate-500'>No vehicles added yet. Select “Add vehicle” to get started.</p> : <div className='grid gap-3 sm:grid-cols-2'>{vehicles.map((vehicle) => <article key={vehicle._id} className='rounded-2xl border bg-white p-4 dark:bg-gray-900'><div className='flex justify-between gap-2'><div><h3 className='font-semibold'>{vehicle.name}</h3><p className='text-sm capitalize text-slate-500'>{vehicle.vehicleType} · {vehicle.registrationNumber || 'No plate added'}</p></div><CarFront className='h-5 w-5 text-blue-600' /></div><p className='mt-3 text-sm text-slate-600 dark:text-gray-300'>{vehicle.seats} seats · ₹{vehicle.costPerKm}/km · {vehicle.currentLocation || 'Location not set'}</p><div className='mt-4 flex items-center justify-between'><button onClick={() => void toggleAvailability(vehicle)} className={`rounded-full px-3 py-1 text-xs font-semibold ${vehicle.isAvailable ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>{vehicle.isAvailable ? 'Available' : 'Not available'} · change</button><button onClick={() => void removeVehicle(vehicle)} aria-label={`Remove ${vehicle.name}`} className='rounded-lg p-2 text-rose-600 hover:bg-rose-50'><Trash2 className='h-4 w-4' /></button></div></article>)}</div>}
      </section>}
      {tab === 'profile' && <section className='max-w-xl rounded-2xl border bg-white p-5 dark:bg-gray-900'><h2 className='text-xl font-bold'>My account</h2><p className='mt-3'>{user?.name}</p><p className='text-sm text-slate-500'>{user?.email}</p><button onClick={logout} className='mt-5 rounded-xl border px-4 py-2 text-sm'>Sign out</button></section>}
      {tab === 'verification' && <OwnerVerificationPage ownerKind='vehicle' />}
    </div>
  </main>;
}
