import { useState } from 'react';
import type { FormEvent } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { useSearchParams } from 'react-router-dom';
import { API_BASE } from '../../config/api';

export default function AcceptManagerInvitation() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const accept = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await axios.post<{ token: string }> (`${API_BASE}/api/hotel-owner/invitations/accept`, { token, name, password });
      localStorage.setItem('token', response.data.token);
      window.location.assign('/hotel-manager/dashboard');
    } catch (error) {
      toast.error(axios.isAxiosError<{ message?: string }>(error) ? error.response?.data?.message || 'Could not accept this invitation.' : 'Could not accept this invitation.');
    } finally {
      setLoading(false);
    }
  };

  return <main className='flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 dark:bg-gray-950'><form onSubmit={accept} className='w-full max-w-lg space-y-4 rounded-3xl border bg-white p-7 shadow-sm dark:bg-gray-900'>
    <p className='text-sm font-semibold text-blue-600'>TripSangi hotel team</p><h1 className='text-2xl font-bold'>Accept manager invitation</h1>
    {!token && <p role='alert' className='rounded-lg bg-red-50 p-3 text-sm text-red-700'>This link is missing its invitation token.</p>}
    <p className='text-sm text-slate-500'>Use the email address that received this invite. If you already have a TripSangi account, enter its password to link it.</p>
    <label className='block text-sm'>Full name<input value={name} onChange={(event) => setName(event.target.value)} autoComplete='name' className='mt-1 w-full rounded-lg border bg-transparent px-3 py-2' /></label>
    <label className='block text-sm'>Create or confirm your password<input type='password' required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete='new-password' className='mt-1 w-full rounded-lg border bg-transparent px-3 py-2' /></label>
    <button disabled={!token || loading} className='w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white disabled:opacity-50'>{loading ? 'Accepting invitation…' : 'Accept and open manager dashboard'}</button>
  </form></main>;
}
