import NearestHotelsSection from '../../components/NearestHotelsSection';

export default function NearestHotelsPage() {
  return (
    <div className='min-h-screen bg-gray-50 dark:bg-gray-900 py-10 px-4'>
      <div className='max-w-7xl mx-auto'>
        <NearestHotelsSection title='Nearest Hotels Around Your Current Location' />
      </div>
    </div>
  );
}
