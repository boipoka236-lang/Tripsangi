import express from 'express';
import Hotel from '../../models/hotel.js';
import TouristSpot from '../../models/TouristSpot.js';
import Transport from '../../models/transport.js';
import Location from '../../models/Location.js';
import { haversineKm, resolveCoords } from '../../utils/geo.js';

const router = express.Router();

/**
 * POST /api/ai/plan-route
 * Calculates an actual itemized budget & day-by-day itinerary using real DB hotels, transports, and distances.
 */
router.post('/plan-route', async (req, res) => {
  try {
    const {
      destinations = [],
      days = 3,
      travelers = 1,
      targetBudget = 10000,
    } = req.body;

    const cleanDestinations = Array.isArray(destinations)
      ? destinations.map((d) => String(d).trim()).filter(Boolean)
      : [];

    if (cleanDestinations.length === 0) {
      return res.status(400).json({ message: 'At least one destination is required' });
    }

    const numDays = Math.max(1, parseInt(days, 10) || 1);
    const numTravelers = Math.max(1, parseInt(travelers, 10) || 1);
    const userBudget = Math.max(0, Number(targetBudget) || 0);

    const [allLocations, allHotels, allTransports, allSpots] = await Promise.all([
      Location.find().lean(),
      Hotel.find().lean(),
      Transport.find().lean(),
      TouristSpot.find().lean(),
    ]);

    const locationMap = new Map(allLocations.map((l) => [String(l._id), l]));

    // Resolve coordinates & matching DB data for each destination stop
    const stopCoords = [];
    let matchedHotels = [];
    let matchedTransports = [];
    let matchedSpots = [];

    for (const destName of cleanDestinations) {
      const lower = destName.toLowerCase();
      const loc = allLocations.find(
        (l) =>
          l.name?.toLowerCase().includes(lower) ||
          l.city?.toLowerCase().includes(lower) ||
          lower.includes(l.city?.toLowerCase() || '__none__'),
      );

      const coords = loc ? resolveCoords(loc) : resolveCoords({ name: destName });
      if (coords) stopCoords.push({ name: destName, coords });

      const locIdStr = loc ? String(loc._id) : null;

      const stopHotels = allHotels.filter((h) => {
        const hLocStr = String(h.location || '').toLowerCase();
        return (locIdStr && String(h.location) === locIdStr) || hLocStr.includes(lower) || h.name?.toLowerCase().includes(lower);
      });
      matchedHotels.push(...stopHotels);

      const stopTransports = allTransports.filter(
        (t) =>
          t.from?.toLowerCase().includes(lower) ||
          t.to?.toLowerCase().includes(lower) ||
          (locIdStr && String(t.location) === locIdStr),
      );
      matchedTransports.push(...stopTransports);

      const stopSpots = allSpots.filter((s) => {
        const sLocStr = String(s.location || '').toLowerCase();
        return (locIdStr && String(s.location) === locIdStr) || sLocStr.includes(lower);
      });
      matchedSpots.push(...stopSpots);
    }

    // Total route distance across stops
    let totalDistanceKm = 0;
    for (let i = 1; i < stopCoords.length; i++) {
      totalDistanceKm += haversineKm(
        stopCoords[i - 1].coords.lat,
        stopCoords[i - 1].coords.lng,
        stopCoords[i].coords.lat,
        stopCoords[i].coords.lng,
      );
    }
    totalDistanceKm = Math.round(totalDistanceKm);

    // 1. Actual Hotel Cost
    const nights = Math.max(1, numDays - 1);
    const roomsNeeded = Math.ceil(numTravelers / 2);
    const selectedHotel =
      matchedHotels.length > 0
        ? matchedHotels.reduce((min, h) => ((h.price || 2500) < (min.price || 2500) ? h : min), matchedHotels[0])
        : null;
    const hotelNightlyRate = selectedHotel?.price > 0 ? selectedHotel.price : 2200;
    const hotelCost = Math.round(hotelNightlyRate * nights * roomsNeeded);

    // 2. Actual Transport Cost
    const selectedTransport =
      matchedTransports.length > 0
        ? matchedTransports.reduce((min, t) => ((t.price || 800) < (min.price || 800) ? t : min), matchedTransports[0])
        : null;
    const transportCost = selectedTransport?.price
      ? Math.round(selectedTransport.price * numTravelers)
      : Math.round(Math.max(400, totalDistanceKm * 6) * numTravelers);

    // 3. Food & Sightseeing
    const foodCost = Math.round(numDays * 600 * numTravelers);
    const activitiesCost = Math.round(numDays * 350 * numTravelers);
    const miscCost = Math.round(numDays * 250 * numTravelers);

    const actualTotalCost = hotelCost + transportCost + foodCost + activitiesCost + miscCost;
    const difference = userBudget - actualTotalCost;

    // Build day-by-day itinerary
    const uniqueSpots = Array.from(new Map(matchedSpots.map((s) => [String(s._id), s])).values());
    const itinerary = [];
    for (let day = 1; day <= numDays; day++) {
      const stopName = cleanDestinations[Math.min(day - 1, cleanDestinations.length - 1)];
      const daySpot = uniqueSpots[(day - 1) % Math.max(1, uniqueSpots.length)];
      itinerary.push({
        day,
        location: stopName,
        highlight: daySpot?.name || `Explore ${stopName} local sights & culture`,
        estimatedDailyCost: Math.round(actualTotalCost / numDays),
      });
    }

    const aiNotes = [
      selectedHotel
        ? `Matched hotel "${selectedHotel.name}" at ₹${hotelNightlyRate}/night (${nights} night${nights > 1 ? 's' : ''}, ${roomsNeeded} room${roomsNeeded > 1 ? 's' : ''}).`
        : `Estimated standard stay at ₹${hotelNightlyRate}/night for ${nights} night${nights > 1 ? 's' : ''}.`,
      totalDistanceKm > 0
        ? `Calculated ${totalDistanceKm} km total route distance across your stops.`
        : 'Includes local sightseeing & transfer transport estimate.',
      difference >= 0
        ? `Within your target budget! You have ₹${difference.toLocaleString('en-IN')} buffer remaining.`
        : `Exceeds target budget by ₹${Math.abs(difference).toLocaleString('en-IN')}. Consider reducing days or choosing budget stays.`,
    ];

    res.json({
      destinations: cleanDestinations,
      days: numDays,
      travelers: numTravelers,
      totalDistanceKm,
      budgetBreakdown: {
        hotelCost,
        transportCost,
        foodCost,
        activitiesCost,
        miscCost,
        actualTotalCost,
        targetBudget: userBudget,
        difference,
        isWithinBudget: difference >= 0,
      },
      selectedHotel: selectedHotel
        ? {
            _id: selectedHotel._id,
            name: selectedHotel.name,
            price: hotelNightlyRate,
            location:
              typeof selectedHotel.location === 'string'
                ? selectedHotel.location
                : locationMap.get(String(selectedHotel.location))?.name || cleanDestinations[0],
          }
        : null,
      itinerary,
      aiNotes,
    });
  } catch (error) {
    console.error('❌ AI Route Planning error:', error.message);
    res.status(500).json({ message: 'Failed to calculate AI route & budget' });
  }
});

export default router;
