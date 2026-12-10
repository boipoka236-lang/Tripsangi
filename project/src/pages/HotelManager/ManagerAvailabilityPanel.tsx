export interface AvailabilityDates {
  checkIn: string;
  checkOut: string;
  adults: string;
  children: string;
}

export interface AvailabilityResult {
  hotel: { id: string; name: string; location: string };
  summary: { total: number; available: number; booked: number; maintenance: number };
  categories: Array<{
    id: string;
    name: string;
    type: string;
    price: number;
    images: string[];
    total: number;
    available: number;
    booked: number;
    maintenance: number;
    rooms: Array<{
      id: string;
      roomNumber: string;
      status: string;
      available: boolean;
      image: string;
    }>;
  }>;
}

interface ManagerAvailabilityPanelProps {
  hotelCount: number;
  dates: AvailabilityDates;
  onDateChange: (field: keyof AvailabilityDates, value: string) => void;
  results: Record<string, AvailabilityResult>;
  loading: boolean;
  error: string;
  onSearch: () => void;
  expandedCategories: Record<string, boolean>;
  onToggleCategory: (categoryId: string) => void;
}

const summaryLabels = [
  ['total', 'Total rooms'],
  ['available', 'Available'],
  ['booked', 'Booked'],
  ['maintenance', 'Maintenance'],
] as const;

export default function ManagerAvailabilityPanel({
  hotelCount,
  dates,
  onDateChange,
  results,
  loading,
  error,
  onSearch,
  expandedCategories,
  onToggleCategory,
}: ManagerAvailabilityPanelProps) {
  const resultEntries = Object.entries(results);

  return (
    <section className='space-y-6' aria-labelledby='room-availability-title'>
      <div className='rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-indigo-900 p-5 text-white shadow-xl sm:p-8'>
        <p className='text-sm font-semibold text-blue-200'>ROOM AVAILABILITY</p>
        <h2 id='room-availability-title' className='mt-1 text-2xl font-bold sm:text-3xl'>
          Plan stays with confidence
        </h2>
        <p className='mt-2 text-sm text-slate-300'>
          Check live room inventory across your assigned hotels.
        </p>

        <div className='mt-6 grid gap-3 rounded-2xl bg-white p-4 text-slate-800 shadow-lg sm:grid-cols-2 lg:grid-cols-5'>
          <label className='text-xs font-semibold'>
            Check-in
            <input
              type='date'
              value={dates.checkIn}
              onChange={(event) => onDateChange('checkIn', event.target.value)}
              className='mt-1 min-h-11 w-full rounded-xl border p-3 text-sm'
            />
          </label>
          <label className='text-xs font-semibold'>
            Check-out
            <input
              type='date'
              min={dates.checkIn}
              value={dates.checkOut}
              onChange={(event) => onDateChange('checkOut', event.target.value)}
              className='mt-1 min-h-11 w-full rounded-xl border p-3 text-sm'
            />
          </label>
          <label className='text-xs font-semibold'>
            Adults
            <input
              type='number'
              min='1'
              value={dates.adults}
              onChange={(event) => onDateChange('adults', event.target.value)}
              className='mt-1 min-h-11 w-full rounded-xl border p-3 text-sm'
            />
          </label>
          <label className='text-xs font-semibold'>
            Children
            <input
              type='number'
              min='0'
              value={dates.children}
              onChange={(event) => onDateChange('children', event.target.value)}
              className='mt-1 min-h-11 w-full rounded-xl border p-3 text-sm'
            />
          </label>
          <button
            type='button'
            onClick={onSearch}
            disabled={loading || hotelCount === 0}
            className='min-h-11 self-end rounded-xl bg-blue-600 p-3 font-bold text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60'
          >
            {loading ? 'Checking…' : 'Search availability'}
          </button>
        </div>
      </div>

      {error && (
        <p role='alert' className='rounded-xl bg-red-50 p-4 text-sm text-red-700'>
          {error}
        </p>
      )}

      {hotelCount === 0 ? (
        <p className='rounded-2xl bg-white p-8 text-center text-slate-500'>
          No hotels are assigned to your account.
        </p>
      ) : resultEntries.length === 0 ? (
        <p className='rounded-2xl bg-white p-8 text-center text-slate-500'>
          Choose dates and search to view live room availability.
        </p>
      ) : (
        resultEntries.map(([hotelId, result]) => (
          <div key={hotelId} className='space-y-4'>
            <div>
              <h3 className='text-xl font-bold'>{result.hotel.name}</h3>
              <p className='text-sm text-slate-500'>
                {result.hotel.location} · {dates.checkIn} to {dates.checkOut}
              </p>
            </div>

            <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
              {summaryLabels.map(([key, label]) => (
                <article key={key} className='rounded-2xl bg-white p-4 shadow-sm'>
                  <p className='text-xs text-slate-500'>{label}</p>
                  <p className='mt-1 text-2xl font-bold'>{result.summary[key]}</p>
                </article>
              ))}
            </div>

            <div className='grid gap-5 xl:grid-cols-2'>
              {result.categories.map((category) => {
                const expanded = Boolean(expandedCategories[category.id]);
                const hasAvailability = category.available > 0;

                return (
                  <article
                    key={category.id}
                    className='min-w-0 overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200/70'
                  >
                    {category.images[0] && (
                      <img
                        src={category.images[0]}
                        alt={`${category.name} room`}
                        className='h-44 w-full object-cover sm:h-52'
                      />
                    )}
                    <div className='p-4 sm:p-5'>
                      <div className='flex flex-wrap items-start justify-between gap-3'>
                        <div className='min-w-0'>
                          <h4 className='break-words text-lg font-bold'>{category.name}</h4>
                          <p className='text-sm text-slate-500'>
                            {category.type} · ₹{category.price} / night
                          </p>
                        </div>
                        <span className={`h-fit shrink-0 rounded-full px-3 py-1 text-xs font-bold ${hasAvailability ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                          {hasAvailability ? 'Available' : 'Unavailable'}
                        </span>
                      </div>

                      <div className='mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4'>
                        {[
                          ['Total', category.total],
                          ['Available', category.available],
                          ['Booked', category.booked],
                          ['Maintenance', category.maintenance],
                        ].map(([label, value]) => (
                          <p key={String(label)} className='rounded-xl bg-slate-50 p-3'>
                            <span className='block text-xs text-slate-500'>{label}</span>
                            <b>{value}</b>
                          </p>
                        ))}
                      </div>

                      <button
                        type='button'
                        onClick={() => onToggleCategory(category.id)}
                        aria-expanded={expanded}
                        className='mt-4 min-h-11 rounded-lg font-semibold text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'
                      >
                        {expanded ? 'Hide rooms' : 'View physical rooms'} ({category.total})
                      </button>

                      {expanded && (
                        <div className='mt-3 space-y-2'>
                          {category.rooms.map((room) => (
                            <div
                              key={room.id}
                              className='flex min-w-0 flex-wrap items-center gap-3 rounded-xl border p-3 sm:flex-nowrap sm:justify-between'
                            >
                              {room.image && (
                                <img
                                  src={room.image}
                                  alt=''
                                  className='h-12 w-12 shrink-0 rounded-lg object-cover'
                                />
                              )}
                              <div className='min-w-0 flex-1'>
                                <p className='font-semibold'>Room {room.roomNumber}</p>
                                <p className='break-words text-xs capitalize text-slate-500'>
                                  {room.status.replace(/_/g, ' ')}
                                </p>
                              </div>
                              <span className={`text-xs font-bold ${room.available ? 'text-emerald-700' : 'text-slate-500'}`}>
                                {room.available ? 'Available' : 'Unavailable'}
                              </span>
                              {room.available && (
                                <span className='basis-full text-xs text-slate-400 sm:basis-auto'>
                                  Booking via customer page
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ))
      )}
    </section>
  );
}
