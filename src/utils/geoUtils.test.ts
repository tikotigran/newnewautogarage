import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceKm,
  DISTANCE_RADIUS_OPTIONS_KM,
  geocodeFrenchLocation,
  isValidCoordinates,
  parseGeoJsonFeatureToLocation,
  reverseGeocodeFrenchLocation,
  searchFrenchLocations,
} from './geoUtils';

test('DISTANCE_RADIUS_OPTIONS_KM exposes the 5 standard French radius choices', () => {
  assert.deepEqual([...DISTANCE_RADIUS_OPTIONS_KM], [10, 20, 30, 50, 100]);
});

test('calculateDistanceKm computes Haversine distances accurately in whole km', () => {
  assert.equal(calculateDistanceKm(48.8566, 2.3522, 48.8566, 2.3522), 0);

  // Paris (48.8566, 2.3522) -> Lyon (45.7640, 4.8357) ≈ 392 km
  const parisLyon = calculateDistanceKm(48.8566, 2.3522, 45.764, 4.8357);
  assert.ok(parisLyon >= 388 && parisLyon <= 396, `Expected ~392 km, got ${parisLyon}`);

  // Rennes (48.1173, -1.6778) -> Saint-Malo (48.6493, -2.0257) ≈ 64 km
  const rennesSaintMalo = calculateDistanceKm(48.1173, -1.6778, 48.6493, -2.0257);
  assert.ok(rennesSaintMalo >= 60 && rennesSaintMalo <= 68, `Expected ~64 km, got ${rennesSaintMalo}`);
});

test('isValidCoordinates validates latitude [-90, 90] and longitude [-180, 180]', () => {
  assert.equal(isValidCoordinates(48.1173, -1.6778), true);
  assert.equal(isValidCoordinates(91, 2), false);
  assert.equal(isValidCoordinates(48, -181), false);
  assert.equal(isValidCoordinates(undefined, 2), false);
  assert.equal(isValidCoordinates(Number.NaN, 2), false);
});

test('parseGeoJsonFeatureToLocation extracts [lng, lat] GeoJSON coordinates cleanly', () => {
  const parsed = parseGeoJsonFeatureToLocation({
    geometry: { type: 'Point', coordinates: [-1.6778, 48.1173] },
    properties: {
      label: 'Rennes',
      city: 'Rennes',
      postcode: '35000',
      context: '35, Ille-et-Vilaine, Bretagne',
    },
  });

  assert.deepEqual(parsed, {
    label: 'Rennes',
    city: 'Rennes',
    postcode: '35000',
    context: '35, Ille-et-Vilaine, Bretagne',
    lat: 48.1173,
    lng: -1.6778,
  });
});

test('geocodeFrenchLocation converts [lng, lat] and never throws on network error', async () => {
  const okFetch = (async () => ({
    ok: true,
    json: async () => ({
      features: [
        {
          geometry: { coordinates: [4.840586, 45.733631] },
          properties: { label: 'Lyon 7e', city: 'Lyon', postcode: '69007' },
        },
      ],
    }),
  })) as unknown as typeof fetch;

  const coords = await geocodeFrenchLocation('69007', 'Lyon', { fetchImpl: okFetch });
  assert.deepEqual(coords, { lat: 45.733631, lng: 4.840586 });

  const failingFetch = (async () => {
    throw new Error('Network down');
  }) as unknown as typeof fetch;

  const failedCoords = await geocodeFrenchLocation('33000', 'Bordeaux', {
    fetchImpl: failingFetch,
  });
  assert.equal(failedCoords, null);
});

test('searchFrenchLocations deduplicates results and skips queries shorter than 2 chars', async () => {
  assert.deepEqual(await searchFrenchLocations('a'), []);

  const mockFetch = (async () => ({
    ok: true,
    json: async () => ({
      features: [
        {
          geometry: { coordinates: [-1.68, 48.11] },
          properties: { label: 'Rennes', city: 'Rennes', postcode: '35000', context: '35, Ille-et-Vilaine' },
        },
        {
          geometry: { coordinates: [-1.68, 48.11] },
          properties: { label: 'Rennes', city: 'Rennes', postcode: '35000', context: '35, Ille-et-Vilaine' },
        },
      ],
    }),
  })) as unknown as typeof fetch;

  const suggestions = await searchFrenchLocations('Rennes', { fetchImpl: mockFetch });
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].postcode, '35000');
});

test('reverseGeocodeFrenchLocation returns city info or coordinate fallback', async () => {
  const okFetch = (async () => ({
    ok: true,
    json: async () => ({
      features: [
        {
          geometry: { coordinates: [2.3095, 48.8846] },
          properties: { label: 'Paris 17e', city: 'Paris', postcode: '75017', context: '75, Paris' },
        },
      ],
    }),
  })) as unknown as typeof fetch;

  const rev = await reverseGeocodeFrenchLocation(48.8846, 2.3095, { fetchImpl: okFetch });
  assert.equal(rev?.city, 'Paris');
  assert.equal(rev?.postcode, '75017');

  const failingFetch = (async () => {
    throw new Error('offline');
  }) as unknown as typeof fetch;
  const fallback = await reverseGeocodeFrenchLocation(48.11, -1.67, { fetchImpl: failingFetch });
  assert.equal(fallback?.lat, 48.11);
  assert.equal(fallback?.lng, -1.67);
});
