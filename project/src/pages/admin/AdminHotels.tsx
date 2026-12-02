import { useEffect, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Plus, Edit, Trash2, X, Hotel } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

import { API_BASE } from '../../config/api';

export default function AdminHotels() {
  const token = localStorage.getItem('token');

  const authHeader = {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };

  const [hotels, setHotels] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    name: '',
    price: '',
    rating: '',
    image: '',
    location: '',
  });

  /* ================= FETCH ALL HOTELS ================= */

  const fetchHotels = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${API_BASE}/api/admin/hotels`, authHeader);
      setHotels(res.data);
    } catch (err) {
      toast.error('Failed to load hotels');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  /* ================= FETCH SINGLE HOTEL (EDIT) ================= */

  const fetchHotelById = async (hotelId) => {
    try {
      const res = await axios.get(`${API_BASE}/api/admin/hotels/${hotelId}`, authHeader);

      const h = res.data;

      setForm({
        name: h.name || '',
        price: h.price ?? '',
        rating: h.rating ?? '',
        image: h.image || (Array.isArray(h.images) ? h.images[0] : h.images) || '',
        location: (typeof h.location === 'object' ? h.location?._id : h.location) || '',
      });

      setEditingId(hotelId);
      setOpen(true);
    } catch {
      toast.error('Failed to load hotel details');
    }
  };

  /* ================= FETCH LOCATIONS ================= */

  const fetchLocations = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/locations`, authHeader);
      setLocations(res.data);
    } catch {
      toast.error('Failed to load locations');
    }
  };

  useEffect(() => {
    fetchHotels();
    fetchLocations();
  }, []);

  /* ================= SAVE ================= */

  const submit = async (e) => {
    e.preventDefault();

    const payload = {
      ...form,
      price: Number(form.price),
      rating: Number(form.rating),
    };

    try {
      if (editingId) {
        await axios.put(`${API_BASE}/api/admin/hotels/${editingId}`, payload, authHeader);
        toast.success('Hotel updated');
      } else {
        await axios.post(`${API_BASE}/api/admin/hotels`, payload, authHeader);
        toast.success('Hotel added');
      }

      closeModal();
      fetchHotels();
    } catch {
      toast.error('Save failed');
    }
  };

  /* ================= DELETE ================= */

  const removeHotel = async (id) => {
    if (!confirm('Delete this hotel?')) return;

    try {
      await axios.delete(`${API_BASE}/api/admin/hotels/${id}`, authHeader);
      toast.success('Hotel deleted');
      fetchHotels();
    } catch {
      toast.error('Delete failed');
    }
  };

  /* ================= MODAL ================= */

  const openAdd = () => {
    setEditingId(null);
    setForm({
      name: '',
      price: '',
      rating: '',
      image: '',
      location: '',
    });
    setOpen(true);
  };

  const closeModal = () => {
    setOpen(false);
    setEditingId(null);
  };

  if (loading) {
    return <p className='text-center mt-20'>Loading hotels…</p>;
  }

  return (
    <div className='p-6 space-y-6'>
      {/* HEADER */}
      <div className='flex justify-between items-center'>
        <h1 className='text-2xl font-bold flex items-center gap-2'>
          <Hotel /> Hotel Management
        </h1>
        <button
          onClick={openAdd}
          className='bg-blue-600 text-white px-4 py-2 rounded-lg flex gap-2'
        >
          <Plus /> Add Hotel
        </button>
      </div>

      {/* GRID */}
      <div className='grid grid-cols-1 md:grid-cols-3 gap-6'>
        {hotels.map((h) => (
          <motion.div
            key={h._id}
            whileHover={{ scale: 1.03 }}
            className='bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden'
          >
            <img src={h.image || '/hotel.jpg'} className='h-40 w-full object-cover' />
            <div className='p-4 space-y-2'>
              <h2 className='font-semibold text-lg'>{h.name}</h2>
              <p className='text-sm text-gray-500'>{h.location?.name}</p>

              <div className='flex justify-between'>
                <span>₹{h.price}</span>
                <span>⭐ {h.rating}</span>
              </div>

              <div className='flex gap-3 pt-2'>
                <button onClick={() => fetchHotelById(h._id)} className='text-blue-600'>
                  <Edit />
                </button>
                <button onClick={() => removeHotel(h._id)} className='text-red-600'>
                  <Trash2 />
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* MODAL */}
      <AnimatePresence>
        {open && (
          <motion.div
            className='fixed inset-0 bg-black/60 flex items-center justify-center z-50'
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.form
              onSubmit={submit}
              initial={{ scale: 0.9 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.9 }}
              className='bg-white dark:bg-gray-900 w-full max-w-lg p-6 rounded-xl space-y-4'
            >
              <div className='flex justify-between'>
                <h2 className='text-xl font-semibold'>{editingId ? 'Edit Hotel' : 'Add Hotel'}</h2>
                <button type='button' onClick={closeModal}>
                  <X />
                </button>
              </div>

              <input
                required
                placeholder='Hotel name'
                className='input'
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />

              <select
                required
                className='input'
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              >
                <option value=''>Select location</option>
                {locations.map((l) => (
                  <option key={l._id} value={l._id}>
                    {l.name}
                  </option>
                ))}
              </select>

              <input
                required
                type='number'
                placeholder='Price'
                className='input'
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
              />

              <input
                required
                type='number'
                min='1'
                max='5'
                placeholder='Rating'
                className='input'
                value={form.rating}
                onChange={(e) => setForm({ ...form, rating: e.target.value })}
              />

              <input
                required
                placeholder='Image URL'
                className='input'
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
              />

              <button className='bg-blue-600 text-white w-full py-2 rounded-lg'>
                {editingId ? 'Update Hotel' : 'Add Hotel'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
