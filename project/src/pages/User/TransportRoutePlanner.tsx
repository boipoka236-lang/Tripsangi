import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet';
import { ArrowDown, ArrowUp, MapPin, Plus, Route, Trash2 } from 'lucide-react';

interface PlaceSuggestion {
  label: string;
  lat: number;
  lng: number;
}

interface RoutePlace {
  id: string;
  label: string;
  point: PlaceSuggestion | null;
}

interface RouteResult {
  distanceKm: number;
  durationMinutes: number;
  geometry: [number, number][];
}

const makePlace = (): RoutePlace => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  label: '',
  point: null,
});

function PlaceInput({
  place,
  index,
  onChange,
}: {
  place: RoutePlace;
  index: number;
  onChange: (place: RoutePlace) => void;
}) {
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const query = place.label.trim();
    if (place.point || query.length < 3) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error('Location search failed');
        const data: unknown = await response.json();
        const features =
          typeof data === 'object' && data !== null && 'features' in data && Array.isArray(data.features)
            ? data.features
            : [];
        setSuggestions(
          features.flatMap((feature): PlaceSuggestion[] => {
            if (typeof feature !== 'object' || feature === null || !('geometry' in feature)) return [];
            const geometry = feature.geometry;
            if (
              typeof geometry !== 'object' ||
              geometry === null ||
              !('coordinates' in geometry) ||
              !Array.isArray(geometry.coordinates) ||
              typeof geometry.coordinates[0] !== 'number' ||
              typeof geometry.coordinates[1] !== 'number'
            ) {
              return [];
            }
            const properties = 'properties' in feature ? feature.properties : null;
            const parts =
              typeof properties === 'object' && properties !== null
                ? ['name', 'city', 'state', 'country'].flatMap((key) => {
                    const value = key in properties ? properties[key] : null;
                    return typeof value === 'string' && value ? [value] : [];
                  })
                : [];
            return parts.length
              ? [{ label: [...new Set(parts)].join(', '), lng: geometry.coordinates[0], lat: geometry.coordinates[1] }]
              : [];
          }),
        );
      } catch {
        if (!controller.signal.aborted) setSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [place.label, place.point]);

  const choose = (suggestion: PlaceSuggestion) => {
    onChange({ ...place, label: suggestion.label, point: suggestion });
    setSuggestions([]);
  };

  return (
    <div className='relative min-w-0'>
      <label className='mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300'>
        {index === 0 ? 'Start' : index === -1 ? 'Destination' : `Stop ${index}`}
      </label>
      <div className='relative'>
        <MapPin className='absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400' />
        <input
          value={place.label}
          onChange={(event) => onChange({ ...place, label: event.target.value, point: null })}
          placeholder='Search a city or address'
          autoComplete='off'
          className='w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-3 text-sm text-gray-900 outline-none focus:border-blue-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white'
          aria-label={index === 0 ? 'Route starting location' : index === -1 ? 'Route destination' : `Route stop ${index}`}
        />
      </div>
      {searching && <p className='mt-1 text-xs text-gray-500'>Searching places…</p>}
      {suggestions.length > 0 && (
        <ul className='absolute z-[1000] mt-1 max-h-52 w-full overflow-auto rounded-xl border border-gray-200 bg-white shadow-lg dark:border-gray-700 dark:bg-gray-800'>
          {suggestions.map((suggestion) => (
            <li key={`${suggestion.lat}-${suggestion.lng}`}>
              <button
                type='button'
                onClick={() => choose(suggestion)}
                className='w-full px-3 py-2 text-left text-sm text-gray-800 hover:bg-blue-50 dark:text-gray-100 dark:hover:bg-gray-700'
              >
                {suggestion.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function TransportRoutePlanner() {
  const [places, setPlaces] = useState<RoutePlace[]>([makePlace(), makePlace()]);
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const routeKey = useMemo(
    () => places.map((place) => (place.point ? `${place.point.lng},${place.point.lat}` : '')).join(';'),
    [places],
  );

  useEffect(() => {
    const coordinateParts = routeKey.split(';');
    const points = coordinateParts.flatMap((part): PlaceSuggestion[] => {
      const [longitude, latitude] = part.split(',').map(Number);
      return part && Number.isFinite(longitude) && Number.isFinite(latitude)
        ? [{ label: '', lng: longitude, lat: latitude }]
        : [];
    });
    if (points.length !== coordinateParts.length || points.length < 2) {
      setRoute(null);
      setError('Select each location from the suggestions to calculate the route.');
      return;
    }

    const controller = new AbortController();
    const loadRoute = async () => {
      setLoading(true);
      setError('');
      try {
        const coordinates = points.map((point) => `${point.lng},${point.lat}`).join(';');
        const response = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false`,
          { signal: controller.signal },
        );
        if (!response.ok) throw new Error('Route service unavailable');
        const data: unknown = await response.json();
        if (
          typeof data !== 'object' ||
          data === null ||
          !('routes' in data) ||
          !Array.isArray(data.routes) ||
          !data.routes[0] ||
          typeof data.routes[0] !== 'object' ||
          !('distance' in data.routes[0]) ||
          !('duration' in data.routes[0]) ||
          !('geometry' in data.routes[0]) ||
          typeof data.routes[0].distance !== 'number' ||
          typeof data.routes[0].duration !== 'number' ||
          typeof data.routes[0].geometry !== 'object' ||
          data.routes[0].geometry === null ||
          !('coordinates' in data.routes[0].geometry) ||
          !Array.isArray(data.routes[0].geometry.coordinates)
        ) {
          throw new Error('No route found for the selected locations');
        }
        const geometry = data.routes[0].geometry.coordinates.flatMap((coordinate: unknown): [number, number][] =>
          Array.isArray(coordinate) && typeof coordinate[0] === 'number' && typeof coordinate[1] === 'number'
            ? [[coordinate[1], coordinate[0]]]
            : [],
        );
        if (!controller.signal.aborted) {
          setRoute({
            distanceKm: data.routes[0].distance / 1000,
            durationMinutes: Math.round(data.routes[0].duration / 60),
            geometry,
          });
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setRoute(null);
          setError(loadError instanceof Error ? loadError.message : 'Route could not be calculated');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadRoute();
    return () => controller.abort();
    // routeKey captures the coordinates in the ordered route.
  }, [routeKey]);

  const updatePlace = (index: number, place: RoutePlace) => {
    setPlaces((current) => current.map((item, itemIndex) => (itemIndex === index ? place : item)));
  };

  const moveStop = (index: number, direction: -1 | 1) => {
    setPlaces((current) => {
      const target = index + direction;
      if (index <= 0 || index >= current.length - 1 || target <= 0 || target >= current.length - 1) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const middlePoints = places.slice(1, -1);
  const selectedPoints = places.flatMap((place) => (place.point ? [place.point] : []));

  return (
    <section className='space-y-5 rounded-2xl border border-gray-100 bg-white p-5 shadow-lg dark:border-gray-800 dark:bg-[#061122]'>
      <div className='flex flex-wrap items-start justify-between gap-3'>
        <div>
          <h2 className='flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-white'>
            <Route className='h-5 w-5 text-blue-600' /> Multi-stop route planner
          </h2>
          <p className='mt-1 text-sm text-gray-500 dark:text-gray-400'>Choose locations to view road distance and estimated drive time.</p>
        </div>
        <button
          type='button'
          onClick={() => setPlaces((current) => [...current.slice(0, -1), makePlace(), current[current.length - 1]])}
          className='inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700'
        >
          <Plus className='h-4 w-4' /> Add stop
        </button>
      </div>

      <div className='space-y-3'>
        {places.map((place, index) => (
          <div key={place.id} className='grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]'>
            <PlaceInput
              place={place}
              index={index === places.length - 1 ? -1 : index === 0 ? 0 : index}
              onChange={(updated) => updatePlace(index, updated)}
            />
            {index > 0 && index < places.length - 1 ? (
              <div className='flex items-center justify-end gap-1'>
                <button type='button' aria-label='Move stop up' disabled={index <= 1} onClick={() => moveStop(index, -1)} className='rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700'>
                  <ArrowUp className='h-4 w-4' />
                </button>
                <button type='button' aria-label='Move stop down' disabled={index >= places.length - 2} onClick={() => moveStop(index, 1)} className='rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-gray-700'>
                  <ArrowDown className='h-4 w-4' />
                </button>
                <button type='button' aria-label='Remove stop' onClick={() => setPlaces((current) => current.filter((_, i) => i !== index))} className='rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950'>
                  <Trash2 className='h-4 w-4' />
                </button>
              </div>
            ) : <span />}
          </div>
        ))}
      </div>

      {error && <p role='status' className='text-sm text-gray-500 dark:text-gray-400'>{error}</p>}
      {loading && <p role='status' className='text-sm text-blue-600'>Calculating route…</p>}
      {route && (
        <div className='flex flex-wrap gap-x-6 gap-y-2 rounded-xl bg-blue-50 p-3 text-sm dark:bg-blue-950/40'>
          {middlePoints.length > 0 && <span>{middlePoints.length} intermediate stop{middlePoints.length === 1 ? '' : 's'}</span>}
          <span><strong>{route.distanceKm.toFixed(1)} km</strong> total road distance</span>
          <span><strong>{Math.floor(route.durationMinutes / 60)}h {route.durationMinutes % 60}m</strong> estimated driving time</span>
        </div>
      )}

      {selectedPoints.length > 0 && (
        <div className='h-72 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700'>
          <MapContainer
            key={selectedPoints.map((point) => `${point.lat},${point.lng}`).join('|')}
            bounds={selectedPoints.map((point) => [point.lat, point.lng] as [number, number])}
            scrollWheelZoom={false}
            className='h-full w-full'
          >
            <TileLayer attribution='&copy; OpenStreetMap contributors' url='https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png' />
            {selectedPoints.map((point, index) => (
              <Marker key={`${point.lat}-${point.lng}-${index}`} position={[point.lat, point.lng]}>
                <Popup>{places[index]?.label ?? point.label}</Popup>
              </Marker>
            ))}
            {route && route.geometry.length > 1 && <Polyline positions={route.geometry} pathOptions={{ color: '#2563eb', weight: 5 }} />}
          </MapContainer>
        </div>
      )}

      {places.every((place) => place.point) && (
        <a
          href={`https://www.google.com/maps/dir/${places.map((place) => `${place.point?.lat},${place.point?.lng}`).join('/')}`}
          target='_blank'
          rel='noreferrer'
          className='inline-flex text-sm font-semibold text-blue-600 hover:underline'
        >
          Open this route in Google Maps
        </a>
      )}
    </section>
  );
}
