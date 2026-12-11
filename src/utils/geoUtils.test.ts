import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceKm,
  DEFAULT_CITY_RADIUS_KM,
  DISTANCE_RADIUS_OPTIONS_KM,
  formatCityRadiusLabel,
  geocodeFrenchLocation,
  isValidCoordinates,
  matchesFrenchDepartmentPostalCode,
  parseGeoJsonFeatureToLocation,
  reverseGeocodeFrenchLocation,
  searchFrenchDepartments,
  searchFrenchLocations,
  searchFrenchLocationsAndDepartments,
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

test('searchFrenchDepartments finds Ille-et-Vilaine by code "35" and accent-insensitive name', async () => {
  const mockDeptFetch = (async () => ({
    ok: true,
    json: async () => [
      { code: '35', nom: 'Ille-et-Vilaine' },
      { code: '69', nom: 'Rhône' },
      { code: '75', nom: 'Paris' },
      { code: '2A', nom: 'Corse-du-Sud' },
    ],
  })) as unknown as typeof fetch;

  const byCode = await searchFrenchDepartments('35', { fetchImpl: mockDeptFetch });
  assert.deepEqual(byCode, [{ code: '35', nom: 'Ille-et-Vilaine' }]);

  const byNameNoAccent = await searchFrenchDepartments('rhone', { fetchImpl: mockDeptFetch });
  assert.deepEqual(byNameNoAccent, [{ code: '69', nom: 'Rhône' }]);

  const byCorsicaCode = await searchFrenchDepartments('2a', { fetchImpl: mockDeptFetch });
  assert.deepEqual(byCorsicaCode, [{ code: '2A', nom: 'Corse-du-Sud' }]);
});

test('searchFrenchLocationsAndDepartments returns department ("Ille-et-Vilaine (35)") alongside cities ("Rennes (35000)")', async () => {
  const mockUnifiedFetch = (async (url: string) => {
    const rawUrl = String(url);
    if (rawUrl.includes('geo.api.gouv.fr/departements') && !rawUrl.includes('/communes')) {
      return {
        ok: true,
        json: async () => [
          { code: '35', nom: 'Ille-et-Vilaine' },
          { code: '34', nom: 'Hérault' },
        ],
      };
    }
    return {
      ok: true,
      json: async () => ({
        features: [
          {
            geometry: { coordinates: [-1.6778, 48.1173] },
            properties: { label: 'Rennes', city: 'Rennes', postcode: '35000', context: '35, Ille-et-Vilaine' },
          },
          {
            geometry: { coordinates: [-2.0257, 48.6493] },
            properties: { label: 'Saint-Malo', city: 'Saint-Malo', postcode: '35400', context: '35, Ille-et-Vilaine' },
          },
        ],
      }),
    };
  }) as unknown as typeof fetch;

  const results = await searchFrenchLocationsAndDepartments('35', { fetchImpl: mockUnifiedFetch });
  assert.equal(results[0]?.kind, 'department');
  assert.equal(results[0]?.label, 'Ille-et-Vilaine (35)');
  if (results[0]?.kind === 'department') {
    assert.equal(results[0].departmentCode, '35');
  }

  const cities = results.filter((r) => r.kind === 'city');
  assert.equal(cities.length, 2);
  assert.equal(cities[0]?.label, 'Rennes (35000)');
});

test('matchesFrenchDepartmentPostalCode and formatCityRadiusLabel handle departments, Corsica, and 0..100 km slider labels', () => {
  assert.equal(matchesFrenchDepartmentPostalCode('35000', '35'), true);
  assert.equal(matchesFrenchDepartmentPostalCode('35400', '35'), true);
  assert.equal(matchesFrenchDepartmentPostalCode('69007', '35'), false);
  assert.equal(matchesFrenchDepartmentPostalCode('20000', '2A'), true);
  assert.equal(matchesFrenchDepartmentPostalCode('20200', '2B'), true);
  assert.equal(matchesFrenchDepartmentPostalCode('', '35'), false);

  assert.equal(DEFAULT_CITY_RADIUS_KM, 20);
  assert.equal(formatCityRadiusLabel(0), 'Uniquement cette ville');
  assert.equal(formatCityRadiusLabel(20), '20 km');
  assert.equal(formatCityRadiusLabel(100), '100 km');
});

test('searchFrenchLocations routes 2-character queries through geo.api.gouv.fr without calling api-adresse (avoids HTTP 400)', async () => {
  const calledUrls: string[] = [];
  const mockShortFetch = (async (url: string) => {
    calledUrls.push(String(url));
    return {
      ok: true,
      json: async () => [
        {
          nom: 'Acigné',
          codesPostaux: ['35690'],
          centre: { coordinates: [-1.5189, 48.1461] },
          population: 6874,
        },
        {
          nom: 'Rennes',
          codesPostaux: ['35000', '35200'],
          centre: { coordinates: [-1.6884, 48.1159] },
          population: 230890,
        },
        {
          nom: 'Saint-Malo',
          codesPostaux: ['35400'],
          centre: { coordinates: [-2.0066, 48.6465] },
          population: 47255,
        },
      ],
    };
  }) as unknown as typeof fetch;

  const cities = await searchFrenchLocations('35', { fetchImpl: mockShortFetch, limit: 2 });
  assert.equal(calledUrls.length, 1);
  assert.ok(calledUrls[0].includes('geo.api.gouv.fr/departements/35/communes'));
  assert.equal(cities.length, 2);
  assert.equal(cities[0].city, 'Rennes');
  assert.equal(cities[0].postcode, '35000');
  assert.equal(cities[1].city, 'Saint-Malo');
  assert.equal(cities[1].postcode, '35400');
});

