// Shared geospatial utilities

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export const CITY_COORDS_FALLBACK = {
  kolkata: { lat: 22.5726, lng: 88.3639 },
  darjeeling: { lat: 27.041, lng: 88.2663 },
  siliguri: { lat: 26.7271, lng: 88.3953 },
  kalimpong: { lat: 27.0594, lng: 88.4695 },
  digha: { lat: 21.6266, lng: 87.5074 },
  puri: { lat: 19.8135, lng: 85.8312 },
  delhi: { lat: 28.6139, lng: 77.209 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  goa: { lat: 15.2993, lng: 74.124 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  manali: { lat: 32.2432, lng: 77.1892 },
  shimla: { lat: 31.1048, lng: 77.1734 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  gangtok: { lat: 27.3314, lng: 88.6138 },
  varanasi: { lat: 25.3176, lng: 82.9739 },
  kerala: { lat: 9.4981, lng: 76.3388 },
  alappuzha: { lat: 9.4981, lng: 76.3388 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  udaipur: { lat: 24.5854, lng: 73.7125 },
  rishikesh: { lat: 30.0869, lng: 78.2676 },
  agra: { lat: 27.1767, lng: 78.0081 },
};

export function resolveCoords(doc, locationMap = null) {
  if (
    doc?.coordinates &&
    typeof doc.coordinates.lat === 'number' &&
    typeof doc.coordinates.lng === 'number' &&
    !Number.isNaN(doc.coordinates.lat) &&
    !Number.isNaN(doc.coordinates.lng)
  ) {
    return doc.coordinates;
  }

  let locText = '';
  if (typeof doc?.location === 'string') {
    locText = doc.location.toLowerCase();
  } else if (doc?.location && locationMap) {
    const refLoc = locationMap.get(String(doc.location));
    if (refLoc) {
      if (refLoc.coordinates?.lat != null && refLoc.coordinates?.lng != null) {
        return refLoc.coordinates;
      }
      locText = `${refLoc.city || ''} ${refLoc.name || ''}`.toLowerCase();
    }
  }

  if (!locText) {
    locText = `${doc?.city || ''} ${doc?.name || ''}`.toLowerCase();
  }

  for (const [city, coords] of Object.entries(CITY_COORDS_FALLBACK)) {
    if (locText.includes(city)) return coords;
  }
  return null;
}
