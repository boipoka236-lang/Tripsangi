import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import toast from 'react-hot-toast';

export interface RoomCategoryChoice {
  _id: string;
  name?: string;
  type?: string;
  price?: number;
}

export interface AddPhysicalRoomInput {
  categoryId: string;
  roomNumber: string;
  image: File | null;
}

interface AddPhysicalRoomFormProps {
  categories: RoomCategoryChoice[];
  saving: boolean;
  onSave: (input: AddPhysicalRoomInput) => Promise<void>;
  onCancel: () => void;
}

const acceptedImageTypes = ['image/jpeg', 'image/png', 'image/webp'];

export default function AddPhysicalRoomForm({ categories, saving, onSave, onCancel }: AddPhysicalRoomFormProps) {
  const [categoryId, setCategoryId] = useState(categories[0]?._id || '');
  const [roomNumber, setRoomNumber] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');

  useEffect(() => {
    if (!image) {
      setImagePreview('');
      return;
    }
    const previewUrl = URL.createObjectURL(image);
    setImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [image]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedRoomNumber = roomNumber.trim();
    if (!categoryId) return toast.error('Choose a room category.');
    if (!normalizedRoomNumber || normalizedRoomNumber.length > 30) return toast.error('Enter a room number of 1 to 30 characters.');
    if (image && (!acceptedImageTypes.includes(image.type) || image.size > 5 * 1024 * 1024)) {
      return toast.error('Choose a JPG, PNG or WebP image smaller than 5 MB.');
    }
    await onSave({ categoryId, roomNumber: normalizedRoomNumber, image });
  };

  return (
    <form onSubmit={(event) => void submit(event)} className='grid gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900 dark:bg-blue-950/20 sm:grid-cols-2'>
      <label className='text-sm font-medium'>
        Room category
        <select required value={categoryId} onChange={(event) => setCategoryId(event.target.value)} className='mt-1 w-full rounded-lg border bg-white p-2 dark:bg-gray-800'>
          <option value=''>Choose a category</option>
          {categories.map((category) => <option key={category._id} value={category._id}>{category.name || category.type || 'Room category'} · ₹{Number(category.price || 0).toLocaleString('en-IN')} / night</option>)}
        </select>
      </label>
      <label className='text-sm font-medium'>
        Room number
        <input required maxLength={30} value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} placeholder='e.g. 204' className='mt-1 w-full rounded-lg border bg-white p-2 dark:bg-gray-800' />
      </label>
      <label className='text-sm font-medium sm:col-span-2'>
        Room photo (optional)
        <input type='file' accept='image/jpeg,image/png,image/webp' onChange={(event) => {
          const file = event.target.files?.[0] || null;
          if (file && (!acceptedImageTypes.includes(file.type) || file.size > 5 * 1024 * 1024)) {
            toast.error('Choose a JPG, PNG or WebP image smaller than 5 MB.');
            event.target.value = '';
            return;
          }
          setImage(file);
        }} className='mt-1 block w-full rounded-lg border bg-white p-2 text-sm dark:bg-gray-800' />
      </label>
      {imagePreview && <img src={imagePreview} alt='Room photo preview' className='h-36 w-full rounded-lg object-cover sm:col-span-2' />}
      <div className='flex flex-wrap gap-2 sm:col-span-2'>
        <button type='submit' disabled={saving} className='rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50'>{saving ? 'Saving room…' : 'Save room'}</button>
        <button type='button' onClick={onCancel} className='rounded-lg border px-4 py-2 text-sm'>Cancel</button>
      </div>
    </form>
  );
}
